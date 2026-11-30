import test from 'node:test';
import assert from 'node:assert/strict';
import { movimentoPiscina, resumoMovimentoPiscina } from '../server/services/piscina-stock-core.ts';

test('entrada incrementa estoque sem alterar vendas', () => {
  const r = movimentoPiscina({tipo:'ENTRADA',quantidade:10,saldo:2,preco:8});
  assert.deepEqual(r,{novoSaldo:12,total:80});
});
test('venda debita saldo e calcula total exato', () => {
  const r = movimentoPiscina({tipo:'VENDA',quantidade:3,saldo:10,preco:12.5});
  assert.deepEqual(r,{novoSaldo:7,total:37.5});
});
test('bloqueia venda sem saldo suficiente', () => {
  assert.throws(() => movimentoPiscina({tipo:'VENDA',quantidade:11,saldo:10,preco:3}),/Estoque insuficiente/);
});
test('quantidade inválida não altera estoque', () => {
  assert.throws(() => movimentoPiscina({tipo:'ENTRADA',quantidade:0,saldo:10,preco:1}),/Quantidade inválida/);
  assert.throws(() => movimentoPiscina({tipo:'ENTRADA',quantidade:-2,saldo:10,preco:1}),/Quantidade inválida/);
});
test('ajuste de saída exige saldo', () => {
  assert.throws(() => movimentoPiscina({tipo:'AJUSTE_SAIDA',quantidade:2,saldo:1,preco:0}),/Estoque insuficiente/);
});
test('preço inválido não é aceito', () => {
  assert.throws(() => movimentoPiscina({tipo:'VENDA',quantidade:1,saldo:2,preco:-3}),/Preço inválido/);
});
test('valida tipos aceitos', () => {
  assert.throws(() => movimentoPiscina({tipo:'TRANSFERENCIA',quantidade:1,saldo:2,preco:1}),/Tipo inválido/);
});
test('resumo financeiro não considera entrada como receita', () => {
  assert.equal(resumoMovimentoPiscina('ENTRADA',10),0);
  assert.equal(resumoMovimentoPiscina('VENDA',10),10);
});
