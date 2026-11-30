#!/usr/bin/env node
/**
 * CIOT V3: instalacao integrada para tela com/sem V1 (sem sobrescrever
 * a impressao personalizada). Aplica V1 e V2 em copia isolada, executa
 * testes nesta copia, realiza backup e check real antes de confirmar.
 * Nao envia pedidos a ANTT nem acessa banco.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const bundle = path.join(root, 'RADASA-CIOT-V3');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'radasa-ciot-v3-'));
const required = [
  'package.json', 'client/src/pages/CiotGerar.tsx',
  'server/services/antt-ciot.service.ts', 'shared/ciot-fracionada.ts',
  'shared/ciot-xml-sugestoes.ts',
];
const mutable = [
  'client/src/pages/CiotGerar.tsx',
  'shared/ciot-destinatario-predominante.ts',
  'tests/ciot-destinatario-predominante.test.mjs',
  'tests/ciot-predominante-rascunho-v2.test.mjs',
  'tests/ciot-b119-envio-real.test.mjs',
  'tests/ciot-contratantes-manuais.test.mjs',
  'tests/ciot-xml-autopreenchimento-b119.test.mjs',
];
const at = (base, rel) => path.join(base, rel);
const exists = (base, rel) => fs.existsSync(at(base, rel));
function fail(message) { throw new Error('RADASA_CIOT_V3_NAO_INSTALADO: ' + message); }
function copy(baseFrom, baseTo, rel) {
  fs.mkdirSync(path.dirname(at(baseTo, rel)), {recursive:true});
  fs.copyFileSync(at(baseFrom, rel), at(baseTo, rel));
}
function writeStage(relative, bytes) {
  const filename = at(stage, relative);
  fs.mkdirSync(path.dirname(filename), {recursive:true});
  fs.writeFileSync(filename, bytes);
}
function run(script, args, dir) {
  const result = spawnSync(process.execPath, [script, ...args],
    {cwd:dir, encoding:'utf8', windowsHide:true, timeout:180000,
      env:{...process.env, RADASA_TEST_ROOT:dir}});
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) {
    fail(`a aplicacao isolada de ${script} foi rejeitada (codigo ${result.status ?? 'sem resposta'}). Seu projeto nao foi alterado.`);
  }
}

try {
  if (fs.realpathSync(process.cwd()).toLowerCase() !== fs.realpathSync(root).toLowerCase()) {
    // O script deve ficar e ser executado a partir da raiz do Radasa.
    fail('execute na pasta do projeto Radasa');
  }
  for (const rel of required) if (!exists(root, rel)) fail(`arquivo obrigatorio ausente: ${rel}`);
  if (JSON.parse(fs.readFileSync(at(root,'package.json'),'utf8')).name !== 'radasa-system')
    fail('package.json nao corresponde ao Radasa');
  for (const rel of ['INSTALAR-V1.mjs', 'INSTALAR-V2.mjs']) {
    if (!exists(bundle,rel)) fail('ZIP incompleto: ' + rel);
  }
  if (!fs.readFileSync(at(root,'server/services/antt-ciot.service.ts'),'utf8').includes('pendenciasContratantesFracionada'))
    fail('protecao B119 do servidor nao encontrada');

  for (const rel of [...required, ...mutable]) {
    if (exists(root,rel)) copy(root,stage,rel);
  }
  for (const rel of [
      'INSTALAR-V1.mjs', 'INSTALAR-V2.mjs',
      'RADASA-CIOT-DESTINO-PREDOMINANTE/shared/ciot-destinatario-predominante.ts',
      'RADASA-CIOT-DESTINO-PREDOMINANTE/tests/ciot-destinatario-predominante.test.mjs',
      'RADASA-CIOT-DESTINATARIO-V2/patch-ciot-rascunho-v2.json',
      'RADASA-CIOT-DESTINATARIO-V2/ciot-destinatario-predominante-v1.ts',
      'RADASA-CIOT-DESTINATARIO-V2/ciot-destinatario-predominante.ts',
      'RADASA-CIOT-DESTINATARIO-V2/ciot-predominante-rascunho-v2.test.mjs',
    ]) {
    if (!exists(bundle,rel)) fail('ZIP incompleto: ' + rel);
    copy(bundle,stage,rel);
  }

  // Se V1 nao estiver presente, ela e aplicada ao codigo atual da tela.
  // A V2 depois corrige tambem os rascunhos e o preparar/emissao.
  const client = fs.readFileSync(at(stage,mutable[0]),'utf8');
  const v2 = client.includes('RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2');
  if (!v2) {
    if (!client.includes('RADASA_CIOT_DESTINATARIO_PREDOMINANTE_V1')) {
      run('INSTALAR-V1.mjs',['--somente-testes'],stage);
    }
    run('INSTALAR-V2.mjs',['--somente-testes'],stage);
  } else {
    // Reexecuta os testes do V2 no ambiente isolado, preservando a tela.
    run('INSTALAR-V2.mjs',['--somente-testes'],stage);
  }

  const newClient = fs.readFileSync(at(stage,mutable[0]), 'utf8');
  if (!newClient.includes('RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2') ||
      !newClient.includes('reconciliarDestinatarios') ||
      !newClient.includes('consultarDistanciasDosCtes'))
    fail('a aplicacao isolada nao gerou todos os controles previstos');
  const originalClient = fs.readFileSync(at(root,mutable[0]), 'utf8');
  // Nunca perder impressao automatica nem seus modais existentes.
  const printMarker = 'RADASA_CIOT_LISTA_COMPACTA_E_IMPRESSAO_AUTOMATICA_V1';
  if (originalClient.includes(printMarker) && !newClient.includes(printMarker))
    fail('a versao personalizada de impressao seria perdida');
  for (const token of ['preencherJanelaComprovanteCiot', 'const emit']) {
    if (originalClient.includes(token) && !newClient.includes(token))
      fail('fluxo de comprovante/emissao foi alterado indevidamente');
  }

  const changes = mutable.filter(rel => exists(stage,rel) &&
    (!exists(root,rel) || !fs.readFileSync(at(root,rel)).equals(fs.readFileSync(at(stage,rel)))));
  if (!changes.length) {
    console.log('RADASA_CIOT_DESTINATARIO_V3=JA_INSTALADO');
    process.exitCode = 0;
  } else {
    const backup = at(root, '_backups-radasa/ciot-destinatario-v3-' + new Date().toISOString().replace(/[:.]/g,'-'));
    const touched=[];
    try {
      for (const rel of changes) {
        const existed = exists(root,rel);
        if (existed) copy(root,backup,rel);
        touched.push({rel, existed});
        copy(stage,root,rel);
      }
      console.log('Executando pnpm run check no projeto real...');
      const check = spawnSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
        ['run','check'], { cwd:root, stdio:'inherit', windowsHide:true, timeout:240000,
          shell:process.platform === 'win32' });
      if (check.error || check.status !== 0) throw new Error('CHECK_TYPESCRIPT_FALHOU');
      console.log('RADASA_CIOT_DESTINATARIO_V3=CORRIGIDO_E_VERIFICADO');
      console.log('BACKUP=' + backup);
      console.log('IMPRESSAO_E_BACKEND_ANTT=NAO_MODIFICADOS');
    } catch (error) {
      for (const {rel, existed} of touched.reverse()) {
        if (existed) copy(backup,root,rel);
        else fs.rmSync(at(root,rel), {force:true});
      }
      fail('checagem final falhou, todos os arquivos foram revertidos: ' + (error?.message ?? error));
    }
  }
} finally {
  fs.rmSync(stage, {recursive:true, force:true});
}
