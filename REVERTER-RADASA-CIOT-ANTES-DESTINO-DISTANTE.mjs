#!/usr/bin/env node
/**
 * Rollback seletivo: reverte APENAS os patches CIOT V1/V2/V3/V4 de destino predominante.
 * Recupera o estado anterior à mudança a partir do backup LOCAL criado pelo próprio Radasa.
 * Não consulta banco, não chama ANTT e não publica Cloudflare.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const at = (base, rel) => path.join(base, ...rel.split('/'));
const mainRel = 'client/src/pages/CiotGerar.tsx';
const helperRel = 'shared/ciot-destinatario-predominante.ts';
const oldTests = [
  'tests/ciot-b119-envio-real.test.mjs',
  'tests/ciot-contratantes-manuais.test.mjs',
  'tests/ciot-xml-autopreenchimento-b119.test.mjs',
];
const newTests = new Map([
  ['tests/ciot-destinatario-predominante.test.mjs', [
    '3089c4510ea0aeff03ffb9c382ec8e70fc928e45de25b34fcdb1a57abfd749ea',
    '574f37db538c68405158768706d254b7b5fb09459b1d1055088bf2d301bf8122',
  ]],
  ['tests/ciot-predominante-rascunho-v2.test.mjs', [
    'f5ff60af091716c67bc90f39b3c61721458e2146ff3e37999bab441ece99f8f6',
    'f64716b211d5b58e684adc4d5193d3651f62a164ac00d818f241155091b8dec6',
  ]],
  ['tests/ciot-importacao-offline-v4.test.mjs', [
    'b3ccd4af32fe6036acdfe27675838050ddf2ed03c8c9128dc4eb38dc4bebbac6',
  ]],
]);
const markers = [
  'RADASA_CIOT_DESTINATARIO_PREDOMINANTE_V1',
  'RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2',
  'RADASA_CIOT_IMPORTAR_SEM_ROTA_V4',
];
const printMarker = 'RADASA_CIOT_LISTA_COMPACTA_E_IMPRESSAO_AUTOMATICA_V1';
const read = (base, rel) => fs.readFileSync(at(base, rel), 'utf8');
const exists = (base, rel) => fs.existsSync(at(base, rel));
const sha = buf => createHash('sha256').update(buf).digest('hex');
function abort(message) {throw new Error('ROLLBACK_CIOT_NAO_APLICADO: ' + message);}
function copy(srcBase, dstBase, rel) {
  fs.mkdirSync(path.dirname(at(dstBase, rel)), {recursive: true});
  fs.copyFileSync(at(srcBase, rel), at(dstBase, rel));
}
function scanReferences(rootDir, needle, excluding) {
  const referenced = [];
  for (const base of ['client/src', 'server', 'shared', 'tests']) {
    const start = at(rootDir, base);
    if (!fs.existsSync(start)) continue;
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        if (entry.name === 'node_modules' || entry.name === 'dist') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {walk(full); continue;}
        if (!entry.isFile() || !/\.(ts|tsx|js|mjs)$/.test(entry.name)) continue;
        const rel = path.relative(rootDir, full).replaceAll('\\', '/');
        if (excluding.has(rel)) continue;
        if (fs.readFileSync(full, 'utf8').includes(needle)) referenced.push(rel);
      }
    };
    walk(start);
  }
  return referenced;
}
function run(command, args, env = process.env, timeout = 240000) {
  const result = spawnSync(command, args, {
    cwd: root, stdio: 'inherit', env, windowsHide: true,
    timeout, shell: process.platform === 'win32' && command.toLowerCase().includes('pnpm'),
  });
  if (result.error || result.status !== 0)
    throw new Error(`VERIFICACAO_FALHOU: ${command} ${args.join(' ')}; codigo ${result.status ?? 'erro'}`);
}

if (!exists(root, 'package.json')) abort('rode o script na raiz do Radasa, ao lado do package.json');
let packageName;
try { packageName = JSON.parse(read(root, 'package.json')).name; }
catch { abort('package.json invalido'); }
if (packageName !== 'radasa-system') abort('diretorio nao e Radasa System');
if (!exists(root, mainRel)) abort(`arquivo ausente: ${mainRel}`);
if (!exists(root, 'server/services/antt-ciot.service.ts') ||
    !read(root, 'server/services/antt-ciot.service.ts').includes('pendenciasContratantesFracionada'))
  abort('backend nao tem a protecao B119 esperada; nao e seguro reverter');

const nowCode = read(root, mainRel);
const hasDistance = markers.some(token => nowCode.includes(token));
const backupsDir = at(root, '_backups-radasa');
if (!fs.existsSync(backupsDir)) abort('pasta _backups-radasa nao encontrada; nenhum arquivo alterado');
const allowedPrefixes = ['ciot-destinatario-v3-', 'ciot-destinatario-predominante-'];
const candidates = fs.readdirSync(backupsDir, {withFileTypes: true})
  .filter(item => item.isDirectory() && allowedPrefixes.some(prefix => item.name.startsWith(prefix)))
  .map(item => path.join(backupsDir, item.name))
  .filter(dir => {
    if (!exists(dir, mainRel)) return false;
    const original = read(dir, mainRel);
    return !markers.some(token => original.includes(token)) &&
      original.includes('reconciliarContratantesCte') &&
      original.includes(printMarker) &&
      original.includes('preencherJanelaComprovanteCiot');
  }).sort((a, b) => b.localeCompare(a));

if (!candidates.length) abort('backup da fase anterior ao destino distante nao encontrado; NENHUM arquivo alterado');
const selected = candidates[0];
const desired = read(selected, mainRel);
if (nowCode.includes(printMarker) !== desired.includes(printMarker))
  abort('o backup nao preserva a impressao personalizada atual');
if (nowCode.includes('reconciliarContratantesCte') !== desired.includes('reconciliarContratantesCte'))
  abort('o backup nao preserva a importacao automatica de XML');
if (nowCode === desired && !hasDistance) {
  console.log('RADASA_CIOT_ROLLBACK=JA_NA_FASE_ANTERIOR');
  console.log('BACKUP_DE_REFERENCIA=' + selected);
  process.exit(0);
}
if (!hasDistance) abort('a tela nao contem os patches de destino distante conhecidos; nao sobrescrever versao desconhecida');

// Guarda de seguranca contra exclusao de arquivos nao criados pelos instaladores V1-V4.
for (const [rel, knownHashes] of newTests) {
  if (!exists(root, rel) || exists(selected, rel)) continue;
  const actualHash = sha(fs.readFileSync(at(root, rel)));
  if (!knownHashes.includes(actualHash))
    abort(`arquivo de teste alterado desde a instalacao, nao sera excluido: ${rel}`);
}
const planned = new Map([[mainRel, {kind:'copy', base:selected}]]);
for (const rel of oldTests) {
  if (exists(selected, rel)) planned.set(rel, {kind:'copy', base:selected});
}
if (exists(root, helperRel)) {
  if (exists(selected, helperRel)) planned.set(helperRel, {kind:'copy', base:selected});
  else {
    const helper = read(root, helperRel);
    if (!helper.includes('escolherCteMaisDistante') || !helper.includes('reconciliarDestinatarios'))
      abort(`helper nao reconhecido; nao excluir: ${helperRel}`);
    planned.set(helperRel, {kind:'remove'});
  }
}
for (const [rel] of newTests) {
  if (exists(selected, rel)) planned.set(rel, {kind:'copy', base:selected});
  else if (exists(root, rel)) planned.set(rel, {kind:'remove'});
}
if (planned.get(helperRel)?.kind === 'remove') {
  const refs = scanReferences(root, 'ciot-destinatario-predominante',
    new Set([mainRel, helperRel, ...oldTests, ...newTests.keys()]));
  if (refs.length) abort('outros arquivos dependem do helper de distancia: ' + refs.join(', '));
}

const changed = [...planned].filter(([rel, action]) => {
  if (action.kind === 'remove') return exists(root, rel);
  return !exists(root, rel) || !fs.readFileSync(at(root, rel)).equals(fs.readFileSync(at(action.base, rel)));
});
console.log('BACKUP_ANTERIOR_VERIFICADO=' + selected);
console.log('ARQUIVOS_CIOT_A_REVERTER=' + changed.map(([rel]) => rel).join(', '));
if (process.argv.includes('--verificar')) {
  console.log('RADASA_CIOT_ROLLBACK=PREVISUALIZADO_SEM_ALTERACOES');
  process.exit(0);
}

const rollback = path.join(backupsDir, 'antes-rollback-ciot-' + new Date().toISOString().replace(/[:.]/g,'-'));
const touched = [];
try {
  for (const [rel, action] of changed) {
    const originallyExisted = exists(root, rel);
    if (originallyExisted) copy(root, rollback, rel);
    touched.push({rel, originallyExisted});
    if (action.kind === 'remove') fs.rmSync(at(root, rel), {force: true});
    else copy(action.base, root, rel);
  }
  for (const token of markers) {
    if (read(root, mainRel).includes(token)) throw new Error('MARCADOR_DE_DISTANCIA_AINDA_PRESENTE: ' + token);
  }
  if (!read(root, mainRel).includes(printMarker) || !read(root, mainRel).includes('reconciliarContratantesCte'))
    throw new Error('PERDA_DE_FUNCIONALIDADE_ANTERIOR');
  const focused = [...oldTests,
    'tests/ciot-listagem-e-comprovante-auto.test.mjs'].filter(rel => exists(root, rel));
  if (focused.length) run(process.execPath,
    ['--experimental-strip-types', '--test', ...focused],
    {...process.env, RADASA_TEST_ROOT: root}, 120000);
  // Nota: faz apenas verificacao local. O usuario decide se publica depois.
  run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['run','check']);
  console.log('RADASA_CIOT_ROLLBACK=RESTAURADO_E_VERIFICADO');
  console.log('BACKUP_DA_VERSAO_QUE_SAIU=' + rollback);
  console.log('B119=NAO_MODIFICADO');
  console.log('IMPRESSAO_PERSONALIZADA=PRESERVADA');
  console.log('BANCO_ANTT_CLOUDFLARE=NAO_ACESSADOS');
} catch (error) {
  for (const {rel, originallyExisted} of touched.reverse()) {
    if (originallyExisted) copy(rollback, root, rel);
    else fs.rmSync(at(root, rel), {force:true});
  }
  console.error('RADASA_CIOT_ROLLBACK=REVERTIDO_POR_FALHA');
  abort(error?.message ?? String(error));
}
