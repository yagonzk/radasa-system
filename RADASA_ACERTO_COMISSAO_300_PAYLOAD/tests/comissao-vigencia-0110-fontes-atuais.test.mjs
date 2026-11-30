import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { valorComissaoPorDestino as server } from '../server/utils/comissao.ts';
import { valorComissaoPorDestino as client, valorComissaoDeViagemRegistrada } from '../client/src/lib/comissao.ts';

const both = { server, client };
for (const [side, calculate] of Object.entries(both)) {
  test(`${side}: outros em 30/09/2026 continuam R$ 275`, () => {
    assert.equal(calculate({ cidade: 'Sinop', uf:'MT', dataViagem:'2026-09-30' }), 275);
  });
  test(`${side}: outros em 01/10/2026 passam para R$ 300`, () => {
    assert.equal(calculate({ cidade: 'Sinop', uf:'MT', dataViagem:'2026-10-01' }), 300);
  });
  test(`${side}: outros em outubro ficam em R$ 300 mesmo antes de 26/10`, () => {
    assert.equal(calculate({ cidade: 'Vilhena', uf:'RO', dataViagem: '2026-10-05' }), 300);
  });
  test(`${side}: Colniza permanece 350 em qualquer vigência`, () => {
    assert.equal(calculate({ cidade:'Colníza / MT', uf:'MT', dataViagem:'2026-09-20' }), 350);
    assert.equal(calculate({ cidade:'COLNIZA', uf:'MT', dataViagem:'2026-10-10' }), 350);
  });
  test(`${side}: Pará permanece 300 inclusive em setembro`, () => {
    assert.equal(calculate({ cidade:'Santarém', uf:'PA', dataViagem:'2026-09-01' }), 300);
  });
  test(`${side}: local legado sem UF e R$ 300 antes da vigência mantém classificação PA`, () => {
    assert.equal(calculate({ cidade:'Itaituba', valorLegado:300,localCreatedAt:'2026-09-01',dataViagem:'2026-09-01' }),300);
  });
  test(`${side}: local novo Outros com valor 300 não vira Pará no passado`, () => {
    assert.equal(calculate({ cidade:'Brasnorte', valorLegado:300,localCreatedAt:'2026-10-10',dataViagem:'2026-09-01' }),275);
  });
  test(`${side}: data brasileira e Date sem desvio de fuso`, () => {
    assert.equal(calculate({cidade:'Juína',uf:'MT',dataViagem:'30/09/2026'}),275);
    assert.equal(calculate({cidade:'Juína',uf:'MT',dataViagem:new Date('2026-10-01T00:00:00.000Z')}),300);
  });
  test(`${side}: catálogo de novos locais usa tarifa vigente 300`, () => {
    assert.equal(calculate({cidade:'Juína',uf:'MT'}),300);
  });
}
const load = path => readFileSync(join(process.cwd(),path),'utf8');
test('edição da viagem preserva valorComissao salvo quando data/destino não mudam',()=>{
  const src=load('server/services/viagens.service.ts');
  assert.match(src,/resolverAtualizacaoComissaoViagem\(/);
  assert.match(src,/comissaoRegistrada:\s*number\(atual\?\.valorComissao\)/);
  assert.match(src,/dataViagem:\s*viagem\.dataManifesto/);
});
test('finanças e DRE priorizam o valor histórico gravado',()=>{
  const fin=load('server/services/financeiro.service.ts');
  const dre=load('server/services/dre-operacional.service.ts');
  assert.match(fin,/if\(persistida!==0\)return persistida/);
  assert.match(dre,/persistida!==0\?persistida/);
  assert.match(fin,/dataViagem:viagem\.dataManifesto/);
});
test('holerite salvo preserva total e salário se as viagens não mudarem',()=>{
  const src=load('server/services/fechamentos.service.ts');
  assert.match(src,/semMudancaNasViagens/);
  assert.match(src,/number\(anterior\.valorComissoes\)/);
  assert.match(src,/number\(anterior\.valorTotal\)/);
  assert.match(src,/dataViagem:\s*viagem\.dataViagem\s*\|\|\s*dataReferencia/);
});
test('impressão não recalcula valores históricos que não foram gravados individualmente',()=>{
  const src=load('client/src/lib/exportUtils.ts');
  assert.match(src,/somenteTotalHistorico/);
  assert.match(src,/Valor consolidado histórico/);
});
test('regra nova do cadastro expõe valor legado separado do preço vigente',()=>{
  const srv=load('server/services/locais.service.ts');
  const ui=load('client/src/lib/store.ts');
  assert.match(srv,/valorComissaoLegado:\s*number\(item\.valorComissao\)/);
  assert.match(ui,/valorComissaoLegado\?:\s*number/);
});

test('holerite novo referente a viagem de outubro já registrada conserva comissão 275', () => {
  const value = valorComissaoDeViagemRegistrada({
    cidade:'Sinop', uf:'MT', dataViagem:'2026-10-05', motoristaId:'m1',
    viagensCadastradas:[{cidadeEntrega:'Sinop - MT', dataManifesto:'2026-10-05',motoristaId:'m1',valorComissao:275}],
  });
  assert.equal(value,275);
});
test('holerite novo para outubro sem viagem anteriormente salva usa 300', () => {
  const value = valorComissaoDeViagemRegistrada({
    cidade:'Sinop', uf:'MT', dataViagem:'2026-10-05', motoristaId:'m1', viagensCadastradas:[],
  });
  assert.equal(value,300);
});
test('backend do holerite consulta a comissão persistida da viagem por motorista/data',()=>{
  const src=load('server/services/fechamentos.service.ts');
  assert.match(src,/motoristaId, dataManifesto: \{ in: datas\.map\(parseDateOnly\) \}/);
  assert.match(src,/acerto && persistida !== 0 \? persistida/);
});

// Regressão TS2551: as funções auxiliares de custos precisam aceitar valorComissaoLegado.
test('Viagens: tipos de custos incluem valorComissaoLegado do local', () => {
  const src = load('client/src/pages/Viagens.tsx');
  for (const fn of ['viagemTotalCusto', 'viagemCustoPorKm', 'viagemLucroBruto']) {
    const start = src.indexOf(`function ${fn}(`);
    assert.notEqual(start, -1, `função ${fn} ausente`);
    const signature = src.slice(start, src.indexOf(') {', start) + 3);
    assert.match(signature, /valorComissaoLegado\?:\s*number\s*\|\s*null/, `${fn} precisa aceitar valorComissaoLegado`);
  }
});
