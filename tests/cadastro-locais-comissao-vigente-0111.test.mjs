import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valorComissaoPorDestino } from '../client/src/lib/comissao.ts';

const source = readFileSync(new URL('../client/src/components/cadastros/LocaisTab.tsx', import.meta.url), 'utf8');

test('tabela de localidades mostra comissão vigente calculada, não campo legado', () => {
  assert.match(source, /valorComissaoAtual\(item\)\.toFixed\(2\)/);
  assert.doesNotMatch(source, /item\.valorComissao\.toFixed\(2\)/);
});

test('busca por valor acompanha a comissão vigente', () => {
  assert.match(source, /item\.uf, valorComissaoAtual\(item\)/);
});

test('vigência nas localidades preserva históricos anteriores', () => {
  for (const [cidade, uf, antes, depois] of [['Colniza', 'MT', 350, 400], ['Altamira', 'PA', 300, 350], ['Novo Progresso', 'PA', 300, 350]]) {
    assert.equal(valorComissaoPorDestino({ cidade, uf, dataViagem: '31/10/2026' }), antes);
    assert.equal(valorComissaoPorDestino({ cidade, uf, dataViagem: '01/11/2026' }), depois);
  }
});
