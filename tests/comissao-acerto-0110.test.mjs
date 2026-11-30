import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '..');
const { valorComissaoPorDestino, resolverComissaoAcerto } = await import(pathToFileURL(path.join(root,'client/src/lib/comissao.ts')).href);
const tabela = (dataViagem, cidade='Alta Floresta', uf='MT') => valorComissaoPorDestino({cidade,uf,valorLegado:275, dataViagem, localCreatedAt:'2026-06-10'});
const resolve = ({dataViagem,valorRegistrado,mesmoAcerto,atualizacaoSolicitada=false}) => resolverComissaoAcerto({comissaoTabela:tabela(dataViagem), dataViagem, valorRegistrado, mesmoAcerto, atualizacaoSolicitada});
test('novos acertos: Outros de 01/10 em diante recebem R$300, independentemente do legado 275',()=>{
  for (const day of ['2026-10-01','2026-10-12','2026-10-26']) {
    assert.equal(resolve({dataViagem:day,valorRegistrado:null,mesmoAcerto:false}).valor,300);
  }
});
test('novos acertos de setembro continuam em R$275',()=>{
  assert.equal(resolve({dataViagem:'2026-09-30',valorRegistrado:null,mesmoAcerto:false}).valor,275);
});
test('edição de um acerto antigo mantém comissão gravada R$275 por padrão',()=>{
  assert.deepEqual(resolve({dataViagem:'2026-10-15',valorRegistrado:275,mesmoAcerto:true}),{valor:275,preservandoRegistro:true,podeAtualizar:true});
});
test('ao optar pela atualização, somente o valor do acerto aberto vira 300',()=>{
  assert.deepEqual(resolve({dataViagem:'2026-10-15',valorRegistrado:275,mesmoAcerto:true,atualizacaoSolicitada:true}),{valor:300,preservandoRegistro:false,podeAtualizar:true});
});
test('viagem antes da vigência não recebe ação de atualizar para 300',()=>{
  assert.deepEqual(resolve({dataViagem:'2026-09-22',valorRegistrado:275,mesmoAcerto:true}),{valor:275,preservandoRegistro:true,podeAtualizar:false});
});
test('edição idêntica não oferece atualização nem reescreve comissão',()=>{
  assert.deepEqual(resolve({dataViagem:'2026-10-15',valorRegistrado:300,mesmoAcerto:true}),{valor:300,preservandoRegistro:true,podeAtualizar:false});
});
test('se data ou cidade mudar, usa a regra para a nova viagem',()=>{
  assert.deepEqual(resolve({dataViagem:'2026-10-15',valorRegistrado:275,mesmoAcerto:false}),{valor:300,preservandoRegistro:false,podeAtualizar:false});
});
test('a UI possui ação explícita e mantém o valor novo no campo salvo',()=>{
 const ui=fs.readFileSync(path.join(root,'client/src/pages/Viagens.tsx'),'utf8');
 assert.match(ui,/resolverComissaoAcerto\(/);
 assert.match(ui,/setAtualizarComissaoDesteAcerto\(true\)/);
 assert.match(ui,/valorComissao: valorComissaoAutomatica/);
});
const { resolverAtualizacaoComissaoViagem } = await import(pathToFileURL(path.join(root,'server/utils/comissao.ts')).href);
test('backend mantém valor antigo para uma edição sem atualização solicitada',()=>{
 assert.equal(resolverAtualizacaoComissaoViagem({comissaoTabela:300, comissaoRegistrada:275, comissaoRecebida:275, dataViagem:'2026-10-15', mesmoDestino:true, mesmaData:true}),275);
});
test('backend aceita 300 quando esse valor da tabela é enviado para a mesma viagem de outubro',()=>{
 assert.equal(resolverAtualizacaoComissaoViagem({comissaoTabela:300, comissaoRegistrada:275, comissaoRecebida:300, dataViagem:new Date('2026-10-15T00:00:00.000Z'), mesmoDestino:true, mesmaData:true}),300);
});
test('backend mantém históricos de setembro mesmo que envio peça 300',()=>{
 assert.equal(resolverAtualizacaoComissaoViagem({comissaoTabela:275, comissaoRegistrada:275, comissaoRecebida:300, dataViagem:'2026-09-30', mesmoDestino:true, mesmaData:true}),275);
});
test('backend não aceita valores arbitrários nem alterações silenciosas na mesma viagem',()=>{
 assert.equal(resolverAtualizacaoComissaoViagem({comissaoTabela:300, comissaoRegistrada:275, comissaoRecebida:450, dataViagem:'2026-10-05', mesmoDestino:true, mesmaData:true}),275);
});
test('backend calcula nova comissão quando data ou destino mudam',()=>{
 assert.equal(resolverAtualizacaoComissaoViagem({comissaoTabela:300, comissaoRegistrada:275, comissaoRecebida:275, dataViagem:'2026-10-05', mesmoDestino:false, mesmaData:true}),300);
});
test('serviço usa a resolução do backend antes de persistir',()=>{
  const service=fs.readFileSync(path.join(root,'server/services/viagens.service.ts'),'utf8');
  assert.match(service,/resolverAtualizacaoComissaoViagem\(/);
  assert.match(service,/comissaoRecebida:\s*input\.valorComissao/);
});
