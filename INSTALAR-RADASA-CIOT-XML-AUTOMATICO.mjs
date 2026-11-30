import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Patch localized for the ORIGINAL Radasa, preserving CIOT print and all unrelated files.
// No DB, ANTT, git or Cloudflare calls.
const root = path.dirname(fileURLToPath(import.meta.url));
const payload = path.join(root, 'RADASA-CIOT-XML-AUTO');
const clientFile = 'client/src/pages/CiotGerar.tsx';
const serviceFile = 'server/services/antt-ciot.service.ts';
const b119File = 'shared/ciot-fracionada.ts';
const helperFile = 'shared/ciot-xml-sugestoes.ts';
const testFile = 'tests/ciot-xml-autopreenchimento-b119.test.mjs';
const oldTestFiles = ['tests/ciot-contratantes-manuais.test.mjs','tests/ciot-b119-envio-real.test.mjs'];
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(root, rel));
const NL = '\n';
function ensure(expr, message) { if (!expr) throw new Error('VERSAO_INCOMPATIVEL_NAO_MODIFICADA: ' + message); }
function scopedReplace(segment, pattern, replacement, tag) {
  ensure(pattern.test(segment), tag);
  return segment.replace(pattern, replacement);
}
function patchClient(original) {
  if (original.includes('reconciliarContratantesCte(ctes, current.ctes, current)')) {
    ensure(original.split('reconciliarContratantesCte(ctes, current.ctes, current)').length === 3 && original.includes('ciot-xml-sugestoes.js'), 'instalacao XML parcial');
    return original;
  }
  ensure(original.includes('const importFiles = async') && original.includes('const removeCte =') && original.includes('const goNext ='), 'limites da pagina CIOT ausentes');
  ensure(original.includes('import { formatCpfCnpjInput } from "@/lib/documentMasks";'), 'imports desconhecidos');
  let source = original.replace('import { formatCpfCnpjInput } from "@/lib/documentMasks";',
    'import { formatCpfCnpjInput } from "@/lib/documentMasks";\nimport { reconciliarContratantesCte } from "../../../shared/ciot-xml-sugestoes.js";');
  const start = source.indexOf('const importFiles = async');
  const middle = source.indexOf('const removeCte =',start);
  const end = source.indexOf('const goNext =',middle);
  ensure(start>=0 && middle>start && end>middle, 'funcoes CIOT nao localizadas');
  let imported=source.slice(start,middle);
  let removed=source.slice(middle,end);
  imported=scopedReplace(imported,/const contratadoPrincipal = primeiroCte;/,
    'const contratadoPrincipal = primeiroCte;\n        const sugestaoXml = reconciliarContratantesCte(ctes, current.ctes, current);','import contratante principal');
  imported=scopedReplace(imported,/contratanteRazaoSocial:[\s\S]*?,\r?\n\s*contratanteCnpj:[\s\S]*?,\r?\n\s*empresaId:/,
    'contratanteRazaoSocial: sugestaoXml.contratanteRazaoSocial,\n          contratanteCnpj: sugestaoXml.contratanteCnpj,\n          empresaId:','preencher nome/CNPJ');
  imported=scopedReplace(imported,/tipoOperacao:\s*(?:resumo|current)\.tipoOperacao,/,
    'tipoOperacao: sugestaoXml.tipoOperacao,','tipo importacao');
  imported=scopedReplace(imported,/cnpjsCargaFracionada:[\s\S]*?(?=\r?\n\s*ctes,)/,
    'cnpjsCargaFracionada: sugestaoXml.cnpjsCargaFracionada,','adicionais importacao');
  removed=scopedReplace(removed,/const contratadoPrincipal = resumo\.contratadoPrincipal;/,
    'const contratadoPrincipal = resumo.contratadoPrincipal;\n      const sugestaoXml = reconciliarContratantesCte(ctes, current.ctes, current);','remocao XML');
  removed=scopedReplace(removed,/tipoOperacao:\s*(?:resumo|current)\.tipoOperacao,/,
    'tipoOperacao: sugestaoXml.tipoOperacao,','tipo remocao');
  removed=scopedReplace(removed,/cnpjsCargaFracionada:[\s\S]*?(?=\r?\n\s*pesoKg:)/,
    'cnpjsCargaFracionada: sugestaoXml.cnpjsCargaFracionada,','adicionais remocao');
  source = source.slice(0,start)+imported+removed+source.slice(end);
  // Changes only explanatory text; still requires operator review before ANTT emission.
  source=source.replace('Os contratantes devem ser informados manualmente, separados por vírgula, e devem ser diferentes do principal. Não são obtidos do XML.',
    'O XML sugere tomadores distintos; confira quem realmente contratou o frete antes de emitir. Edite os CPF/CNPJs se necessário. O principal não pode aparecer entre os adicionais.');
  source = source.replace('documentosUnicos(item.cnpjsCargaFracionada).includes(digits(item.contratanteCnpj)))',
    'documentosUnicos(item.cnpjsCargaFracionada).includes(digits(item.contratanteCnpj ?? "")))');
  return source;
}
function replaceNamedTest(src, name, replacement) {
  const start=src.indexOf(`test('${name}'`);
  if (start<0) return src;
  let end=src.indexOf('\ntest(',start+1);
  if (end<0) end=src.length;
  return src.slice(0,start) + replacement.trimEnd()+'\n' +src.slice(end);
}
function updateHistoricalTests(relative, original) {
 if (relative.endsWith('ciot-contratantes-manuais.test.mjs')) {
   let updated=original;
   updated=replaceNamedTest(updated,'a importação dos CT-es não preenche o contratante principal a partir do XML',
   `test('importação sugere tomador apenas se principal estiver vazio', () => {
  assert.match(imported, /reconciliarContratantesCte\\(ctes, current\\.ctes, current\\)/);
  assert.match(imported, /contratanteCnpj:\\s*sugestaoXml\\.contratanteCnpj/);
});`);
   updated=replaceNamedTest(updated,'a importação preserva a escolha manual de carga fracionada e os demais contratantes',
   `test('a importação preserva dados manuais e filtra principal nos adicionais', () => {
  assert.match(imported, /tipoOperacao:\\s*sugestaoXml\\.tipoOperacao/);
  assert.match(imported, /cnpjsCargaFracionada:\\s*sugestaoXml\\.cnpjsCargaFracionada/);
});`);
   updated=replaceNamedTest(updated,'remover CT-e não substitui nem apaga os contratantes informados',
   `test('remoção de CT-e reconcilia sugestões, preservando adicionais manuais', () => {
  assert.ok(removed);
  assert.match(removed, /reconciliarContratantesCte\\(ctes, current\\.ctes, current\\)/);
  assert.match(removed, /cnpjsCargaFracionada:\\s*sugestaoXml\\.cnpjsCargaFracionada/);
});`);
   updated=replaceNamedTest(updated,'instruções da tela informam que contratantes devem ser digitados manualmente',
   `test('a tela solicita conferência manual dos tomadores sugeridos pelo XML', () => {
  assert.match(client, /O XML sugere tomadores distintos/i);
});`);
   return updated;
 }
 if (relative.endsWith('ciot-b119-envio-real.test.mjs')) {
   return replaceNamedTest(original, 'cliente não importa contratantes nem tipo de operação dos CT-es',
   `test('CT-e sugere tomadores sem substituir edição manual e preserva B119', () => {
  const imported = client.split('const importFiles = async')[1]?.split('const removeCte =')[0];
  const removed = client.split('const removeCte =')[1]?.split('const goNext =')[0];
  assert.ok(imported && removed);
  for (const source of [imported, removed]) {
    assert.match(source, /reconciliarContratantesCte\\(ctes, current\\.ctes, current\\)/);
    assert.match(source, /tipoOperacao:\\s*sugestaoXml\\.tipoOperacao/);
    assert.match(source, /cnpjsCargaFracionada:\\s*sugestaoXml\\.cnpjsCargaFracionada/);
  }
  assert.match(imported, /contratanteCnpj:\\s*sugestaoXml\\.contratanteCnpj/);
});`);
 }
 return original;
}
const planned = new Map();
ensure(exists(clientFile), clientFile);
ensure(exists(serviceFile), serviceFile);
ensure(exists(b119File), 'B119 - instale/recupere a correcao B119 antes deste pacote');
const service=read(serviceFile);
ensure(/const contractorCnpj\s*=\s*digits\(ciot\.contratanteCnpj\)/.test(service) &&
  /ContratantesCargFrac:\s*contratantesFracionada/.test(service) &&
  /pendenciasContratantesFracionada/.test(service),
  'servico ANTT nao possui bloqueio B119 no payload final');
