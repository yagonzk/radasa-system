import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.env.RADASA_TEST_ROOT || process.cwd();
const helper = await import(pathToFileURL(join(root, 'shared/ciot-xml-sugestoes.ts')).href);
const { reconciliarContratantesCte } = helper;
const cte=(chave,tomadorCnpj,tomadorNome='Tomador')=>({chave,tomadorCnpj,tomadorNome});
const empty={contratanteCnpj:'',contratanteRazaoSocial:'',cnpjsCargaFracionada:'',tipoOperacao:'LOTACAO'};

test('um CT-e preenche tomador e não gera adicional duplicado',()=>{
  const got=reconciliarContratantesCte([cte('a','11.111.111/0001-11','Empresa A')],[],empty);
  assert.deepEqual({principal:got.contratanteCnpj,nome:got.contratanteRazaoSocial,adicionais:got.cnpjsCargaFracionada,tipo:got.tipoOperacao},
    {principal:'11111111000111',nome:'Empresa A',adicionais:'',tipo:'LOTACAO'});
});
test('dois tomadores distintos sugerem fracionada com apenas o adicional B',()=>{
  const got=reconciliarContratantesCte([cte('a','11111111000111','A'),cte('b','22222222000122','B')],[],empty);
  assert.equal(got.contratanteCnpj,'11111111000111');
  assert.equal(got.cnpjsCargaFracionada,'22222222000122');
  assert.equal(got.tipoOperacao,'FRACIONADA');
});
test('três CT-es com mesmo tomador não criam adicional',()=>{
  const got=reconciliarContratantesCte([cte('a','11111111000111'),cte('b','11111111000111'),cte('c','11111111000111')],[],empty);
  assert.equal(got.tipoOperacao,'LOTACAO'); assert.equal(got.cnpjsCargaFracionada,'');
});
test('importação adicional preserva principal e adicionais digitados manualmente',()=>{
  const previous=[cte('a','11111111000111'),cte('b','22222222000122')];
  const got=reconciliarContratantesCte([...previous,cte('c','33333333000133')],previous,{
    contratanteCnpj:'44444444000144',contratanteRazaoSocial:'Contratante definido pelo operador',
    cnpjsCargaFracionada:'55555555000155, 22222222000122',tipoOperacao:'FRACIONADA'});
  assert.equal(got.contratanteCnpj,'44444444000144');
  assert.equal(got.contratanteRazaoSocial,'Contratante definido pelo operador');
  assert.deepEqual(got.cnpjsCargaFracionada.split(', '),['55555555000155','11111111000111','22222222000122','33333333000133']);
});
test('ao remover CT-e retira sugestões anteriores e preserva documentos manuais externos',()=>{
  const before=[cte('a','11111111000111'),cte('b','22222222000122'),cte('c','33333333000133')];
  const got=reconciliarContratantesCte([before[0],before[2]],before,{
    contratanteCnpj:'11111111000111',contratanteRazaoSocial:'A',
    cnpjsCargaFracionada:'22222222000122, 33333333000133, 44444444000144',tipoOperacao:'FRACIONADA'});
  assert.equal(got.cnpjsCargaFracionada,'44444444000144, 33333333000133');
});
test('não usa remetente ou destinatário quando CT-e não possui tomador',()=>{
  const got=reconciliarContratantesCte([{remetenteCnpj:'11111111000111',destinatarioCnpj:'22222222000122'}],[],empty);
  assert.equal(got.contratanteCnpj,''); assert.equal(got.cnpjsCargaFracionada,'');
});
test('ignora tomadores inválidos e nunca repete principal como adicional',()=>{
  const got=reconciliarContratantesCte([cte('a','123'), cte('b','11111111000111'), cte('c','11111111000111'),cte('d','22222222000122')],[],{
    ...empty, contratanteCnpj:'22222222000122'});
  assert.equal(got.contratanteCnpj,'22222222000122');
  assert.equal(got.cnpjsCargaFracionada,'11111111000111');
});
test('importação repetida não duplica adicionais',()=>{
  const docs=[cte('a','11111111000111'),cte('b','22222222000122')];
  const first=reconciliarContratantesCte(docs,[],empty);
  const second=reconciliarContratantesCte(docs,docs,first);
  assert.equal(second.cnpjsCargaFracionada,'22222222000122');
});
test('não altera seleção explícita de TAC agregado',()=>{
  const got=reconciliarContratantesCte([cte('a','11111111000111'),cte('b','22222222000122')],[],{...empty,tipoOperacao:'TAC_AGREGADO'});
  assert.equal(got.tipoOperacao,'TAC_AGREGADO');
});
test('interface usa helper ao importar e remover, mantendo os demais dados do CT-e',()=>{
 const s=readFileSync(join(root,'client/src/pages/CiotGerar.tsx'),'utf8');
 const imported=s.split('const importFiles = async')[1]?.split('const removeCte =')[0]||'';
 const removed=s.split('const removeCte =')[1]?.split('const goNext =')[0]||'';
 assert.match(imported,/reconciliarContratantesCte\(ctes, current\.ctes, current\)/);
 assert.match(removed,/reconciliarContratantesCte\(ctes, current\.ctes, current\)/);
 for (const src of [imported,removed]) {assert.match(src,/cnpjsCargaFracionada:\s*sugestaoXml\.cnpjsCargaFracionada/);assert.match(src,/tipoOperacao:\s*sugestaoXml\.tipoOperacao/);}
 assert.match(imported,/origemCidade:\s*current\.origemCidade \|\| primeiroCte\.origemCidade/);
 assert.match(imported,/valorFrete:\s*decimalInput\(resumo\.valorFrete\)/);
});
test('servidor mantém B119 no payload ANTT e impede fracionada sem outro contratante',()=>{
 const s=readFileSync(join(root,'server/services/antt-ciot.service.ts'),'utf8');
 assert.match(s,/const contractorCnpj\s*=\s*digits\(ciot\.contratanteCnpj\);/);
 assert.match(s,/ContratantesCargFrac:\s*contratantesFracionada/);
 assert.match(s,/pendenciasContratantesFracionada/);
});
