import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const dist = path.dirname(fileURLToPath(import.meta.url));
const appPath = 'server/app.ts';
const romPath = 'client/src/pages/Romaneios.tsx';
const authPath = 'server/routes/auth.routes.ts';
const modulePath = 'server/middlewares/api-overload-gate.ts';
const testPath = 'tests/radasa-nfe-resiliencia-v2.test.mjs';
const marker = 'RADASA_NFE_RESILIENCIA_V2';
const p = (name) => path.join(root, name);
function stop(reason) { throw new Error('RADASA_NFE_V2_NAO_INSTALADO: ' + reason); }
function requireUnique(source, needle, label) {
  const first = source.indexOf(needle);
  if (first < 0) stop('Trecho nao reconhecido em ' + label + '. Nenhum arquivo alterado.');
  if (source.indexOf(needle, first + needle.length) >= 0) stop('Trecho ambiguo em ' + label + '.');
  return first;
}
function replaceUnique(source, before, after, label) {
  requireUnique(source, before, label);
  return source.replace(before, after);
}

for (const name of [appPath, romPath, authPath]) {
  if (!fs.existsSync(p(name))) stop('Arquivo do projeto ausente: ' + name);
}
for (const name of ['API-OVERLOAD-GATE.ts', 'FRAGMENTO-IMPORTAR-NFE.txt', 'TESTE-RADASA-NFE-RESILIENCIA-V2.mjs']) {
  if (!fs.existsSync(path.join(dist,name))) stop('ZIP incompleto: ' + name);
}
const originalApp = fs.readFileSync(p(appPath), 'utf8');
const originalRom = fs.readFileSync(p(romPath), 'utf8');
const auth = fs.readFileSync(p(authPath), 'utf8');
if (originalApp.includes(marker)) { console.log('RADASA_NFE_RESILIENCIA_V2=JA_INSTALADA'); process.exit(0); }
if (fs.existsSync(p(modulePath)) || fs.existsSync(p(testPath))) stop('Modulo/teste de resiliencia ja existente. Nao sobrescrever manualmente.');
if (/RADASA_NFE_RESILIENCIA_V1/.test(originalApp)) stop('V1 instalada; nao aplicar V2 automaticamente sem auditoria.');
// Jamais remover o limite de tentativas sem comprovar que o login tem limite independente.
if (!/authRoutes\.post\(["']\/login["'],\s*authRateLimit\b/.test(auth) || !/const\s+authRateLimit\s*=\s*createRateLimiter\(/.test(auth)) {
  stop('Nao foi comprovado o limitador proprio do login em ' + authPath);
}
let app = originalApp;
app = replaceUnique(app,
  'import { createMutationConcurrencyGate } from "./middlewares/concurrency-gate.js";',
  'import { createMutationConcurrencyGate } from "./middlewares/concurrency-gate.js";\nimport { createApiOverloadGate } from "./middlewares/api-overload-gate.js";',
  'importacao do gate no app');
const perMinuteSkip = 'skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method)';
app = replaceUnique(app, perMinuteSkip,
  'skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method) || (req.method === "POST" && req.path === "/auth/login")',
  'limitador de gravacoes do app');
// O limitador global bloqueava o login quando a mesma rede fazia muitas chamadas.
// O endpoint de login permanece protegido por authRateLimit (comprovado acima).
const broadStart = /app\.use\(\s*["']\/api["']\s*,\s*createRateLimiter\(\{\s*windowMs\s*:\s*15\s*\*\s*60\s*\*\s*1000\s*,\s*limit\s*:\s*1000\b[\s\S]*?\}\)\s*\);/g;
const broadMatches = Array.from(app.matchAll(broadStart));
if (broadMatches.length !== 1) stop('Limitador global com estrutura desconhecida/ambigua em server/app.ts');
const globalMatch = broadMatches[0][0];
if (/\bskip\s*:/.test(globalMatch)) stop('Limitador global ja possui skip personalizado; precisa de auditoria');
const modifiedGlobal = globalMatch.replace(/\}\)\s*\);$/, ' , skip: (req) => req.path === "/auth/login" || req.path === "/auth/me" }));');
app = replaceUnique(app, globalMatch, modifiedGlobal, 'limitador global do app');
const gateStart = /^(\s*)app\.use\(\s*["']\/api["']\s*,\s*createMutationConcurrencyGate\(\{/gm;
const gateMatches = Array.from(app.matchAll(gateStart));
if (gateMatches.length !== 1) stop('Gate de gravacoes nao identificado unicamente em server/app.ts');
const gateMatch = gateMatches[0];
const indent = gateMatch[1];
const gateCode = `${indent}// ${marker}: limite local com fila finita por isolate (nao substitui pooling do banco).
${indent}app.use("/api", createApiOverloadGate({
${indent}  maxActive: 8,
${indent}  maxQueue: 24,
${indent}  maxWaitMs: 8_000,
${indent}  // Auth tem prioridade; login continua com limite proprio.
${indent}  skip: (req) => /^\\/auth(?:\\/|$)/.test(req.path) || req.method === "OPTIONS" || req.path === "/health",
${indent}}));
${indent}app.use("/api", createMutationConcurrencyGate({
${indent}  maxActive: 1,
${indent}  maxQueue: 8,
${indent}  maxWaitMs: 12_000,
${indent}  // Limita somente importacao de notas; outras rotas mantem gate anterior.
${indent}  skip: (req) => !/^\\/(?:manifestos|romaneios)\\/[^/]+\\/notas-fiscais\\/importar\\/?$/.test(req.path),
${indent}}));
${indent}app.use("/api", createMutationConcurrencyGate({`;
// Nao troca as opcoes da gate preexistente.
app = app.slice(0, gateMatch.index) + gateCode + app.slice(gateMatch.index + gateMatch[0].length);

let rom = originalRom;
const refToken = 'const [nfImporting, setNfImporting] = useState(false);';
rom = replaceUnique(rom, refToken, refToken + '\n  const nfImportingRef = useRef(false);', 'controle do importador em Romaneios.tsx');
if (!/import\s*\{[^}]*\buseRef\b[^}]*\}\s*from\s*["']react["']/.test(rom)) {
  stop('Romaneios.tsx nao importa useRef; a estrutura da tela precisa ser revisada.');
}
const startPattern = /^  const importarNotasVinculadas = async \(files: FileList \| File\[\], targetOverride\?: Romaneio\) => \{/gm;
const starts = Array.from(rom.matchAll(startPattern));
if (starts.length !== 1) stop('Assinatura da importacao nao reconhecida unicamente na tela.');
const start = starts[0].index;
const end = rom.indexOf('\n  };', start);
if (end < start) stop('Fim da funcao de importacao nao identificado.');
const oldFunction = rom.slice(start, end + '\n  };'.length);
for (const needle of ['await extrairTextoPdf(', 'notas-fiscais/importar', 'await carregarNotasVinculadas(target.id)', 'setNfImporting(false)']) {
  if (!oldFunction.includes(needle)) stop('Importador diferente do esperado: ' + needle);
}
const updatedFunction = fs.readFileSync(path.join(dist,'FRAGMENTO-IMPORTAR-NFE.txt'), 'utf8').trimEnd();
rom = rom.slice(0, start) + updatedFunction + rom.slice(end + '\n  };'.length);

const changes = [[appPath,originalApp,app], [romPath,originalRom,rom]];
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupRoot = p(path.join('_backups-radasa','nfe-resiliencia-v2-'+stamp));
fs.mkdirSync(backupRoot,{recursive:true});
for (const [name,original] of changes) {
  const dest = path.join(backupRoot,name);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,original,'utf8');
}
let success=false;
try {
  for (const [name,,modified] of changes) fs.writeFileSync(p(name),modified,'utf8');
  fs.mkdirSync(path.dirname(p(modulePath)),{recursive:true});
  fs.mkdirSync(path.dirname(p(testPath)),{recursive:true});
  fs.copyFileSync(path.join(dist,'API-OVERLOAD-GATE.ts'),p(modulePath));
  fs.copyFileSync(path.join(dist,'TESTE-RADASA-NFE-RESILIENCIA-V2.mjs'),p(testPath));
  const tests=spawnSync(process.execPath,['--test',testPath],{cwd:root,encoding:'utf8',timeout:60_000});
  process.stdout.write(tests.stdout ?? ''); process.stderr.write(tests.stderr ?? '');
  if (tests.status !== 0) throw new Error('TESTES_FALHARAM');
  const cmd = process.platform === 'win32' ? 'cmd.exe' : 'pnpm';
  const args = process.platform === 'win32' ? ['/d','/s','/c','pnpm run check'] : ['run','check'];
  const check=spawnSync(cmd,args,{cwd:root,encoding:'utf8',timeout:240_000});
  process.stdout.write(check.stdout ?? ''); process.stderr.write(check.stderr ?? '');
  if (check.status!==0) throw new Error('PNPM_CHECK_FALHOU');
  success=true;
  console.log('RADASA_NFE_RESILIENCIA_V2=INSTALADA_VERIFICADA');
  console.log('BACKUP='+backupRoot);
  console.log('BANCO_DE_DADOS=NAO_ALTERADO');
} finally {
  if(!success) {
    for (const [name,original] of changes) fs.writeFileSync(p(name),original,'utf8');
    for (const name of [modulePath,testPath]) { try { fs.unlinkSync(p(name)); } catch {} }
    console.error('RADASA_NFE_RESILIENCIA_V2=REVERTIDA_NAO_PUBLICAR');
  }
}
