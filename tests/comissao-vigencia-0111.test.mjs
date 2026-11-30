import test from 'node:test';
import assert from 'node:assert/strict';
import { valorComissaoPorDestino as servidor, resolverAtualizacaoComissaoViagem } from '../server/utils/comissao.ts';
import { valorComissaoPorDestino as interfaceUsuario, resolverComissaoAcerto, valorComissaoDeViagemRegistrada } from '../client/src/lib/comissao.ts';

for (const [lado, calcular] of Object.entries({ servidor, interfaceUsuario })) {
  test(`${lado}: Colniza conserva 350 em outubro e vira 400 em novembro`, () => {
    assert.equal(calcular({ cidade: 'Colníza / MT', uf: 'MT', dataViagem: '31/10/2026', valorLegado: 350 }), 350);
    assert.equal(calcular({ cidade: 'Colniza', uf: 'MT', dataViagem: '01/11/2026', valorLegado: 350 }), 400);
    assert.equal(calcular({ cidade: 'COLNIZA - MT', uf: 'MT', dataViagem: '2026-11-04', valorLegado: 350 }), 400);
    assert.equal(calcular({ cidade: 'Colniza', uf: 'MT', valorLegado: 350 }), 400);
  });
  test(`${lado}: todas as cidades PA preservam 300 até outubro e viram 350 em novembro`, () => {
    for (const cidade of ['Altamira', 'Itaituba', 'Novo Progresso', 'Belém', 'Santarém']) {
      assert.equal(calcular({ cidade, uf: 'PA', dataViagem: '2026-10-31', valorLegado: 300 }), 300);
      assert.equal(calcular({ cidade, uf: 'PA', dataViagem: '2026-11-01', valorLegado: 300 }), 350);
      assert.equal(calcular({ cidade, uf: 'PA', valorLegado: 300 }), 350);
    }
  });
  test(`${lado}: cadastro legado PA sem UF mantém interpretação histórica`, () => {
    assert.equal(calcular({ cidade: 'Itaituba', valorLegado: 300, localCreatedAt: '2026-08-03', dataViagem: '2026-10-31' }), 300);
    assert.equal(calcular({ cidade: 'Itaituba', valorLegado: 300, localCreatedAt: '2026-08-03', dataViagem: '2026-11-01' }), 350);
  });
  test(`${lado}: outras cidades não têm reajuste em novembro`, () => {
    assert.equal(calcular({ cidade: 'Sinop', uf: 'MT', dataViagem: '2026-09-30' }), 275);
    assert.equal(calcular({ cidade: 'Sinop', uf: 'MT', dataViagem: '2026-10-01' }), 300);
    assert.equal(calcular({ cidade: 'Sinop', uf: 'MT', dataViagem: '2026-11-01' }), 300);
  });
}

test('viagem antiga já registrada não é alterada silenciosamente', () => {
  assert.equal(resolverAtualizacaoComissaoViagem({ comissaoTabela: 400, comissaoRegistrada: 350, comissaoRecebida: 350, dataViagem: '2026-11-03', mesmoDestino: true, mesmaData: true }), 350);
  assert.equal(resolverAtualizacaoComissaoViagem({ comissaoTabela: 400, comissaoRegistrada: 350, comissaoRecebida: 400, dataViagem: '2026-11-03', mesmoDestino: true, mesmaData: true }), 400);
});

test('fechamento reutiliza o valor persistido da viagem, antes ou depois da vigência', () => {
  const valor = valorComissaoDeViagemRegistrada({ cidade: 'Colniza', uf: 'MT', dataViagem: '2026-11-03', motoristaId: 'm1', viagensCadastradas: [{ cidadeEntrega: 'Colniza', dataManifesto: '2026-11-03', motoristaId: 'm1', valorComissao: 350 }] });
  assert.equal(valor, 350);
  const resolucao = resolverComissaoAcerto({ comissaoTabela: 400, dataViagem: '2026-11-03', valorRegistrado: 350, mesmoAcerto: true });
  assert.equal(resolucao.valor, 350);
  assert.equal(resolucao.podeAtualizar, true);
});
