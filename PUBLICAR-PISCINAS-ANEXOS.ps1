param([switch]$Publicar)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Test-Path 'package.json')) { throw 'Projeto Radasa nao encontrado.' }

Write-Host 'Instalando dependencias e validando TypeScript...' -ForegroundColor Cyan
pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Instalacao falhou. Nada foi publicado.' }
pnpm run check
if ($LASTEXITCODE -ne 0) { throw 'Check falhou. Nada foi publicado.' }

Write-Host 'Executando testes do Piscinas...' -ForegroundColor Cyan
node --experimental-strip-types --test tests/piscina-stock.test.mjs tests/piscinas-anexo-ui.test.mjs tests/piscinas-anexos-interface.test.mjs tests/piscinas-seguranca-regressao.test.mjs tests/module-selector-three-columns.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Testes falharam. Nada foi publicado.' }

if ($Publicar) {
  # Ao publicar, sempre bloquear se houver migracoes faltantes ou divergencia no historico.
  # Nao executar migracoes automaticas nem escrever no Neon sem validacao previa.
  if ([string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
    throw 'DATABASE_URL nao carregada. Confirme branch de TESTE e migracoes antes de publicar.'
  }
  Write-Host 'Conferindo status das migracoes do banco conectado...' -ForegroundColor Cyan
  pnpm exec prisma migrate status --schema=prisma/schema.prisma
  if ($LASTEXITCODE -ne 0) {
    throw 'Status de migracoes pendente ou divergente. Publicacao BLOQUEADA. Revise o historico e teste a migracao numa branch separada primeiro.'
  }
  Write-Host 'Publicando no Cloudflare (sem mudar tabelas do banco)...' -ForegroundColor Cyan
  pnpm run deploy:cloudflare
  if ($LASTEXITCODE -ne 0) { throw 'Publicacao falhou.' }
  Write-Host 'PUBLICACAO CONCLUIDA.' -ForegroundColor Green
} else {
  Write-Host 'VALIDACAO DO CODIGO CONCLUIDA. Nenhum banco foi alterado. Validar migracoes e testes em branch antes de publicar.' -ForegroundColor Green
}
