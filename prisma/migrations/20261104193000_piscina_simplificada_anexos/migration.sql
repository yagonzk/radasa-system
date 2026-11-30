-- Simplifica o módulo Piscinas e adiciona suporte a anexos em entradas e vendas.
ALTER TABLE "piscina_movimentacoes"
  ADD COLUMN IF NOT EXISTS "anexoNome" TEXT,
  ADD COLUMN IF NOT EXISTS "anexoMime" TEXT,
  ADD COLUMN IF NOT EXISTS "anexoConteudo" TEXT;
