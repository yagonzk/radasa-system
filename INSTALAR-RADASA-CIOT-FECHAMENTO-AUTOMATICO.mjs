#!/usr/bin/env node
/**
 * Corrige apenas o fechamento dos modais no sucesso confirmado da ANTT.
 * Arquivo alterado: client/src/pages/CiotGerar.tsx
 * Não modifica API, impressão, CIOTs, XML, banco nem arquivos de outros módulos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { corrigirFechamento, MARKER } from './RADASA-CIOT-FECHAMENTO/corrigir-fechamento.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const rel = 'client/src/pages/CiotGerar.tsx';
const full = path.join(root, rel);
const testFile = path.join(root, 'RADASA-CIOT-FECHAMENTO/tests/ciot-fechamento-apos-autorizacao.test.mjs');
const stop = message => { throw new Error('CIOT_FECHAMENTO_NAO_INSTALADO: ' + message); };
const run = (cmd, args, env = process.env) => {
  const win = process.platform === 'win32';
  const result = spawnSync(cmd, args, {
    cwd: root, stdio: 'inherit', env, windowsHide: true,
    shell: win && /^pnpm(?:\.cmd)?$/.test(cmd),
    timeout: 240000,
  });
  if (result.error || result.status !== 0) {
    throw new Error('COMANDO_FALHOU: ' + cmd + ' ' + args.join(' ') + ' (' + (result.error?.message ?? result.status) + ')');
  }
};

if (!fs.existsSync(path.join(root,'package.json'))) stop('execute na raiz do Radasa, junto de package.json');
if (JSON.parse(fs.readFileSync(path.join(root,'package.json'), 'utf8')).name !== 'radasa-system') stop('projeto nao identificado');
if (!fs.existsSync(full)) stop('arquivo obrigatorio ausente: ' + rel);
if (!fs.existsSync(testFile)) stop('tests nao encontrados no ZIP; extraia o ZIP completo');
const original = fs.readFileSync(full,'utf8');
if (original.includes(MARKER)) {
  console.log('RADASA_CIOT_FECHAMENTO_AUTOMATICO=JA_INSTALADO');
  process.exit(0);
}
// Valida transformacao e sintaxe antes de modificar o arquivo do usuario.
let updated;
try { updated = corrigirFechamento(original); }
catch (error) { stop(error?.message ?? String(error)); }
let ts;
try { ts = createRequire(path.join(root,'package.json'))('typescript'); }
catch { stop('TypeScript nao encontrado. Execute pnpm install antes de instalar.'); }
const parsed = ts.transpileModule(updated, {
  fileName: rel,
  reportDiagnostics: true,
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.ESNext,
  },
});
const problems = (parsed.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
if (problems.length) stop('erro de sintaxe: ' + problems.map(d => ts.flattenDiagnosticMessageText(d.messageText, ' ')).join(' | '));

const stamp = new Date().toISOString().replace(/[:.]/g,'-');
const backup = path.join(root, '_backups-radasa','ciot-fechamento-automatico-' + stamp, rel);
fs.mkdirSync(path.dirname(backup), {recursive:true});
fs.copyFileSync(full, backup);
console.log('BACKUP=' + backup);

try {
  fs.writeFileSync(full, updated, 'utf8');
  run(process.execPath, ['--test', 'RADASA-CIOT-FECHAMENTO/tests/ciot-fechamento-apos-autorizacao.test.mjs'], {
    ...process.env,
    RADASA_SOURCE_CIOT: full,
  });
  // A compilação integral é obrigatória para liberar deploy na máquina real.
  run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['run','check']);
  console.log('RADASA_CIOT_FECHAMENTO_AUTOMATICO=INSTALADO_E_VERIFICADO');
  console.log('IMPRESSAO_XML_B119_ANTT_BANCO=NAO_MODIFICADOS');
} catch(error) {
  fs.copyFileSync(backup, full);
  console.error('RADASA_CIOT_FECHAMENTO_AUTOMATICO=REVERTIDO_POR_FALHA');
  stop(error?.message ?? String(error));
}
