import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import fs from 'node:fs';
const root = process.env.RADASA_TEST_ROOT || process.cwd();
const h = await import(pathToFileURL(join(root,'shared/ciot-destinatario-predominante.ts')).href);
const a = {chave:'111', origemCidade:'Ipiranga do Norte', origemUf:'MT', destinoCidade:'Colniza',destinoUf:'MT', destinatarioCnpj:'10875456000159', destinatarioNome:'MANGO GAS LTDA',tomadorCnpj:'14926356000599',tomadorNome:'Agua Lebrinha Ltda'};
const b = {chave:'222', origemCidade:'Ipiranga do Norte', origemUf:'MT', destinoCidade:'Sorriso',destinoUf:'MT', destinatarioCnpj:'12345678000199', destinatarioNome:'CLIENTE B',tomadorCnpj:'14926356000599',tomadorNome:'Agua Lebrinha Ltda'};
const empty = {contratanteCnpj:'',contratanteRazaoSocial:'',cnpjsCargaFracionada:'',tipoOperacao:'LOTACAO'};
test('seleciona o CT-e de maior distancia rodoviaria, nao por valor ou ordem',()=>{
 const got=h.escolherCteMaisDistante([b,a],{[h.rotaCte(a)]:820,[h.rotaCte(b)]:210});
 assert.equal(got.cte.chave,'111'); assert.equal(got.distanciaKm,820);
});
test('distancia indisponivel impede escolher predominante incorreto',()=>{
 const got=h.escolherCteMaisDistante([b,a],{[h.rotaCte(b)]:210});
 assert.equal(got.cte,null); assert.equal(got.destinosNaoCalculados.length,1);
});
test('um destino seleciona unico CT-e sem exigir rede',()=>{
 assert.equal(h.escolherCteMaisDistante([a],{}).cte.chave,'111');
});
test('usa destinatario do predominante, nunca remetente/tomador como principal',()=>{
 const got=h.reconciliarDestinatarios([a,b],[],empty,a);
 assert.equal(got.contratanteCnpj,'10875456000159');
 assert.equal(got.contratanteRazaoSocial,'MANGO GAS LTDA');
 assert.equal(got.cnpjsCargaFracionada,'12345678000199');
 assert.equal(got.tipoOperacao,'FRACIONADA');
});
test('troca antigo tomador automatico pelo destinatario mais distante',()=>{
 const got=h.reconciliarDestinatarios([b,a],[b],{...empty,contratanteCnpj:'14926356000599',contratanteRazaoSocial:'Agua Lebrinha Ltda'},a);
 assert.equal(got.contratanteCnpj,'10875456000159'); assert.equal(got.contratanteRazaoSocial,'MANGO GAS LTDA');
});
test('respeita contratante alterado manualmente e nunca duplica principal',()=>{
 const got=h.reconciliarDestinatarios([a,b],[a],{...empty,contratanteCnpj:'55555555000155',contratanteRazaoSocial:'Manual',cnpjsCargaFracionada:'55555555000155, 12345678000199'},b,true);
 assert.equal(got.contratanteCnpj,'55555555000155');
 assert.deepEqual(got.cnpjsCargaFracionada.split(', ').sort(),['10875456000159','12345678000199'].sort());
});
test('na retirada de CT-e remove adicionais sugeridos, preserva documentos manuais',()=>{
 const got=h.reconciliarDestinatarios([a],[a,b],{...empty,contratanteCnpj:b.destinatarioCnpj,contratanteRazaoSocial:b.destinatarioNome,cnpjsCargaFracionada:'10875456000159, 66666666000166'},a);
 assert.equal(got.contratanteCnpj,a.destinatarioCnpj);
 assert.equal(got.cnpjsCargaFracionada,'66666666000166');
});
test('não altera operação TAC agregado nem cria duplicatas',()=>{
 const got=h.reconciliarDestinatarios([a,b],[],{...empty,tipoOperacao:'TAC_AGREGADO'},a);
 assert.equal(got.tipoOperacao,'TAC_AGREGADO'); assert.equal(got.cnpjsCargaFracionada,'12345678000199');
});
test('integração da tela usa o CT-e predominante no contratante, rota e complementação ANTT',()=>{
 const s=fs.readFileSync(join(root,'client/src/pages/CiotGerar.tsx'),'utf8');
 const imp=s.split('const importFiles = async')[1]?.split('const removeCte =')[0]||'';
 assert.match(imp,/resolverCtePredominante/); assert.match(imp,/reconciliarDestinatarios/);
 assert.match(imp,/contratanteCnpj:\s*sugestaoDest\.contratanteCnpj/);
 assert.match(imp,/destinoCidade:\s*predominante\?\.destinoCidade/);
 assert.match(imp,/completeAnttFieldsAutomatically\(predominante,/);
 assert.doesNotMatch(imp,/completeAnttFieldsAutomatically\(primeiroCte,/);
 const remove=s.split('const removeCte =')[1]?.split('const goNext =')[0]||'';
 assert.match(remove,/resolverCtePredominante/);
 assert.match(remove,/reconciliarDestinatarios/);
});
