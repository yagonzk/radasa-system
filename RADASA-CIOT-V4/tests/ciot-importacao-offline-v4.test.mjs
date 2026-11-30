import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { escolherCteMaisDistante, resolverCtePredominante, rotaCte } from '../shared/ciot-destinatario-predominante.ts';
const source = readFileSync(join(process.env.RADASA_TEST_ROOT ?? process.cwd(), 'client/src/pages/CiotGerar.tsx'), 'utf8');
const a = { chave: 'cte-a', origemCidade: 'Ipiranga do Norte', origemUf: 'MT', destinoCidade: 'Nova Guarita', destinoUf: 'MT', destinatarioNome:'A', destinatarioCnpj:'11111111000111' };
const b = { chave: 'cte-b', origemCidade: 'Ipiranga do Norte', origemUf: 'MT', destinoCidade: 'Colniza', destinoUf: 'MT', destinatarioNome:'B', destinatarioCnpj:'22222222000122' };

test('duas rotas sem servico rodoviario: resultado pendente, nao escolhe primeiro XML', () => {
  const result = resolverCtePredominante([a,b], {});
  assert.equal(result.cte, null);
  assert.equal(result.origem, 'pendente');
  assert.equal(result.destinosNaoCalculados.length, 2);
});
test('rota mais distante confirmada: escolhe Colniza automaticamente', () => {
  const result = resolverCtePredominante([a,b], {[rotaCte(a)]: 230, [rotaCte(b)]: 990});
  assert.equal(result.cte?.chave, b.chave);
  assert.equal(result.origem, 'rodovia');
});
test('selecao manual explicita: permite preparar sem inventar distancia', () => {
  const result = resolverCtePredominante([a,b], {[rotaCte(a)]: 250}, b.chave);
  assert.equal(result.cte?.chave, b.chave);
  assert.equal(result.origem, 'manual');
  assert.equal(result.destinosNaoCalculados.length, 1);
});
test('selecao manual obsoleta nao aceita chave nao vinculada', () => {
  const result = resolverCtePredominante([a,b], {}, 'cte-removido');
  assert.equal(result.cte, null);
  assert.equal(result.origem, 'pendente');
});
test('com uma rota, importa o XML mesmo sem consultar distancia', () => {
  const result = resolverCtePredominante([b], {});
  assert.equal(result.cte?.chave, b.chave);
  assert.equal(result.origem, 'rodovia');
});
test('importacao salva CT-es mesmo quando servico de rotas falha', () => {
  const imported = source.split('const importFiles = async')[1]?.split('const removeCte = async')[0] ?? '';
  assert.match(imported, /const predominante = escolha\.cte;/);
  assert.doesNotMatch(imported, /XML nao importado; confira a conexao/);
  assert.match(imported, /setForm\(\(current\) => \{/);
  assert.match(imported, /A distância rodoviária está indisponível/);
  assert.match(imported, /if \(predominante\) \{/);
});
test('na falta de rota, selecao fica explicita na tela e preparo exige confirmacao', () => {
  assert.match(source, /Destino predominante — confirmação necessária/);
  assert.match(source, /setCtePredominanteManualChave/);
  assert.match(source, /Selecione manualmente o CT-e predominante/);
});
test('remover CT-e funciona sem consulta rodoviaria disponivel', () => {
  const removed = source.split('const removeCte = async')[1]?.split('const goNext =')[0] ?? '';
  assert.doesNotMatch(removed, /Tente remover novamente quando o servico de rotas estiver disponivel/);
  assert.match(removed, /const restantes = form\.ctes\.filter/);
  assert.match(removed, /setForm\(current =>/);
});
test('a protecao B119 e o comprovante personalizado continuam no codigo', () => {
  assert.match(source, /pendenciasContratantesFracionada/);
  assert.match(source, /preencherJanelaComprovanteCiot/);
  assert.match(source, /RADASA_CIOT_LISTA_COMPACTA_E_IMPRESSAO_AUTOMATICA_V1/);
});
