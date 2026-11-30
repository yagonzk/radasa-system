export type TipoMovimentoPiscina = 'ENTRADA' | 'VENDA' | 'AJUSTE_ENTRADA' | 'AJUSTE_SAIDA';
const TIPOS = new Set(['ENTRADA', 'VENDA', 'AJUSTE_ENTRADA', 'AJUSTE_SAIDA']);
export function movimentoPiscina(input: {tipo: string; quantidade: number; saldo: number; preco: number}) {
  const {tipo, quantidade, saldo, preco} = input;
  if (!TIPOS.has(tipo)) throw new Error('Tipo inválido.');
  if (!Number.isFinite(quantidade) || quantidade <= 0 || Math.abs(Math.round(quantidade * 1000) - quantidade * 1000) > 1e-7) throw new Error('Quantidade inválida.');
  if (!Number.isFinite(saldo) || saldo < 0) throw new Error('Saldo inválido.');
  if (!Number.isFinite(preco) || preco < 0) throw new Error('Preço inválido.');
  const saida = tipo === 'VENDA' || tipo === 'AJUSTE_SAIDA';
  if (saida && quantidade > saldo) throw new Error('Estoque insuficiente.');
  return { novoSaldo: Math.round((saldo + (saida ? -quantidade : quantidade)) * 1000) / 1000, total: Math.round(quantidade * preco * 100) / 100 };
}
export function resumoMovimentoPiscina(tipo: string, total: number) { return tipo === 'VENDA' ? total : 0; }
