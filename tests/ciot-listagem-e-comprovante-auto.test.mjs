import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync(new URL('../client/src/pages/CiotGerados.tsx', import.meta.url), 'utf8');
const emission = readFileSync(new URL('../client/src/pages/CiotGerar.tsx', import.meta.url), 'utf8');

test('a lista de CIOTs usa tabela nativa e não vira cartão responsivo gigante', () => {
  assert.match(page, /<table data-radasa-native-table/);
  assert.match(page, /min-w-\[1020px\] table-fixed text-xs/);
  assert.match(page, /<colgroup>/);
});
test('os sete campos de resumo continuam disponíveis', () => {
  for (const field of ['ID / CIOT', 'Contratado', 'Motorista / veículo', 'Rota', 'Frete', 'Status', 'Ações']) {
    assert.ok(page.includes(field), `Campo ausente: ${field}`);
  }
  assert.match(page, /Consultar ANTT/);
  assert.match(page, /Encerrar CIOT/);
  assert.match(page, /Cancelar CIOT/);
});
test('visão, salvar PDF e imprimir seguem disponíveis', () => {
  for (const action of ['title="Visualizar"','title="Salvar comprovante PDF"','title="Imprimir"']) assert.ok(page.includes(action));
  assert.match(page, /abrirComprovanteCiot\(item, \{ motorista, veiculo \}, true\)/);
});
test('somente sucesso autorizado e numerado fecha as janelas e prepara impressão', () => {
  const start = emission.indexOf('const emitOfficialCiot = async () => {');
  const end = emission.indexOf('\n  return (', start);
  assert.ok(start >= 0 && end > start);
  const flow = emission.slice(start, end);
  const success = flow.indexOf('if (result.success && result.item?.status === "AUTORIZADO" && result.item?.numeroCiot) {');
  const notAuthorized = flow.indexOf('} else {', success);
  assert.ok(success >= 0 && notAuthorized > success);
  const ok = flow.slice(success, notAuthorized);
  for (const closure of ['setChoiceOpen(false)', 'setWizardOpen(false)', 'setDebugOpen(false)']) assert.ok(ok.includes(closure), `Falta ${closure}`);
  assert.match(ok, /preencherJanelaComprovanteCiot\(janelaComprovante, result.item, \{ motorista, veiculo \}, true\)/);
  assert.match(flow, /janelaComprovante\?\.close\(\);/);
  assert.match(flow, /setPreparedPayload\(null\);/);
});
test('não altera a importação de XML nem os validadores B119', () => {
  assert.match(emission, /outrosContratantesFracionada|contratantesAdicionaisValidos/);
  assert.match(emission, /pendenciasContratantesFracionada/);
});
