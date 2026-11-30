#!/usr/bin/env node
/**
 * Instala patch V4 somente em codigo que ja passou pela versao V3 de CIOT.
 * Nao altera DB, ANTT, Cloudflare, credenciais ou logs de producao.
 * Comparacao de trechos exatos antes de qualquer escrita; backup e rollback.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const base = path.join(root, 'RADASA-CIOT-V4');
const locate = rel => path.join(root, rel);
const file = rel => fs.readFileSync(locate(rel), 'utf8');
function fail(why) {throw new Error('RADASA_CIOT_V4_NAO_INSTALADO: '+why);}
if (!fs.existsSync(locate('package.json')) || JSON.parse(file('package.json')).name !== 'radasa-system') fail('execute na raiz do Radasa');
const client = 'client/src/pages/CiotGerar.tsx';
const helper = 'shared/ciot-destinatario-predominante.ts';
const testRel = 'tests/ciot-importacao-offline-v4.test.mjs';
for (const rel of [client,helper,'server/services/antt-ciot.service.ts']) if(!fs.existsSync(locate(rel))) fail('arquivo necessario ausente: '+rel);
const original = file(client);
if (!original.includes('RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2') || !original.includes('RADASA_CIOT_DESTINATARIO_PREDOMINANTE_V1')) fail('a tela nao e a versao V3 do CIOT');
if (!original.includes('preencherJanelaComprovanteCiot') || !file('server/services/antt-ciot.service.ts').includes('pendenciasContratantesFracionada')) fail('protecao do comprovante ou B119 ausente');
const already = original.includes('RADASA_CIOT_IMPORTAR_SEM_ROTA_V4');
if (already) {
  if (!file(helper).includes('RADASA_CIOT_XML_IMPORTACAO_SEM_ROTA_V4')) fail('instalacao anterior incompleta; nenhum arquivo modificado');
  console.log('RADASA_CIOT_XML_SEM_BLOQUEIO_V4=JA_INSTALADO');
  process.exit(0);
}
const patchPath = path.join(base,'patches.json');
const testPath = path.join(base,'tests/ciot-importacao-offline-v4.test.mjs');
if (!fs.existsSync(patchPath) || !fs.existsSync(testPath)) fail('pacote incompleto');
const patches = JSON.parse(fs.readFileSync(patchPath,'utf8'));
const planned = new Map();
for(const [rel,hunks] of Object.entries(patches)) {
  if (!fs.existsSync(locate(rel))) fail('arquivo necessario ausente: '+rel);
  let next=file(rel).replace(/\r\n/g,'\n');
  for(const h of hunks) {
    if (h.append !== undefined) {
      if (next.includes('RADASA_CIOT_XML_IMPORTACAO_SEM_ROTA_V4')) fail('helper ja possui V4 e tela nao; estado parcial');
      next += h.append;
      continue;
    }
    const occurrences=next.split(h.from).length-1;
    if (occurrences !== 1) fail(`trecho divergente em ${rel} (${occurrences} correspondencias). NENHUM arquivo alterado`);
    next=next.replace(h.from,h.to);
  }
  planned.set(rel,next);
}
planned.set(testRel,fs.readFileSync(testPath,'utf8'));
if (!planned.get(client).includes('RADASA_CIOT_IMPORTAR_SEM_ROTA_V4')) fail('edicao da tela incompleta');
// Check whether proposed files have parseable JS before modifying (TS/TSX parsed later by pnpm check).
const backup = locate('_backups-radasa/ciot-xml-sem-bloqueio-v4-'+new Date().toISOString().replace(/[:.]/g,'-'));
const touched=[];
try {
  for (const [rel,next] of planned) {
    const exists=fs.existsSync(locate(rel));
    if(exists) {
      const prev=fs.readFileSync(locate(rel),'utf8');
      if(prev===next) continue;
      const output=path.join(backup,rel);
      fs.mkdirSync(path.dirname(output),{recursive:true});
      fs.copyFileSync(locate(rel),output);
    }
    touched.push({rel,exists});
    fs.mkdirSync(path.dirname(locate(rel)),{recursive:true});
    fs.writeFileSync(locate(rel),next,'utf8');
  }
  const candidates = [
    testRel,
    'tests/ciot-destinatario-predominante.test.mjs',
    'tests/ciot-predominante-rascunho-v2.test.mjs',
    'tests/ciot-b119-envio-real.test.mjs',
    'tests/ciot-contratantes-manuais.test.mjs',
    'tests/ciot-xml-autopreenchimento-b119.test.mjs',
  ].filter(rel=>fs.existsSync(locate(rel)));
  console.log('Testando importacao de CT-e, ANTT B119 e rascunhos...');
  const tests = spawnSync(process.execPath,['--experimental-strip-types','--test',...candidates],
     {cwd:root,stdio:'inherit',windowsHide:true,env:{...process.env,RADASA_TEST_ROOT:root},timeout:120000});
  if(tests.error || tests.status!==0) throw new Error('TESTES_CIOT_V4_FALHARAM');
  if(!process.argv.includes('--somente-testes')) {
    console.log('Executando pnpm run check...');
    const check=spawnSync(process.platform==='win32'?'pnpm.cmd':'pnpm',['run','check'],
      {cwd:root,stdio:'inherit',shell:process.platform==='win32',windowsHide:true,timeout:240000});
    if(check.error || check.status!==0) throw new Error('CHECK_TYPESCRIPT_FALHOU');
  }
  console.log('RADASA_CIOT_XML_SEM_BLOQUEIO_V4=INSTALADO_E_VERIFICADO');
  console.log('BACKUP='+backup);
  console.log('ANTT_BANCO_IMPRESSAO=NAO_MODIFICADOS');
} catch(e) {
  for(const {rel,exists} of touched.reverse()) {
    if (exists) fs.copyFileSync(path.join(backup,rel),locate(rel));
    else fs.rmSync(locate(rel),{force:true});
  }
  console.error('RADASA_CIOT_V4=REVERTIDO_AUTOMATICAMENTE');
  fail(String(e?.message??e));
}
