import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const folder = path.dirname(fileURLToPath(import.meta.url));
const relativeFiles = [
  'client/src/pages/CiotGerar.tsx',
  'server/services/antt-ciot.service.ts',
  'tests/ciot-fracionada-b119.test.mjs',
];
const get = (name) => path.join(root, ...name.split('/'));
const mandatory = relativeFiles.slice(0, 2);
const source = new Map();
function once(text, pattern, replacement, name) {
  const hits = [...text.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))];
  if (hits.length !== 1) throw new Error(`VERSAO_INCOMPATIVEL_${name}_MATCHES_${hits.length}`);
  return text.replace(pattern, replacement);
}
function patchClient(original) {
  if (!original.includes('const importFiles = async') || !original.includes('const removeCte =') || !original.includes('const goNext ='))
    throw new Error('VERSAO_INCOMPATIVEL_FUNCOES_CIOT');
  let s = once(original,
    /import \{ outrosContratantesFracionada, pendenciasContratantesFracionada \} from "@shared\/ciot-fracionada";/,
    'import { pendenciasContratantesFracionada } from "@shared/ciot-fracionada";', 'IMPORT');
  const start = s.indexOf('const importFiles = async');
  const end = s.indexOf('const goNext =', start);
  let block = s.slice(start, s.indexOf('const removeCte =', start));
  let removalBlock = s.slice(s.indexOf('const removeCte =', start), end);
  block = once(block,
    /\s*\/\/ B119: o principal não é repetido entre os demais contratantes\.[\s\S]*?const cteContratantePrincipal = ctes\.find\([\s\S]*?\) \?\? cteRepresentativo;\s*/,
    '\n        // Os contratantes são informados manualmente no formulário, nunca inferidos dos CT-es.\n\n',
    'CONTRATANTES_XML');
  block = block.replace(/\n\nreturn \{/, '\n\n        return {');
  block = once(block,
    /contratanteRazaoSocial:\s*current\.contratanteRazaoSocial\s*\|\|\s*cteContratantePrincipal\.tomadorNome\s*\|\|\s*cteContratantePrincipal\.remetenteNome,\s*contratanteCnpj: contratantePrincipal,/,
    'contratanteRazaoSocial: current.contratanteRazaoSocial,\n          contratanteCnpj: current.contratanteCnpj,',
    'CONTRATANTE_PRINCIPAL');
  block = once(block, /tipoOperacao: resumo\.tipoOperacao,/, 'tipoOperacao: current.tipoOperacao,', 'TIPO_IMPORT');
  block = once(block,
    /cnpjsCargaFracionada:\s*resumo\.tipoOperacao === "FRACIONADA"\s*\? outrosContratantesFracionada\(\s*resumo\.cnpjs,\s*contratantePrincipal,\s*\)\.join\(", "\)\s*: "",/,
    'cnpjsCargaFracionada: current.cnpjsCargaFracionada,', 'DEMAIS_IMPORT');
  removalBlock = once(removalBlock, /tipoOperacao: resumo\.tipoOperacao,/, 'tipoOperacao: current.tipoOperacao,', 'TIPO_REMOVER');
  removalBlock = once(removalBlock,
    /cnpjsCargaFracionada:\s*resumo\.tipoOperacao === "FRACIONADA"\s*\? outrosContratantesFracionada\(\s*resumo\.cnpjs,\s*current\.contratanteCnpj,\s*\)\.join\(", "\)\s*: "",/,
    'cnpjsCargaFracionada: current.cnpjsCargaFracionada,', 'DEMAIS_REMOVER');
  s = s.slice(0, start) + block + removalBlock + s.slice(end);
  s = once(s,
    /Contratante e documentos CT-e vinculados\./,
    'Contratantes devem ser informados manualmente. O XML do CT-e preenche os dados do documento e da carga, mas não os contratantes da operação.',
    'INSTRUCAO_TELA');
  // Remove a heurística que classificava o tipo da operação usando CPF/CNPJ extraído do XML.
  s = once(s,
    /const resumoDosCtes = \(ctes: CiotCte\[\]\) => \{\s*const cnpjs = Array\.from\(\s*new Set\(\s*ctes\s*\.map\(\(cte\) => digits\(cte\.tomadorCnpj \|\| cte\.remetenteCnpj\)\)\s*\.filter\(Boolean\),\s*\),\s*\);\s*const fracionada = ctes\.length > 1 && cnpjs\.length > 1;\s*return \{\s*tipoOperacao: fracionada \? \("FRACIONADA" as const\) : \("LOTACAO" as const\),\s*cnpjs,/,
    'const resumoDosCtes = (ctes: CiotCte[]) => {\n    return {',
    'TIPO_XML');
  return s;
}
function patchBackend(s) {
  return once(s,
    /const contractorCnpj = digits\(\s*firstUseful\(ciot\.contratanteCnpj, cte\?\.tomadorCnpj, cte\?\.remetenteCnpj, ""\),\s*\);/,
    'const contractorCnpj = digits(ciot.contratanteCnpj);',
    'BACKEND_SEM_FALLBACK_XML');
}
function patchPriorTest(s) {
  const old1 = 'assert.match(client, /outrosContratantesFracionada\\(/);';
  const old2 = 'assert.match(client, /const contratantePrincipal = digits\\(/);';
  if (!s.includes(old1) && !s.includes(old2)) return s;
  if (!s.includes(old1) || !s.includes(old2)) throw new Error('TESTE_B119_INCOMPATIVEL');
  return s.replace(old1, 'assert.doesNotMatch(client, /outrosContratantesFracionada\\(/);')
    .replace(old2, 'assert.match(client, /contratanteCnpj: current\\.contratanteCnpj/);');
}
function testFiles() {
  const args = [
    '--experimental-strip-types', '--test', path.join(folder, 'tests', 'ciot-contratantes-manuais.test.mjs'),
  ];
  const prior = get(relativeFiles[2]);
  if (fs.existsSync(prior)) args.push(prior);
  return args;
}
const file1 = get(relativeFiles[0]);
const file2 = get(relativeFiles[1]);
for (const f of mandatory) if (!fs.existsSync(get(f))) throw new Error(`FONTE_AUSENTE_${f}`);
const alreadyPatched = fs.readFileSync(file1, 'utf8').includes('contratanteCnpj: current.contratanteCnpj')
  && fs.readFileSync(file2, 'utf8').includes('const contractorCnpj = digits(ciot.contratanteCnpj);')
  && !fs.readFileSync(file1, 'utf8').includes('outrosContratantesFracionada(');
if (alreadyPatched) {
  execFileSync(process.execPath, testFiles(), { cwd: root, env: { ...process.env, RADASA_TEST_ROOT: root }, stdio: 'inherit' });
  console.log('RADASA_CIOT_CONTRATANTES=JA_CORRIGIDOS_TESTADOS');
  process.exit(0);
}
for (const f of relativeFiles) if (fs.existsSync(get(f))) source.set(f, fs.readFileSync(get(f), 'utf8'));
const updated = new Map([
  [relativeFiles[0], patchClient(source.get(relativeFiles[0]))],
  [relativeFiles[1], patchBackend(source.get(relativeFiles[1]))],
]);
if (source.has(relativeFiles[2])) updated.set(relativeFiles[2], patchPriorTest(source.get(relativeFiles[2])));
const backupDir = path.join(root, '_backups-radasa', `ciot-contratantes-manuais-${new Date().toISOString().replace(/[:.]/g,'-')}`);
fs.mkdirSync(backupDir, { recursive: true });
for (const [name, original] of source) {
  const backup = path.join(backupDir, ...name.split('/'));
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.writeFileSync(backup, original);
}
try {
  for (const [name, value] of updated) fs.writeFileSync(get(name), value);
  execFileSync(process.execPath, testFiles(), { cwd: root, env: { ...process.env, RADASA_TEST_ROOT: root }, stdio: 'inherit' });
  console.log('RADASA_CIOT_CONTRATANTES=CORRIGIDOS_E_TESTADOS');
  console.log(`RADASA_BACKUP=${backupDir}`);
  console.log('ANTT=NAO_ACESSADA');
  console.log('NEON=NAO_ACESSADO');
  console.log('DEPLOY=NAO_EXECUTADO');
} catch (error) {
  for (const [name, original] of source) fs.writeFileSync(get(name), original);
  console.error('RADASA_CIOT_CONTRATANTES=ALTERACOES_REVERTIDAS');
  throw error;
}
