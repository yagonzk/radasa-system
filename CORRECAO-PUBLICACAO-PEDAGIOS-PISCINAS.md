# Radasa System — correção do deploy do módulo Piscinas

## Sintoma

O build Vite concluía, mas `wrangler deploy` falhava com `Could not resolve "./pedagios-nacional.generated.js"`.

## Causa

O projeto importa `server/data/pedagios-nacional.generated.js` (resolvido pelo TypeScript a partir de `.ts`). O arquivo é gerado a partir de ANTT/OSM, não acompanha os ZIPs e não era gerado automaticamente pelo comando `pnpm run deploy:cloudflare`.

## Correção

- `precheck` e `prebuild:cloudflare` chamam `scripts/garantir-catalogo-pedagios.mjs` após a limpeza existente.
- O novo script verifica se o catálogo contém dados reais e, se estiver ausente, executa `scripts/atualizar-pedagios-nacionais.mjs`.
- Se ANTT/OSM estiverem indisponíveis e não houver um catálogo válido, o processo falha ANTES de compilar/publicar. Nunca instala uma lista vazia de praças.
- Nenhum comando de banco de dados ou Prisma Migrate é executado pela correção.

## Atualização rápida na instalação atual (sem novo ZIP)

No PowerShell, dentro da pasta atual:

```powershell
pnpm run pedagios:atualizar
if ($LASTEXITCODE -ne 0 -or !(Test-Path 'server/data/pedagios-nacional.generated.ts')) {
  throw 'Catálogo de pedágios não foi gerado.'
}
pnpm run check
if ($LASTEXITCODE -ne 0) { throw 'Falha na verificação.' }
pnpm run deploy:cloudflare
```

## Instalação futura a partir do ZIP corrigido

```powershell
pnpm install --frozen-lockfile
pnpm run check
pnpm run deploy:cloudflare
```

É necessário ter acesso às fontes ANTT/OSM na primeira geração. Não execute `prisma migrate` para corrigir este erro: não há alteração de schema nesta entrega.

## Testes

```powershell
node --experimental-strip-types --test tests/pedagios-autogeracao-build.test.mjs tests/piscina-stock.test.mjs tests/module-selector-three-columns.test.mjs
```

13 testes específicos passaram em 04/11/2026. O `pnpm run check` e o build completo não foram executados neste ambiente sem dependências instaladas; devem ser validados no Windows antes da publicação.
