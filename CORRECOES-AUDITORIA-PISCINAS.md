# Radasa Piscinas — correções pós-auditoria (05/11/2026)

**Não houve escrita no Neon nem publicação.** Esta entrega contém código e migração SQL que ainda precisam de validação em uma branch de TESTE, com cópia fiel dos dados.

## Correções

- Isolamento **por usuário autenticado** (`piscina_produtos.ownerId`) em todas as consultas, gravações e downloads. O sistema atual não possui uma relação segura usuário ↔ empresa do Piscinas; o padrão passa a ser privacidade por conta individual. **Isto não fornece estoque compartilhado entre pessoas da mesma empresa**. Compartilhamento deve ter uma tabela de associação de contas/empresas autorizadas antes de ser habilitado.
- Escrita permitida apenas para `ADMIN`, `GERENTE` e `USER`. `VISUALIZACAO`, `MANUTENCAO` e `BORRACHARIA` ficam em modo de consulta.
- POST de produtos e movimentações exige `Idempotency-Key` estável por tentativa lógica; reenviar a mesma operação não duplica o estoque. Reutilizar chave com dados diferentes gera conflito.
- Anexo obrigatório no servidor. Validação de assinatura de PDF/JPEG/PNG/WEBP, extensões e MIME, limite de 10 MB, erro 413 para tamanho excedido.
- Novos arquivos salvos em `piscina_anexos` como bytes; respostas de cadastro e histórico não expõem conteúdo em base64. Documentos anteriores continuam disponíveis pelas colunas legadas, sem apagar dados.
- Histórico paginado com botões Anterior e Próxima, 40 itens/página.
- Remoção do arquivo selecionado anteriormente quando a nova seleção for inválida; modal bloqueia fechamento durante o envio; idempotência protege duplo clique.
- Código interno do produto gerado por UUID; não aparece no formulário.
- Script de deploy bloqueia publicação caso status de migração não esteja limpo; **nunca** executa SQL automaticamente.

## Migração nova

`prisma/migrations/20261105190000_piscinas_seguranca_integridade/migration.sql`

1. Acrescenta proprietário (`ownerId`) aos produtos e ID único às movimentações.
2. Mantém os registros históricos quando não há estoque legado. **Se já houver algum produto registrado, a migração aborta integralmente** com `PISCINAS_MIGRACAO_SEGURA_BLOQUEADA`. O modelo antigo não registra o proprietário: é preciso atribuir explicitamente cada produto à conta correta em uma migração de reconciliação revisada antes de habilitar `ownerId` obrigatório. Não atribuir tudo ao primeiro administrador por suposição.
3. Cria `piscina_anexos` para comprovantes futuros e mantém os arquivos legados para leitura. Nenhum `DROP TABLE` ou `TRUNCATE`.

## Limitações e passos obrigatórios

1. **Crie snapshot e branch de TESTE no Neon.** Nunca rode migração diretamente em produção sem validação da branch.
2. Confirme se todos os estoques atuais pertencem ao mesmo titular. Se há mais de uma empresa usando Piscinas, os dados anteriores precisam de reconciliação por empresa; **não existe campo histórico que autorize dividir os registros automaticamente**.
3. Restaure/concilie os diretórios de migrações históricas ausentes no ZIP. O Prisma havia identificado divergência de migrações anteriores; o script bloqueia a publicação se o histórico não estiver consistente.
4. Na branch de teste, execute `pnpm exec prisma migrate status --schema=prisma/schema.prisma`, valide, aplique somente as migrações pendentes, rode testes de integração e confira os saldos. **A migração nova é não destrutiva, mas ainda não foi testada contra o Neon nesta entrega.**
5. Configure acesso compartilhado formalmente caso vários colaboradores devam enxergar e movimentar o mesmo estoque.
6. Execute `pnpm run check`, `node --experimental-strip-types --test tests/piscinas-seguranca-regressao.test.mjs` e testes HTTP com autenticação e contas distintas antes do deploy.

Não incluir `.env` ou credenciais no pacote. O arquivo `server/data/pedagios-nacional.generated.ts` será gerado pelo script original antes de `check`/deploy, como na versão anterior.

## Evidências desta entrega

- **30 testes focados passaram**, executados com Node 22.16 (`piscina-stock`, `piscinas-anexo-ui`, `piscinas-anexos-interface`, `module-selector-three-columns`, `piscinas-seguranca-regressao`).
- Os oito arquivos TypeScript/TSX alterados passaram em análise sintática com TypeScript `transpileModule`.
- **Não foram executados** `pnpm run check`, Prisma Generate, build Cloudflare, testes E2E HTTP ou migração PostgreSQL, porque as dependências não estão instaladas neste ambiente; esses gates continuam obrigatórios antes de liberar.
- O bloqueio de migração por dados existentes é intencional e evita perda/atribuição errada de titularidade.
- Em produção, considere também o limite de armazenamento: um arquivo de 10 MB ocupa 10 MB de BYTEA no PostgreSQL mais overhead; numa próxima evolução recomenda-se storage privado externo com retenção e backup.
