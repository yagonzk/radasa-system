export type Produto = {
  id: string;
  codigo: string;
  nome: string;
  categoria: string;
  unidade: string;
  precoVenda: string;
  custo: string;
  estoqueMinimo: string;
  saldo: string;
  ativo: boolean;
};

export type HistoricoPagina = { items: Movimento[]; page: number; limit: number; total: number; totalPages: number };

export type Movimento = {
  id: string;
  tipo: string;
  quantidade: string;
  valorUnitario: string;
  valorTotal: string;
  saldoAnterior: string;
  saldoPosterior: string;
  data: string;
  cliente: string;
  documento: string;
  observacao: string;
  anexoNome?: string | null;
  anexoMime?: string | null;
  possuiAnexo?: boolean;
  produto: { nome: string; codigo: string; unidade: string };
};

