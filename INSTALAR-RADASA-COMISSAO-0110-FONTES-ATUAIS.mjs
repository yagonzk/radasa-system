import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const installerDir = path.dirname(fileURLToPath(import.meta.url));
const payloadDir = path.join(installerDir, "RADASA_COMISSAO_0110_PAYLOAD");
const manifest = JSON.parse(fs.readFileSync(path.join(installerDir, "RADASA-COMISSAO-0110-MANIFEST.json"), "utf8"));
const checkOnly = process.argv.includes("--verificar");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const fail = message => { throw new Error("RADASA_COMISSAO_0110_FONTES_NAO_INSTALADA: " + message); };
const project = path.join(root, "package.json");
if (!fs.existsSync(project)) fail("Execute na raiz do Radasa (package.json ausente).");
const info = JSON.parse(fs.readFileSync(project,"utf8"));
if (info.name !== "radasa-system") fail("Projeto inesperado. Nenhum arquivo alterado.");

// Nunca tentar localizar um trecho aproximado ou sobrescrever fontes desconhecidos.
let changes = [];
for (const file of manifest.files) {
  const dest = path.join(root, ...file.path.split("/"));
  const payload = path.join(payloadDir, ...file.path.split("/"));
  if (!fs.existsSync(payload)) fail(`Falta arquivo no ZIP: ${file.path}`);
  const newHash = sha(fs.readFileSync(payload));
  if (newHash !== file.newSha256) fail(`Arquivo corrompido no pacote: ${file.path}`);
  const current = fs.existsSync(dest) ? sha(fs.readFileSync(dest)) : null;
  if (current === file.newSha256) continue;
  if (current !== file.oldSha256) fail(`Arquivo mudou desde a coleta: ${file.path}. Nenhum arquivo alterado. Recolete os fontes atuais.`);
  changes.push({dest, payload, relative: file.path, existed: current !== null});
}

if (checkOnly) {
  console.log("RADASA_COMISSAO_0110_FONTES=COMPATIVEL");
  console.log(`ARQUIVOS_A_ALTERAR=${changes.length}`);
  process.exit(0);
}
if (changes.length === 0) {
  console.log("RADASA_COMISSAO_0110_FONTES=JA_INSTALADA");
  process.exit(0);
}
const stamp = new Date().toISOString().replace(/[.:]/g,"-");
const backup = path.join(root,"_backups-radasa",`comissao-0110-fontes-${stamp}`);
const performed = [];
try {
  for (const ch of changes) {
    const save = path.join(backup,...ch.relative.split("/"));
    fs.mkdirSync(path.dirname(save),{recursive:true});
    if (ch.existed) fs.copyFileSync(ch.dest,save);
  }
  fs.mkdirSync(backup,{recursive:true});
  fs.writeFileSync(path.join(backup,"arquivos-alterados.json"), JSON.stringify(changes.map(({relative,existed})=>({relative,existed})),null,2));
  for (const ch of changes) {
    fs.mkdirSync(path.dirname(ch.dest),{recursive:true});
    fs.copyFileSync(ch.payload,ch.dest);
    performed.push(ch);
  }
  const testName = path.join(root,"tests","comissao-vigencia-0110-fontes-atuais.test.mjs");
  console.log("VALIDANDO_REGRA_COMISSOES...");
  const tested = spawnSync(process.execPath,["--experimental-strip-types","--test",testName],{cwd:root,stdio:"inherit",timeout:90_000,shell:false});
  if (tested.error || tested.status !== 0) fail("Testes de comissão falharam.");
  console.log("EXECUTANDO_PNPM_RUN_CHECK...");
  const windows = process.platform === "win32";
  const checked = spawnSync(windows ? "cmd.exe" : "pnpm",windows ? ["/d","/s","/c","pnpm run check"] : ["run","check"],{cwd:root,stdio:"inherit",timeout:240_000,shell:false});
  if (checked.error || checked.status !== 0) fail("pnpm run check falhou. Arquivos restaurados.");
  console.log("RADASA_COMISSAO_0110_FONTES=INSTALADA_E_VERIFICADA");
  console.log("BACKUP="+backup);
  console.log("BANCO_NEON=NAO_ALTERADO");
} catch (error) {
  for (const ch of performed.reverse()) {
    const save = path.join(backup,...ch.relative.split("/"));
    if (ch.existed && fs.existsSync(save)) fs.copyFileSync(save,ch.dest);
    else if (!ch.existed && fs.existsSync(ch.dest)) fs.unlinkSync(ch.dest);
  }
  console.error("ARQUIVOS_REVERTIDOS_POR_FALHA");
  throw error;
}
