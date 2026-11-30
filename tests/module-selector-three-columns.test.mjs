import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const selector = readFileSync(new URL('../client/src/pages/ModuleSelector.tsx', import.meta.url), 'utf8');

test('seletor apresenta Transportes, Agro e Piscinas em três colunas nas telas grandes para qualquer usuário', () => {
  assert.match(selector, /className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"/);
  assert.doesNotMatch(selector, /user\?\.role === "ADMIN" && "lg:grid-cols-3"/);

  const transport = selector.indexOf('<ModuleCard module="TRANSPORTES"');
  const agro = selector.indexOf('<ModuleCard module="AGRO"');
  const piscinas = selector.indexOf('<ModuleCard module="PISCINAS"');
  assert.ok(transport !== -1 && transport < agro && agro < piscinas,
    'os três módulos devem ocupar as três primeiras posições do grid');
});

test('cartões mantêm altura completa e conteúdo flexível para não sobrepor em três colunas', () => {
  assert.match(selector, /<Card className=\{cn\("h-full min-w-0 overflow-hidden/);
  assert.match(selector, /<div className="flex h-full min-h-\[260px\] flex-col p-6">/);
});
