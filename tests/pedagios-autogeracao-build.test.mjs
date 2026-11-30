import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const guardFile = new URL('../scripts/garantir-catalogo-pedagios.mjs', import.meta.url);

test('check gera o catalogo real de pedagios antes da validacao TypeScript', () => {
  assert.match(pkg.scripts.precheck, /garantir-catalogo-pedagios\.mjs/);
});

test('build Cloudflare gera o catalogo antes de tentar resolver o import', () => {
  assert.match(pkg.scripts['prebuild:cloudflare'], /garantir-catalogo-pedagios\.mjs/);
  assert.match(pkg.scripts['deploy:cloudflare'], /build:cloudflare/);
});

test('guard nunca gera uma lista vazia artificial e falha se a fonte nao responder', () => {
  const source = readFileSync(guardFile, 'utf8');
  assert.match(source, /atualizar-pedagios-nacionais\.mjs/);
  assert.match(source, /GENERATED_TOLL_PLAZAS/);
  assert.match(source, /GENERATED_TOLL_META/);
  assert.match(source, /throw new Error/);
  assert.doesNotMatch(source, /GENERATED_TOLL_PLAZAS\s*=\s*\[\s*\]/);
});
