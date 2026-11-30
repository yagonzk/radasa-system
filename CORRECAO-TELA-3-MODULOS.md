# Radasa System - correção visual do seletor de módulos

**Alteração:** os cartões de Transportes, Agro e Piscinas ocupam a mesma linha em telas desktop (a partir de 1024px). Em tablets ficam duas colunas; em celulares, uma coluna. Os cartões recebem a mesma altura e não se sobrepõem.

**Causa:** o grid com três colunas estava condicionado a `user.role === "ADMIN"`. Usuários sem perfil ADMIN viam duas colunas, com Piscinas na segunda linha.

**Arquivos alterados/adicionados:**
- `client/src/pages/ModuleSelector.tsx` (somente layout visual, sem alteração de licenças e rotas)
- `tests/module-selector-three-columns.test.mjs` (teste de regressão)
- `PUBLICAR-CORRECAO-TELA-MODULOS.ps1` (validação e publicação sem migrações)

## Instalação no PowerShell

1. Extraia o ZIP em uma pasta **nova** em Downloads e acesse essa pasta.
2. Execute `./PUBLICAR-CORRECAO-TELA-MODULOS.ps1` para instalar/verificar o projeto.
3. Se passar, execute `./PUBLICAR-CORRECAO-TELA-MODULOS.ps1 -Publicar` para publicar **somente o código** no Cloudflare.

**Banco de dados:** nenhum SQL ou migração foi alterado. O script não executa `prisma migrate`, `prisma db push` ou `-Publicar` do instalador de Piscinas. Nenhuma nova tabela é necessária para a correção visual.

**Validação realizada nesta entrega:** 10 testes locais (layout e estoque Piscinas) aprovados. Não foi executado `pnpm run check` no ambiente de criação por falta de `node_modules`; o script de publicação exige essa validação antes do deploy.
