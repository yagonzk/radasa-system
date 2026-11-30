#!/usr/bin/env node
// RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2 - sem acesso a banco, ANTT ou Cloudflare
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const relClient='client/src/pages/CiotGerar.tsx';
const relHelper='shared/ciot-destinatario-predominante.ts';
const relTest='tests/ciot-predominante-rascunho-v2.test.mjs';
const at=rel=>path.join(root,rel);
const pack=rel=>path.join(root,'RADASA-CIOT-DESTINATARIO-V2',rel);
const marker='RADASA_CIOT_RASCUNHO_PREDOMINANTE_V2';
function fail(message){throw new Error('INSTALACAO_CIOT_V2_INTERROMPIDA: '+message);}
const project=at('package.json');
if(!fs.existsSync(project) || JSON.parse(fs.readFileSync(project,'utf8')).name!=='radasa-system') fail('execute na pasta raiz do Radasa original');
for(const rel of [relClient,relHelper,'server/services/antt-ciot.service.ts','shared/ciot-fracionada.ts','shared/ciot-xml-sugestoes.ts']) {
 if(!fs.existsSync(at(rel))) fail('arquivo obrigatorio ausente: '+rel);
}
for(const rel of ['patch-ciot-rascunho-v2.json','ciot-destinatario-predominante.ts','ciot-predominante-rascunho-v2.test.mjs']) {
 if(!fs.existsSync(pack(rel))) fail('arquivo do ZIP ausente: '+rel);
}
const originalClient=fs.readFileSync(at(relClient),'utf8');
const oldHelper=fs.readFileSync(at(relHelper),'utf8');
const service=fs.readFileSync(at('server/services/antt-ciot.service.ts'),'utf8');
if(!service.includes('ContratantesCargFrac: contratantesFracionada') || !service.includes('pendenciasContratantesFracionada')) fail('protecao B119 ausente');
if(!originalClient.includes('RADASA_CIOT_DESTINATARIO_PREDOMINANTE_V1') || !originalClient.includes('reconciliarDestinatarios')) fail('correcao V1 de destinatario ainda nao instalada');
if(originalClient.includes(marker)) {console.log('RADASA_CIOT_DESTINATARIO_V2=JA_INSTALADO');process.exit(0);}
if(!oldHelper.includes('const identidadeFoiManual = edicaoManual || (!!cnpjAtual && !anterior.has(cnpjAtual));')) fail('helper alterado e diferente da V1; nada foi modificado');
const hunks=JSON.parse(fs.readFileSync(pack('patch-ciot-rascunho-v2.json'),'utf8'));
let updated=originalClient;
for(const h of hunks){
 const n=updated.split(h.old).length-1;
 if(n!==1) fail('incompatibilidade da tela, bloco '+h.label+' ('+n+' correspondencias); nada foi alterado');
 updated=updated.replace(h.old,h.new);
}
if(!updated.includes(marker)) fail('patch V2 incompleto; nada foi alterado');
const proposedHelper=fs.readFileSync(pack('ciot-destinatario-predominante.ts'),'utf8');
const proposedTest=fs.readFileSync(pack('ciot-predominante-rascunho-v2.test.mjs'),'utf8');
const intended=new Map([[relClient,updated],[relHelper,proposedHelper],[relTest,proposedTest]]);
const backup=path.join(root,'_backups-radasa','ciot-destinatario-v2-'+new Date().toISOString().replace(/[:.]/g,'-'));
const touched=[];
try {
 for(const [rel,code] of intended){
  const existed=fs.existsSync(at(rel));
  if(existed){fs.mkdirSync(path.dirname(path.join(backup,rel)),{recursive:true});fs.copyFileSync(at(rel),path.join(backup,rel));}
  touched.push({rel,existed});
  fs.mkdirSync(path.dirname(at(rel)),{recursive:true});fs.writeFileSync(at(rel),code,'utf8');
 }
 const tests=[relTest,'tests/ciot-destinatario-predominante.test.mjs','tests/ciot-b119-envio-real.test.mjs','tests/ciot-xml-autopreenchimento-b119.test.mjs','tests/ciot-contratantes-manuais.test.mjs'].filter(r=>fs.existsSync(at(r)));
 const test=spawnSync(process.execPath,['--experimental-strip-types','--test',...tests],{cwd:root,env:{...process.env,RADASA_TEST_ROOT:root},encoding:'utf8',timeout:120000,windowsHide:true});
 if(test.stdout) process.stdout.write(test.stdout);
 if(test.stderr) process.stderr.write(test.stderr);
 if(test.error||test.status!==0) throw new Error('TESTES_V2_FALHARAM');
 console.log('Executando pnpm run check...');
 const check=spawnSync(process.platform==='win32'?'pnpm.cmd':'pnpm',['run','check'],{cwd:root,stdio:'inherit',shell:process.platform==='win32',timeout:240000,windowsHide:true});
 if(check.error||check.status!==0) throw new Error('CHECK_TYPESCRIPT_FALHOU');
 console.log('RADASA_CIOT_DESTINATARIO_V2=CORRIGIDO_E_VERIFICADO');
 console.log('BACKUP='+backup);
 console.log('B119_XML_IMPRESSAO=RESULTADOS_PRESERVADOS');
 console.log('ANTT_BANCO_CLOUDFLARE=NAO_ALTERADOS');
} catch(error){
 for(const {rel,existed} of touched.reverse()){
  if(existed)fs.copyFileSync(path.join(backup,rel),at(rel));
  else fs.rmSync(at(rel),{force:true});
 }
 console.error('RADASA_CIOT_DESTINATARIO_V2=REVERTIDO; '+(error?.message??String(error)));
 process.exitCode=1;
}
