param([switch]$Publicar)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host '[Piscinas] Instalando dependências e validando o sistema...' -ForegroundColor Cyan
pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Falha em pnpm install. Nenhuma publicação foi realizada.' }
node --experimental-strip-types --test tests/piscina-stock.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Testes de estoque falharam.' }
# O catálogo nacional de pedágios não acompanha o ZIP; ele é gerado com fontes reais.
$catalogo = Join-Path $PSScriptRoot 'server/data/pedagios-nacional.generated.ts'
if (-not (Test-Path -LiteralPath $catalogo)) {
  Write-Host '[Pedágios] Gerando catálogo nacional (ANTT / OpenStreetMap)...' -ForegroundColor Cyan
  pnpm run pedagios:atualizar
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $catalogo)) {
    throw 'Não foi possível gerar server/data/pedagios-nacional.generated.ts. Confira o acesso à internet e as fontes oficiais; publicação bloqueada.'
  }
}
pnpm run check
if ($LASTEXITCODE -ne 0) { throw 'Check falhou. Nenhuma publicação foi realizada.' }
if (-not $Publicar) {
  Write-Host 'Validação concluída. Para aplicar migração e publicar, execute .\INSTALAR-RADASA-PISCINAS.ps1 -Publicar' -ForegroundColor Green
  exit 0
}
if (-not $env:DATABASE_URL) { throw 'DATABASE_URL não está definida nesta sessão. Migração e publicação bloqueadas.' }
Write-Host 'IMPORTANTE: A operação seguinte cria 2 tabelas no banco indicado em DATABASE_URL. Não remove tabelas existentes.' -ForegroundColor Yellow
$confirmacao = Read-Host 'Digite APLICAR para executar migrações e publicar'
if ($confirmacao -cne 'APLICAR') { throw 'Operação cancelada.' }
pnpm exec prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw 'Migração falhou. Publicação bloqueada.' }
pnpm run deploy:cloudflare
if ($LASTEXITCODE -ne 0) { throw 'Publicação falhou. Confira o Cloudflare.' }
