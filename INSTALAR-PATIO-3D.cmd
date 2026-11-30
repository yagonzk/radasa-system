@echo off
setlocal
cd /d "%~dp0"
if not exist "package.json" (echo Extraia este ZIP na raiz do Radasa System. & exit /b 1)
if not exist "client\src\pages\Teste3D.tsx" (echo Arquivos do patch ausentes. & exit /b 1)
call pnpm add -w --save-exact three@0.179.1 @react-three/fiber@9.3.0
if errorlevel 1 exit /b 1
call pnpm add -w -D --save-exact @types/three@0.179.0
if errorlevel 1 exit /b 1
node --test tests/patio3d.test.mjs tests/carga.test.mjs
if errorlevel 1 exit /b 1
call pnpm run check
if errorlevel 1 exit /b 1
call pnpm run build:cloudflare
if errorlevel 1 exit /b 1
echo Validacao concluida. Nenhum commit ou deploy foi realizado.
