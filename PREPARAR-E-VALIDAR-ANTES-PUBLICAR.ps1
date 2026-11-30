$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Test-Path 'package.json')) { throw 'Execute na pasta raiz do Radasa System.' }
if (!(Test-Path 'node_modules')) { throw 'Instale as dependencias: pnpm install --frozen-lockfile' }
Write-Host 'Atualizando a base nacional de pedagios (ANTT / OpenStreetMap)...' -ForegroundColor Cyan
pnpm run pedagios:atualizar
if ($LASTEXITCODE -ne 0) { throw 'Base de pedagios nao foi gerada. Publicacao bloqueada.' }
$gerado = Join-Path $PSScriptRoot 'server\data\pedagios-nacional.generated.ts'
if (!(Test-Path $gerado)) { throw 'Base nacional nao encontrada. Publicacao bloqueada.' }
$conteudo = Get-Content -LiteralPath $gerado -Raw
if ($conteudo -notmatch '"id":\s*"(?:antt|osm)-') { throw 'Base nacional sem pracas identificadas. Publicacao bloqueada.' }
Write-Host 'Executando verificacao de tipos...' -ForegroundColor Cyan
pnpm run check
if ($LASTEXITCODE -ne 0) { throw 'Check falhou. Publicacao bloqueada.' }
Write-Host 'Executando testes da alteracao de comissoes...' -ForegroundColor Cyan
node --experimental-strip-types --test tests/comissao-vigencia-0111.test.mjs tests/cadastro-locais-comissao-vigente-0111.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Testes falharam. Publicacao bloqueada.' }
Write-Host 'OK. Para publicar execute: pnpm run deploy:cloudflare' -ForegroundColor Green
