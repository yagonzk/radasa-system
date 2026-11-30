param([switch]$Publicar)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'package.json'))) {
    throw 'Pasta invalida: package.json nao encontrado.'
}

Write-Host '[Radasa] Instalando dependencias...' -ForegroundColor Cyan
pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependencias. Publicacao bloqueada.' }

$catalogo = Join-Path $PSScriptRoot 'server/data/pedagios-nacional.generated.ts'
if (-not (Test-Path -LiteralPath $catalogo)) {
    Write-Host '[Radasa] Gerando o catalogo de pedagios necessario para o check...' -ForegroundColor Cyan
    pnpm run pedagios:atualizar
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $catalogo)) {
        throw 'Nao foi possivel gerar o catalogo de pedagios. Publicacao bloqueada.'
    }
}

Write-Host '[Radasa] Verificando layout e estoque Piscinas...' -ForegroundColor Cyan
node --experimental-strip-types --test tests/module-selector-three-columns.test.mjs tests/piscina-stock.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Falha nos testes. Publicacao bloqueada.' }

Write-Host '[Radasa] Verificando TypeScript...' -ForegroundColor Cyan
pnpm run check
if ($LASTEXITCODE -ne 0) { throw 'Falha na verificacao. Publicacao bloqueada.' }

if (-not $Publicar) {
    Write-Host 'Validacao concluida. Para publicar sem migrar o banco: .\PUBLICAR-CORRECAO-TELA-MODULOS.ps1 -Publicar' -ForegroundColor Green
    exit 0
}

Write-Host '[Radasa] Publicando apenas o codigo no Cloudflare (sem migracoes no banco)...' -ForegroundColor Cyan
pnpm run deploy:cloudflare
if ($LASTEXITCODE -ne 0) { throw 'Falha no deploy do Cloudflare.' }
Write-Host 'Layout publicado: Transportes | Agro | Piscinas.' -ForegroundColor Green
