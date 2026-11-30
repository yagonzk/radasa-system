import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const { deveAplicarComissaoOutrosAoAbrir } = await import(pathToFileURL(path.join(root,'client/src/lib/comissao.ts')).href);
const sample = { cidade: 'Sapezal', uf: 'MT', valorLegado: 275, localCreatedAt:'2026-06-01', dataViagem:'2026-10-23', valorRegistrado:275 };
test('Reabrir acerto de Outubro Outros salvo em 275 ja deve exibir 300 sem clique', () => { assert.equal(deveAplicarComissaoOutrosAoAbrir(sample), true); });
test('Virada de vigencia: dia 30/09 nao atualiza historico; 01/10 atualiza acerto em aberto', () => {
  assert.equal(deveAplicarComissaoOutrosAoAbrir({...sample,dataViagem:'2026-09-30'}), false);
  assert.equal(deveAplicarComissaoOutrosAoAbrir({...sample,dataViagem:'2026-10-01'}), true);
});
test('Colniza, Para e viagens ja com 300 nao sao afetados', () => {
  assert.equal(deveAplicarComissaoOutrosAoAbrir({...sample,cidade:'Colniza'}), false);
  assert.equal(deveAplicarComissaoOutrosAoAbrir({...sample,uf:'PA'}), false);
  assert.equal(deveAplicarComissaoOutrosAoAbrir({...sample,valorRegistrado:300}), false);
});
test('Data no padrao brasileiro continua sendo reconhecida corretamente', () => {
  assert.equal(deveAplicarComissaoOutrosAoAbrir({...sample,dataViagem:'23/10/2026'}), true);
});
test('A tela usa a regra no abrir a edicao, nao apenas no clique do botao', () => {
  const source = fs.readFileSync(path.join(root,'client/src/pages/Viagens.tsx'),'utf8');
  const editar = source.split('const preencherEdicao = (v: Viagem) => {')[1]?.split('const handleOpenEdit')[0];
  assert.ok(editar, 'Formulario de edicao nao localizado');
  assert.match(editar,/deveAplicarComissaoOutrosAoAbrir\(/);
  assert.match(editar,/setAtualizarComissaoDesteAcerto\(Boolean\(/);
});
