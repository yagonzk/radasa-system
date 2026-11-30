# Radasa Piscinas — novo ambiente

Módulo independente com acesso por licença `PISCINAS`, além de Transportes e Agro.

## Escopo entregue

- Novo cartão Piscinas na seleção de ambientes.
- Cadastro de produtos: código único, categoria, unidade, preço, custo e estoque mínimo.
- Registro de entradas, vendas com baixa automática e ajustes manuais de saldo.
- Quantidades positivas; venda e ajustes de saída não permitem saldo negativo.
- Histórico de movimentos com data, documento, cliente/fornecedor, valor, saldos anterior/posterior.
- Resumo de unidades e valor de custo em estoque; indicação de estoque mínimo.
- Licenças por usuário, concedidas em Administração > Usuários > Detalhes.
- API protegida `/api/piscinas` e tabelas `piscina_produtos`/`piscina_movimentacoes` independentes.

## Segurança e publicação

Não altera nem consulta estoques existentes do TMS ou do Agro.
Não aplica migração ao banco automaticamente quando apenas descompactado.

1. Extraia o ZIP e abra PowerShell na pasta com package.json.
2. Execute `./INSTALAR-RADASA-PISCINAS.ps1` para instalar e testar, sem publicar.
3. Para publicar: forneça ao processo `DATABASE_URL` correto e execute `./INSTALAR-RADASA-PISCINAS.ps1 -Publicar`.
4. O script exige confirmação `APLICAR`, executa `prisma migrate deploy` e então `pnpm run deploy:cloudflare`.

**Importante:** migrações Prisma anteriores ainda pendentes também serão aplicadas pelo `prisma migrate deploy` (comportamento do Prisma). Confira a lista de pendências antes de autorizar em produção; não execute se houver migrações inesperadas.

## Limites desta primeira versão

- As vendas são registros de saída por produto (não há carrinho multi-itens, contas a receber nem emissão fiscal).
- Não há importação de NF-e/XML ou controle de validade/lote nesta versão.
- Os dados do módulo são compartilhados entre usuários licenciados, conforme arquitetura atual. Isolamento por empresas/filiais exigirá vínculo a empresa/ambiente no banco.
- Não foram executados o `pnpm run check` completo ou testes integrados neste ambiente, sem dependências instaladas.

## Testes

`node --experimental-strip-types --test tests/piscina-stock.test.mjs`

## Correção do catálogo nacional de pedágios

O arquivo `server/data/pedagios-nacional.generated.ts` é gerado, não enviado vazio. O instalador agora roda `pnpm run pedagios:atualizar` automaticamente quando esse arquivo não existe, antes de `pnpm run check`. A geração requer conexão à ANTT e/ou OpenStreetMap. Caso as fontes falhem, o instalador bloqueia a publicação sem remover funcionalidades de pedágio.
