import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinarComissao } from '../scripts/reconciliar-comissoes-outubro-core.mjs';

const v = (overrides={}) => ({id:'rad-92', cidadeEntrega:'Paranaíta', motoristaId:'M1', dataManifesto:'2026-10-19', valorComissao:275, ...overrides});
const l = (overrides={}) => ({cidade:'Paranaíta',uf:'MT',valorComissao:275,createdAt:'2026-08-01',...overrides});

test('19/10 Paranaíta com 275 e sem fechamento é elegível', ()=>{
  assert.deepEqual(destinarComissao(v(), [l()]).atualizar, true);
});
test('30/09 permanece 275', ()=>{
  assert.equal(destinarComissao(v({dataManifesto:'30/09/2026'}),[l()]).motivo,'ANTES_DA_VIGENCIA');
});
test('Holorite com período correspondente protege comissão', ()=>{
  assert.equal(destinarComissao(v(),[l()],[{motoristaId:'M1',dataInicio:'2026-10-01',dataFim:'2026-10-31'}]).motivo,'HOLERITE_EXISTENTE');
});
test('Holerite de outro motorista ou período não impede acerto', ()=>{
  assert.equal(destinarComissao(v(),[l()],[{motoristaId:'M2',dataInicio:'2026-10-01',dataFim:'2026-10-31'}]).atualizar,true);
});
test('Colniza nunca vira 300', ()=>{
  assert.equal(destinarComissao(v({cidadeEntrega:'Colniza'}),[l({cidade:'Colniza'})]).motivo,'COLNIZA');
});
test('Destino Pará e legado sem UF com 300 anterior à vigência não atualizam', ()=>{
  assert.equal(destinarComissao(v(),[l({uf:'PA',valorComissao:300})]).motivo,'PARA');
  assert.equal(destinarComissao(v(),[l({uf:null,valorComissao:300})]).motivo,'POSSIVEL_PARA_LEGADO');
});
test('UF desconhecida mas local antigo de Outros no valor 275 é elegível', ()=>{
  assert.equal(destinarComissao(v(),[l({uf:null,valorComissao:275})]).atualizar,true);
});
test('Já atualizado ou valor customizado nunca altera', ()=>{
  for (const val of [300,350,379,250]) {
    assert.equal(destinarComissao(v({valorComissao:val}),[l()]).motivo,'VALOR_NAO_EH_275');
  }
});
test('Mesmo nome de município em dois estados sem UF não é escolhido arbitrariamente', ()=>{
  assert.equal(destinarComissao(v(),[l({uf:'MT'}),l({uf:'PA'})]).motivo,'DESTINO_AMBIGUO');
});
test('Data brasileira e sufixo UF são aceitos', ()=>{
  assert.equal(destinarComissao(v({cidadeEntrega:'Paranaíta/MT', dataManifesto:'19/10/2026'}),[l()]).atualizar,true);
});
test('Cadastro sem correspondência não é atualizado', ()=>{
  assert.equal(destinarComissao(v(),[l({cidade:'Sapezal'})]).motivo,'DESTINO_SEM_CADASTRO');
});
test('Holerite da mesma data em Date UTC bloqueia', ()=>{
  assert.equal(destinarComissao(v({dataManifesto: new Date('2026-10-19T00:00:00Z')}),[l()],[{motoristaId:'M1',dataInicio:new Date('2026-10-19T00:00:00Z'),dataFim:new Date('2026-10-30T00:00:00Z')}]).motivo,'HOLERITE_EXISTENTE');
});
