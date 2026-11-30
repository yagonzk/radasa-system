-- Módulo Piscinas: não compartilha estoque com TMS ou Agro.
CREATE TABLE "piscina_produtos" (
 "id" TEXT NOT NULL PRIMARY KEY, "codigo" TEXT NOT NULL, "nome" TEXT NOT NULL,
 "categoria" TEXT NOT NULL DEFAULT 'Produtos químicos', "unidade" TEXT NOT NULL DEFAULT 'UN',
 "precoVenda" DECIMAL(14,2) NOT NULL DEFAULT 0, "custo" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "estoqueMinimo" DECIMAL(14,3) NOT NULL DEFAULT 0, "saldo" DECIMAL(14,3) NOT NULL DEFAULT 0,
 "ativo" BOOLEAN NOT NULL DEFAULT TRUE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "piscina_produtos_codigo_key" ON "piscina_produtos"("codigo");
CREATE INDEX "piscina_produtos_nome_idx" ON "piscina_produtos"("nome");
CREATE TABLE "piscina_movimentacoes" (
 "id" TEXT NOT NULL PRIMARY KEY, "produtoId" TEXT NOT NULL, "tipo" TEXT NOT NULL,
 "quantidade" DECIMAL(14,3) NOT NULL, "valorUnitario" DECIMAL(14,2) NOT NULL,
 "valorTotal" DECIMAL(14,2) NOT NULL, "saldoAnterior" DECIMAL(14,3) NOT NULL,
 "saldoPosterior" DECIMAL(14,3) NOT NULL, "cliente" TEXT NOT NULL DEFAULT '',
 "documento" TEXT NOT NULL DEFAULT '', "observacao" TEXT NOT NULL DEFAULT '',
 "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "piscina_movimentacoes_produtoId_fkey" FOREIGN KEY("produtoId") REFERENCES "piscina_produtos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "piscina_movimento_tipo_check" CHECK ("tipo" IN ('ENTRADA','VENDA','AJUSTE_ENTRADA','AJUSTE_SAIDA')),
 CONSTRAINT "piscina_movimento_quantidade_check" CHECK ("quantidade" > 0),
 CONSTRAINT "piscina_produto_saldo_nonnegative_check" CHECK ("saldoPosterior" >= 0)
);
ALTER TABLE "piscina_produtos" ADD CONSTRAINT "piscina_saldo_nonnegative_check" CHECK ("saldo" >= 0);
CREATE INDEX "piscina_movimentacoes_produtoId_data_idx" ON "piscina_movimentacoes"("produtoId","data");
CREATE INDEX "piscina_movimentacoes_tipo_data_idx" ON "piscina_movimentacoes"("tipo","data");
