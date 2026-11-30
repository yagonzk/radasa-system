#!/usr/bin/env node
// RADASA CIOT V2.1: restaura a dependencia do helper V1 se ausente, sem modificar banco.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const inProject = rel => path.join(root, rel);
const inPack = rel => path.join(root, 'RADASA-CIOT-DESTINATARIO-V2', rel);
const relClient = 'client/src/pages/CiotGerar.tsx';
const relHelper = 'shared/ciot-destinatario-predominante.ts';
const relTest = 'tests/ciot-predominante-rascunho-v2.test.mjs';
const markerV1 = 'RADASA_CIOT_DESTINATARIO_PREDOMINANTE_V1';
const markerV2 = 'RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2';
const fail = message => { throw new Error('CIOT_V2_1_NAO_INSTALADO: ' + message); };
const read = f => fs.readFileSync(f, 'utf8');

// Etapa preflight: nenhuma alteracao antes de todas as compatibilidades conferidas.
if (!fs.existsSync(inProject('package.json')) ||
    JSON.parse(read(inProject('package.json'))).name !== 'radasa-system') {
  fail('execute na raiz do projeto Radasa');
}
for (const rel of [relClient, 'server/services/antt-ciot.service.ts',
  'shared/ciot-fracionada.ts', 'shared/ciot-xml-sugestoes.ts']) {
  if (!fs.existsSync(inProject(rel))) fail('arquivo do projeto ausente: ' + rel);
}
for (const rel of ['patch-ciot-rascunho-v2.json', 'ciot-destinatario-predominante-v1.ts',
  'ciot-destinatario-predominante.ts', 'ciot-predominante-rascunho-v2.test.mjs']) {
  if (!fs.existsSync(inPack(rel))) fail('ZIP incompleto: ' + rel);
}
const service = read(inProject('server/services/antt-ciot.service.ts'));
if (!service.includes('ContratantesCargFrac: contratantesFracionada') ||
    !service.includes('pendenciasContratantesFracionada')) {
  fail('protecao B119 nao encontrada; nenhum arquivo alterado');
}
const originalClient = read(inProject(relClient));
const alreadyV2 = originalClient.includes(markerV2);
if (!alreadyV2 && (!originalClient.includes(markerV1) ||
    !originalClient.includes('reconciliarDestinatarios'))) {
  fail('a tela atual nao contem a versao V1 de destino predominante. ' +
       'Nao e seguro aplicar V2 sobre esta tela; nenhum arquivo alterado');
}
const originalV1Helper = read(inPack('ciot-destinatario-predominante-v1.ts'));
const helperV2 = read(inPack('ciot-destinatario-predominante.ts'));
const helperPresent = fs.existsSync(inProject(relHelper));
const originalHelper = helperPresent ? read(inProject(relHelper)) : originalV1Helper;
if (!alreadyV2 &&
    !originalHelper.includes('const identidadeFoiManual = edicaoManual || (!!cnpjAtual && !anterior.has(cnpjAtual));')) {
  fail('helper local difere da versao V1; nenhuma alteracao realizada');
}
if (alreadyV2 && helperPresent && originalHelper !== helperV2) {
  fail('tela V2 ja presente, mas helper modificado localmente; nao sobrescrever');
}
const patch = JSON.parse(read(inPack('patch-ciot-rascunho-v2.json')));
let updatedClient = originalClient;
if (!alreadyV2) {
  for (const h of patch) {
    if (typeof h.old !== 'string' || typeof h.new !== 'string') fail('patch invalido');
    const matches = updatedClient.split(h.old).length - 1;
    if (matches !== 1) fail('versao da tela incompativel no trecho ' + h.label +
      ' (' + matches + ' ocorrencias). Nada foi modificado');
    updatedClient = updatedClient.replace(h.old, h.new);
  }
  if (!updatedClient.includes(markerV2)) fail('patch incompleto; nenhum arquivo alterado');
}
const planned = new Map([
  [relClient, updatedClient],
  [relHelper, helperV2],
  [relTest, read(inPack('ciot-predominante-rascunho-v2.test.mjs'))],
]);
const changes = [...planned].filter(([rel, next]) =>
  !fs.existsSync(inProject(rel)) || read(inProject(rel)) !== next);
if (!changes.length) {
  console.log('RADASA_CIOT_DESTINATARIO_V2_1=JA_INSTALADO');
  process.exit(0);
}
const backup = path.join(root, '_backups-radasa',
  'ciot-destinatario-v2-1-' + new Date().toISOString().replace(/[:.]/g, '-'));
const touched = [];
try {
  for (const [rel, content] of changes) {
    const existed = fs.existsSync(inProject(rel));
    if (existed) {
      fs.mkdirSync(path.dirname(path.join(backup, rel)), { recursive: true });
      fs.copyFileSync(inProject(rel), path.join(backup, rel));
    }
    touched.push({ rel, existed });
    fs.mkdirSync(path.dirname(inProject(rel)), { recursive: true });
    fs.writeFileSync(inProject(rel), content, 'utf8');
  }
  const tests = [relTest, 'tests/ciot-destinatario-predominante.test.mjs',
    'tests/ciot-b119-envio-real.test.mjs',
    'tests/ciot-xml-autopreenchimento-b119.test.mjs',
    'tests/ciot-contratantes-manuais.test.mjs']
    .filter(rel => fs.existsSync(inProject(rel)));
  const testRun = spawnSync(process.execPath,
    ['--experimental-strip-types', '--test', ...tests],
    { cwd: root, env: { ...process.env, RADASA_TEST_ROOT: root },
      encoding: 'utf8', timeout: 120000, windowsHide: true });
  if (testRun.stdout) process.stdout.write(testRun.stdout);
  if (testRun.stderr) process.stderr.write(testRun.stderr);
  if (testRun.error || testRun.status !== 0) throw new Error('TESTES_CIOT_V2_1_FALHARAM');
  if (!process.argv.includes('--somente-testes')) {
  console.log('Executando pnpm run check...');
  const check = spawnSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
    ['run', 'check'], { cwd: root, stdio: 'inherit',
      shell: process.platform === 'win32', timeout: 240000, windowsHide: true });
  if (check.error || check.status !== 0) throw new Error('CHECK_TYPESCRIPT_FALHOU');
  }
  console.log('RADASA_CIOT_DESTINATARIO_V2_1=TESTADO_NO_AMBIENTE_ISOLADO');
  if (!helperPresent) console.log('HELPER_V1_AUSENTE=RECUPERADO_E_ATUALIZADO_V2');
  console.log('BACKUP=' + backup);
  console.log('BANCO_ANTT_CLOUDFLARE=NAO_ALTERADOS');
} catch (error) {
  for (const { rel, existed } of touched.reverse()) {
    if (existed) fs.copyFileSync(path.join(backup, rel), inProject(rel));
    else fs.rmSync(inProject(rel), { force: true });
  }
  console.error('RADASA_CIOT_DESTINATARIO_V2_1=REVERTIDO: ' +
    (error?.message ?? String(error)));
  process.exitCode = 1;
}
