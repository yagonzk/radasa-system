import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const base = path.dirname(fileURLToPath(import.meta.url));
const payloadBase = path.join(base, "RADASA_ACERTO_COMISSAO_300_PAYLOAD");
const manifest = JSON.parse(fs.readFileSync(path.join(base,"RADASA-ACERTO-COMISSAO-300-MANIFEST.json"),"utf8"));
const verify = process.argv.includes("--verificar");
const hash = p => createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const fail = msg => { throw new Error("RADASA_ACERTO_COMISSAO_300_NAO_INSTALADA: " + msg); };
if (!fs.existsSync(path.join(root,"package.json"))) fail("Execute na raiz do Radasa.");
const packageInfo = JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
if (packageInfo.name !== "radasa-system") fail("Projeto nao reconhecido; nenhum arquivo alterado.");
if (!Array.isArray(manifest.files) || manifest.files.length !== 6) fail("Manifesto invalido.");
const changes=[];
for (const entry of manifest.files) {
  const segments = entry.path.split("/");
  if (!segments.length || segments.some(x=>!x || x===".." || x===".")) fail("Caminho invalido.");
  const target=path.join(root,...segments), source=path.join(payloadBase,...segments);
  if(!fs.existsSync(source) || hash(source)!==entry.newSha256) fail(`Pacote incompleto/corrompido: ${entry.path}`);
  const current=fs.existsSync(target)?hash(target):null;
  if(current===entry.newSha256) continue;
  if(current!==entry.oldSha256) fail(`Fonte alterado desde a ultima instalacao: ${entry.path}. Nenhum arquivo alterado. Colete os fontes atuais.`);
  changes.push({entry,target,source,exists:current!==null});
}
if(verify){ console.log("RADASA_ACERTO_COMISSAO_300=COMPATIVEL"); console.log(`ARQUIVOS_A_ATUALIZAR=${changes.length}`); process.exit(0); }
if(!changes.length){ console.log("RADASA_ACERTO_COMISSAO_300=JA_INSTALADA"); process.exit(0); }
const backup=path.join(root,"_backups-radasa",`acerto-comissao-300-${new Date().toISOString().replace(/[.:]/g,"-")}`);
const written=[];
try {
  for(const change of changes){
    const save=path.join(backup,...change.entry.path.split("/"));
    fs.mkdirSync(path.dirname(save),{recursive:true});
    if(change.exists) fs.copyFileSync(change.target,save);
  }
  fs.writeFileSync(path.join(backup,"manifest-backup.json"),JSON.stringify(changes.map(({entry,exists})=>({path:entry.path,exists})),null,2));
  for(const change of changes){
    fs.mkdirSync(path.dirname(change.target),{recursive:true});
    fs.copyFileSync(change.source,change.target);
    written.push(change);
  }
  console.log("VALIDANDO_COMISSOES_0110_E_ACERTO...");
  const names = ["tests/comissao-vigencia-0110-fontes-atuais.test.mjs","tests/comissao-acerto-0110.test.mjs"];
  const testing = spawnSync(process.execPath,["--experimental-strip-types","--test",...names],{cwd:root,stdio:"inherit",shell:false,timeout:120000});
  if(testing.error || testing.status!==0) fail("Testes nao passaram.");
  console.log("EXECUTANDO_PNPM_RUN_CHECK...");
  const isWindows=process.platform==="win32";
  const checking=spawnSync(isWindows?"cmd.exe":"pnpm",isWindows?["/d","/s","/c","pnpm run check"]:["run","check"],{cwd:root,stdio:"inherit",shell:false,timeout:240000});
  if(checking.error || checking.status!==0) fail("pnpm run check falhou.");
  console.log("RADASA_ACERTO_COMISSAO_300=INSTALADA_E_VERIFICADA");
  console.log("BACKUP="+backup);
  console.log("BANCO_NEON=NAO_ALTERADO");
} catch(error) {
  for(const change of written.reverse()){
    const save=path.join(backup,...change.entry.path.split("/"));
    if(change.exists && fs.existsSync(save)) fs.copyFileSync(save,change.target);
    else if(!change.exists && fs.existsSync(change.target)) fs.unlinkSync(change.target);
  }
  console.error("ARQUIVOS_REVERTIDOS_POR_FALHA");
  throw error;
}