planned.set(clientFile,patchClient(read(clientFile)));
for (const relative of [helperFile,testFile]) {
  const source=path.join(payload,relative);
  ensure(fs.existsSync(source), 'pacote incompleto: '+relative);
  const next=fs.readFileSync(source,'utf8');
  if (exists(relative)) ensure(read(relative)===next, 'arquivo preexistente inesperado: '+relative);
  planned.set(relative,next);
}
for (const rel of oldTestFiles) if (exists(rel)) planned.set(rel,updateHistoricalTests(rel,read(rel)));
const changed=[...planned].filter(([rel,next])=>!exists(rel)||read(rel)!==next);
const backup=path.join(root,'_backups-radasa','backup-ciot-xml-autofill-'+new Date().toISOString().replace(/[:.]/g,'-'));
const touched=[];
try {
  for (const [rel,next] of changed) {
    const dst=path.join(root,rel);const existed=exists(rel);
    if(existed){const destBackup=path.join(backup,rel);fs.mkdirSync(path.dirname(destBackup),{recursive:true});fs.copyFileSync(dst,destBackup);}
    touched.push({rel,existed});
    fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,next,'utf8');
  }
  const tests=[testFile,...oldTestFiles.filter(exists)];
  const run=spawnSync(process.execPath,['--experimental-strip-types','--test','--test-reporter=tap',...tests],
    {cwd:root,encoding:'utf8',env:{...process.env,RADASA_TEST_ROOT:root},timeout:90000,windowsHide:true});
  if(run.stdout)process.stdout.write(run.stdout);if(run.stderr)process.stderr.write(run.stderr);
  if(run.error || run.status!==0)throw new Error('TESTES_CIOT_XML_B119_FALHARAM');
  console.log('RADASA_CIOT_XML_AUTOMATICO='+ (changed.length?'INSTALADO':'JA_INSTALADO'));
  console.log('RADASA_CIOT_TESTES=APROVADOS');
  if(changed.length)console.log('RADASA_BACKUP='+backup);
  console.log('RADASA_IMPRESSAO=NAO_MODIFICADA');
  console.log('RADASA_BANCO=NAO_ACESSADO');
  console.log('RADASA_ANTT=NAO_ACESSADA');
  console.log('RADASA_CLOUDFLARE=NAO_ALTERADA');
} catch(e) {
  for(const {rel,existed} of touched.reverse()){
    const dst=path.join(root,rel);
    if(existed)fs.copyFileSync(path.join(backup,rel),dst);else fs.rmSync(dst,{force:true});
  }
  console.error('RADASA_CIOT_XML_AUTOMATICO=REVERTIDO');
  throw e;
}
