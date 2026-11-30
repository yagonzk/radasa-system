-- Executar uma única vez. Acertos existentes começam como concluídos;
-- alterações posteriores na tela gravam diretamente em viagens.status.
UPDATE "viagens"
SET "status" = 'FINALIZADA',
    "editVersion" = "editVersion" + 1,
    "updatedAt" = NOW()
WHERE "status" IS DISTINCT FROM 'FINALIZADA';
