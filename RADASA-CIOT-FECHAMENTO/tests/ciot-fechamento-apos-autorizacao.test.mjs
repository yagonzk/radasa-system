import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {corrigirFechamento, MARKER} from '../corrigir-fechamento.mjs';

const sourcePath = process.env.RADASA_SOURCE_CIOT || new URL('../../client/src/pages/CiotGerar.tsx', import.meta.url);
const original = readFileSync(sourcePath, 'utf8');
const after = corrigirFechamento(original);
function body(src) {
  const start = src.indexOf('  const emitOfficialCiot = async () => {');
  const end = src.indexOf('\n  return (', start);
  assert.ok(start >= 0 && end > start);
  return src.slice(start, end);
}
function authorizedBody(src) {
  const handler = body(src);
  const match = handler.match(/if\s*\(\s*result\.success\s*&&\s*result\.item\?\.status\s*===\s*"AUTORIZADO"\s*&&\s*result\.item\?\.numeroCiot\s*\)\s*\{/);
  assert.ok(match);
  return handler.slice(handler.indexOf(match[0]) + match[0].length);
}

test('a conferência fecha de forma síncrona ANTES de preencher e imprimir o comprovante', () => {
  const onSuccess = authorizedBody(after);
  const modal = onSuccess.indexOf('flushSync(() => {');
  const printer = onSuccess.indexOf('preencherJanelaComprovanteCiot(');
  assert.ok(modal >= 0 && printer > modal);
  const calls = onSuccess.slice(modal, printer);
  for (const setter of ['setChoiceOpen(false);','setWizardOpen(false);','setDebugOpen(false);','setPreparedPayload(null);']) {
    assert.ok(calls.includes(setter), setter);
  }
});
test('somente a condição de autorização confirmada dispara o fechamento', () => {
  const flow = body(after);
  const index = flow.indexOf(MARKER);
  assert.ok(index > flow.indexOf('result.item?.status === "AUTORIZADO"'));
  assert.ok(index < flow.indexOf('} else {', flow.indexOf(MARKER)));
  assert.match(after, /import \{ flushSync \} from "react-dom";/);
});
test('não reabre a conferência nem transforma refresh com erro em falha da ANTT', () => {
  assert.match(body(after), /try\s*\{\s*await refresh\(\);\s*\}\s*catch/);
  const b = body(after);
  assert.ok(b.includes('setPreparedPayload(null);'));
});
test('não muda a proteção B119, XML ou os elementos de impressão existentes', () => {
  const strip = (src) => src.replace('import { flushSync } from "react-dom";\n', '');
  const pre = original.slice(0, original.indexOf('  const emitOfficialCiot = async () => {'));
  const pos = after.slice(0, after.indexOf('  const emitOfficialCiot = async () => {'));
  assert.equal(strip(pos), strip(pre));
  assert.ok(after.includes('<Dialog open={debugOpen} onOpenChange={setDebugOpen}>'));
  assert.ok(after.includes('preencherJanelaComprovanteCiot('));
});
test('o patch pode ser instalado novamente sem multiplicar listeners ou fechamentos', () => {
  assert.equal(corrigirFechamento(after), after);
});
test('não altera fontes desconhecidos ou sem fluxo de autorização', () => {
  assert.throws(() => corrigirFechamento(original.replace(MARKER, '').replaceAll('result.item?.status === "AUTORIZADO"', 'result.item?.status === "RASCUNHO"')), /VERSAO_CIOT_INCOMPATIVEL/);
});
