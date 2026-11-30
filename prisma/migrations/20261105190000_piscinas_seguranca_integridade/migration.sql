-- Privacidade dos estoques, idempotência das operações e anexo privado binário.
BEGIN;
-- Dados legados jamais são atribuídos arbitrariamente: na ausência de titular
-- inequívoco, a migração ABORTA e mantém o estado anterior.
ALTER TABLE "piscina_produtos" ADD COLUMN "ownerId" TEXT;
ALTER TABLE "piscina_produtos" ADD COLUMN "creationKey" TEXT;
ALTER TABLE "piscina_movimentacoes" ADD COLUMN "operationKey" TEXT;
ALTER TABLE "piscina_movimentacoes" ADD COLUMN "requestHash" TEXT NOT NULL DEFAULT '';

-- O esquema antigo não indica quem é proprietário do estoque. Não inferir
-- propriedade pelo papel ADMIN: ter um admin não prova a titularidade.
-- Em caso de estoque legado, interromper e exigir reconciliação explícita
-- em branch de teste antes de qualquer aplicação em produção.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "piscina_produtos") THEN
    RAISE EXCEPTION 'PISCINAS_MIGRACAO_SEGURA_BLOQUEADA: produtos legados sem proprietario; concilie titularidade ANTES de aplicar esta migracao';
  END IF;
END $$;

-- Registros antigos recebem identificadores históricos estáveis para manter
-- integridade e não serem executados novamente via POST.
UPDATE "piscina_movimentacoes" SET "operationKey" = 'legacy:' || "id" WHERE "operationKey" IS NULL;
ALTER TABLE "piscina_produtos" ALTER COLUMN "ownerId" SET NOT NULL;
ALTER TABLE "piscina_movimentacoes" ALTER COLUMN "operationKey" SET NOT NULL;
ALTER TABLE "piscina_produtos" ADD CONSTRAINT "piscina_produtos_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "piscina_produtos_ownerId_nome_idx" ON "piscina_produtos"("ownerId", "nome");
CREATE UNIQUE INDEX "piscina_produtos_creationKey_key" ON "piscina_produtos"("creationKey");
CREATE UNIQUE INDEX "piscina_movimentacoes_operationKey_key" ON "piscina_movimentacoes"("operationKey");

CREATE TABLE "piscina_anexos" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "movimentacaoId" TEXT NOT NULL,
  "nome" TEXT NOT NULL,
  "mime" TEXT NOT NULL,
  "conteudo" BYTEA NOT NULL,
  "sha256" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "piscina_anexos_movimentacaoId_fkey" FOREIGN KEY ("movimentacaoId") REFERENCES "piscina_movimentacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "piscina_anexos_movimentacaoId_key" ON "piscina_anexos"("movimentacaoId");
-- Conserva colunas antigas (anexoConteudo) por compatibilidade, apenas para leitura.
-- Arquivos novos são gravados exclusivamente em piscina_anexos BYTEA.

COMMIT;
