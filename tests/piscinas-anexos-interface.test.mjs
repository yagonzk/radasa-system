import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fonte = ['../client/src/pages/PiscinasHome.tsx', '../client/src/components/piscinas/PiscinasDialogs.tsx', '../client/src/components/piscinas/PiscinasHistorico.tsx']
  .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n');

test('não apresenta mais Documento / referência na movimentação', () => {
  assert.equal(fonte.includes('Documento / referência'), false);
  assert.equal(fonte.includes('m.documento'), false);
  assert.equal(fonte.includes("formData.append('documento'"), false);
});

test('permite arrastar e escolher anexo de entrada e venda', () => {
  assert.match(fonte, /onDragOver=\{/);
  assert.match(fonte, /onDrop=\{/);
  assert.match(fonte, /anexoInputRef\.current\?\.click\(\)/);
  assert.match(fonte, /accept=\{acceptAnexo\(movimentoTipo\)\}/);
});

test('histórico permite visualizar e baixar PDFs e fotos com autenticação', () => {
  assert.match(fonte, /visualizarAnexo\(x\)/);
  assert.match(fonte, /baixarAnexo\(x\.id/);
  assert.match(fonte, /responseType: 'blob'/);
  assert.match(fonte, /<iframe title=\{preview\.nome\}/);
  assert.match(fonte, /<img src=\{preview\.url\}/);
});
