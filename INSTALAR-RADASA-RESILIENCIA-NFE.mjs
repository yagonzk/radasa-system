import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const scriptFolder = path.dirname(fileURLToPath(import.meta.url));
const paths = [
  'server/app.ts',
  'client/src/pages/Romaneios.tsx',
];
const modulePath = 'server/middlewares/api-overload-gate.ts';
const testPath = 'tests/radasa-nfe-resiliencia.test.mjs';
const sourceTest = path.join(scriptFolder,'TESTE-RADASA-NFE-RESILIENCIA.mjs');
const sourceModule = path.join(scriptFolder,'API-OVERLOAD-GATE.ts');
const releaseMarker = 'RADASA_NFE_RESILIENCIA_V1';
const absolute = (rel) => path.join(root, rel);
function abort(reason) {throw new Error(`RADASA_NFE_NAO_INSTALADO: ${reason}`);}
function onlyOnce(src, needle, label) {
 const start = src.indexOf(needle);
 if(start === -1) abort(`Trecho nao compativel em ${label}. Nenhum arquivo alterado.`);
 if(src.indexOf(needle,start+needle.length)!==-1) abort(`Trecho ambiguo em ${label}`);
 return start;
}
function replaceOnce(src, from, to, label) {
 onlyOnce(src,from,label); return src.replace(from,to);
}

for(const rel of paths) if(!fs.existsSync(absolute(rel))) abort(`Arquivo obrigatorio ausente: ${rel}`);
for(const name of [sourceTest,sourceModule]) if(!fs.existsSync(name)) abort(`Arquivo incompleto no ZIP: ${path.basename(name)}`);

const originalApp=fs.readFileSync(absolute(paths[0]),'utf8');
const originalRom=fs.readFileSync(absolute(paths[1]),'utf8');
if(originalApp.includes(releaseMarker)) {console.log('RADASA_NFE_RESILIENCIA=JA_INSTALADA');process.exit(0);}
if(fs.existsSync(absolute(modulePath)) || fs.existsSync(absolute(testPath))) abort('Arquivos de modulo/teste ja existem. Instalacao interrompida para nao sobrescrever codigo existente.');

let app=originalApp;
app=replaceOnce(app,'import { createMutationConcurrencyGate } from "./middlewares/concurrency-gate.js";',
'import { createMutationConcurrencyGate } from "./middlewares/concurrency-gate.js";\nimport { createApiOverloadGate } from "./middlewares/api-overload-gate.js";', 'server/app.ts import');
app=replaceOnce(app,'skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method),',
'skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method) || (req.method === "POST" && req.path === "/auth/login"),', 'server/app.ts rate minuto');
const globalLimiter='app.use("/api", createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: "draft-7", legacyHeaders: false }));';
app=replaceOnce(app,globalLimiter,
'app.use("/api", createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: "draft-7", legacyHeaders: false, skip: (req) => req.path === "/auth/login" || req.path === "/auth/me" }));','server/app.ts rate global');
const gateAnchor='  app.use("/api", createMutationConcurrencyGate({\n    maxActive: 8,';
app=replaceOnce(app,gateAnchor,`  // ${releaseMarker}: limite de uso de banco por isolate e fila separada para importacao.
  // Autenticacao fica fora do limite pesado; /auth/login mantem seu proprio limitador.
  app.use("/api", createApiOverloadGate({
    maxActive: 8,
    maxQueue: 24,
    maxWaitMs: 8_000,
    skip: (req) => /^\\/auth(?:\\/|$)/.test(req.path) || req.method === "OPTIONS" || req.path === "/health",
  }));
  app.use("/api", createMutationConcurrencyGate({
    maxActive: 1,
    maxQueue: 8,
    maxWaitMs: 12_000,
    skip: (req) => !/^\\/(?:manifestos|romaneios)\\/[^/]+\\/notas-fiscais\\/importar\\/?$/.test(req.path),
  }));
${gateAnchor}`,'server/app.ts entrada');

let rom = originalRom;
const insertRef='  const [nfImporting, setNfImporting] = useState(false);';
rom=replaceOnce(rom,insertRef,insertRef+'\n  const nfImportingRef = useRef(false);','Romaneios.tsx estado');
const start='  const importarNotasVinculadas = async (files: FileList | File[], targetOverride?: Romaneio) => {';
const end='  // Mapas O(1):';
const a=onlyOnce(rom,start,'Romaneios.tsx importarNotasVinculadas');
const b=onlyOnce(rom,end,'Romaneios.tsx final da importacao');
if (b<=a) abort('Ordem inesperada na pagina de romaneios');
const old = rom.slice(a,b);
for(const anchor of ['const selected = Array.from(files)', 'await api.post(`/manifestos/${target.id}/notas-fiscais/importar`', 'await carregarNotasVinculadas(target.id)', 'setNfImporting(false)']) {
 if(!old.includes(anchor))abort(`Importador nao compativel: ${anchor}`);
}
const fragment = path.join(scriptFolder,'FRAGMENTO-IMPORTAR-NFE.txt');
if (!fs.existsSync(fragment)) abort('Fragmento de importacao ausente no ZIP');
const fixedBlock = fs.readFileSync(fragment,'utf8');
rom=rom.slice(0,a)+fixedBlock+rom.slice(b);

const changed = [[paths[0],originalApp,app],[paths[1],originalRom,rom]];
const stamp = new Date().toISOString().replace(/[:.]/g,'-');
const backupFolder = path.join(root,'_backups-radasa',`nfe-resiliencia-${stamp}`);
fs.mkdirSync(backupFolder,{recursive:true});
for(const [rel,old] of changed){const backup=path.join(backupFolder,rel);fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,old,'utf8');}
let installed = false;
try {
 for(const [rel,,updated] of changed) fs.writeFileSync(absolute(rel),updated,'utf8');
 fs.mkdirSync(path.dirname(absolute(modulePath)),{recursive:true});
 fs.writeFileSync(absolute(modulePath),fs.readFileSync(sourceModule));
 fs.mkdirSync(path.dirname(absolute(testPath)),{recursive:true});
 fs.writeFileSync(absolute(testPath),fs.readFileSync(sourceTest));
 const unit=spawnSync('node',['--test',testPath],{cwd:root,encoding:'utf8',timeout:60_000});
 process.stdout.write(unit.stdout??'');process.stderr.write(unit.stderr??'');
 if(unit.status!==0)throw new Error('TESTES_NAO_PASSARAM');
 const check=spawnSync('pnpm',['run','check'],{cwd:root,encoding:'utf8',shell:process.platform==='win32',timeout:180_000});
 process.stdout.write(check.stdout??'');process.stderr.write(check.stderr??'');
 if(check.status!==0)throw new Error('VERIFICACAO_TYPESCRIPT_FALHOU');
 installed=true;
 console.log('RADASA_NFE_RESILIENCIA=INSTALADA_VERIFICADA');
 console.log('BACKUP='+backupFolder);
 console.log('NENHUMA_ALTERACAO_NO_BANCO=SIM');
} finally {
 if(!installed){
   for(const [rel,old] of changed)fs.writeFileSync(absolute(rel),old,'utf8');
   for(const rel of [modulePath,testPath])try{fs.unlinkSync(absolute(rel));}catch{}
   console.error('RADASA_NFE_RESILIENCIA=REVERTIDA');
 }
}
