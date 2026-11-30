import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root=process.env.RADASA_TEST_ROOT || process.cwd();
const helper=await import(pathToFileURL(join(root,'shared/ciot-destinatario-predominante.ts')).href);
const code=readFileSync(join(root,'client/src/pages/CiotGerar.tsx'),'utf8');
const a={chave:'a',origemCidade:'Ipiranga do Norte',origemUf:'MT',destinoCidade:'Colniza',destinoUf:'MT',remetenteCnpj:'14926356000599',remetenteNome:'Agua Lebrinha Ltda',tomadorCnpj:'14926356000599',tomadorNome:'Agua Lebrinha Ltda',destinatarioCnpj:'10875456000159',destinatarioNome:'MANGO GAS LTDA'};
const b={...a,chave:'b',destinoCidade:'Sorriso',destinatarioCnpj:'12345678000199',destinatarioNome:'DESTINATARIO MENOR DISTANCIA'};
const base={contratanteCnpj:'14926356000599',contratanteRazaoSocial:'Agua Lebrinha Ltda',cnpjsCargaFracionada:'',tipoOperacao:'LOTACAO'};
test('corrige Agua Lebrinha (remetente/tomador) para Mango Gas (destinatario mais distante) em rascunho antigo',()=>{
 const got=helper.reconciliarDestinatarios([a,b],[a,b],base,a,false);
 assert.equal(got.contratanteCnpj,'10875456000159');
 assert.equal(got.contratanteRazaoSocial,'MANGO GAS LTDA');
 assert.equal(got.cnpjsCargaFracionada,'12345678000199');
});
test('corrige remetente automatico quando dois CT-es sao importados ao mesmo tempo',()=>{
 const got=helper.reconciliarDestinatarios([b,a],[],base,a,false);
 assert.equal(got.contratanteCnpj,'10875456000159');
 assert.equal(got.contratanteRazaoSocial,'MANGO GAS LTDA');
});
test('mantem CPF/CNPJ realmente digitado pelo operador nesta sessao',()=>{
 const got=helper.reconciliarDestinatarios([b,a],[b],{...base,contratanteCnpj:'88888888000188',contratanteRazaoSocial:'CONTRATANTE MANUAL'},a,true);
 assert.equal(got.contratanteCnpj,'88888888000188');
 assert.equal(got.contratanteRazaoSocial,'CONTRATANTE MANUAL');
});
test('documento manual estranho aos CT-es salvo anteriormente fica protegido',()=>{
 const got=helper.reconciliarDestinatarios([a,b],[a,b],{...base,contratanteCnpj:'77777777000177',contratanteRazaoSocial:'CONTRATANTE MANUAL'},a,false);
 assert.equal(got.contratanteCnpj,'77777777000177');
 assert.equal(got.contratanteRazaoSocial,'CONTRATANTE MANUAL');
});
test('ao reabrir rascunho recalcula distancias e reaplica o destinatario',()=>{
 const edit=code.split('const openEdit =')[1]?.split('const contratadoPrincipalDosCtes =')[0]||'';
 assert.match(edit,/consultarDistanciasDosCtes/);
 assert.match(edit,/escolherCteMaisDistante/);
 assert.match(edit,/reconciliarDestinatarios/);
 assert.match(edit,/completeAnttFieldsAutomatically/);
});
test('antes de preparar e emitir nao consulta cegamente o primeiro CT-e',()=>{
 const persist=code.split('const persist = async')[1]?.split('const simulateEmission = async')[0]||'';
 assert.match(persist,/escolherCteMaisDistante/);
 assert.match(persist,/completeAnttFieldsAutomatically\(predominante,/);
 assert.doesNotMatch(persist,/completeAnttFieldsAutomatically\(\s*form\.ctes\[0\]/);
});
