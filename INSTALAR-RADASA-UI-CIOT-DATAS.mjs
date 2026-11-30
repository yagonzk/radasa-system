import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Alteracao somente visual, sem conexao ao banco, migracoes ou deploy.
const root = process.cwd();
const bundle = path.dirname(fileURLToPath(import.meta.url));
const adaptiveRel = 'client/src/components/responsive/AdaptiveTables.tsx';
const ciotRel = 'client/src/pages/CiotGerados.tsx';
const files = [adaptiveRel, ciotRel];
const oldSelector = `const EXCLUDED_TABLES = ".romaneios-list-table, .bi-v3__table, [data-radasa-native-table]";`;
const newSelector = `const EXCLUDED_TABLES = ".romaneios-list-table, .bi-v3__table, [data-radasa-native-table], [role='grid'], .rdp-month_grid";`;
const oldGuard = `    if (table.matches(EXCLUDED_TABLES) || table.closest(".bi-v3__desktop-table") || table.closest(".romaneios-list-container")) continue;`;
const newGuard = `    // Calendarios (react-day-picker) possuem <table> interno: nunca devem virar cartoes.\n    // Tabelas operacionais marcadas como nativas preservam colunas e scroll horizontal.\n    if (\n      table.matches(EXCLUDED_TABLES) ||\n      table.closest(".bi-v3__desktop-table, .romaneios-list-container, [data-slot='calendar'], .rdp-root")\n    ) {\n      table.classList.remove("radasa-adaptive-card");\n      table.parentElement?.classList.remove("radasa-adaptive-container");\n      continue;\n    }`;
const oldCiot = '<table className="w-full min-w-[1050px] text-sm">';
const newCiot = '<table data-radasa-native-table className="w-full min-w-[1050px] table-auto text-sm">';

function updateOne(content, before, after, file) {
  const oldCount = content.split(before).length - 1;
  const newCount = content.split(after).length - 1;
  if (newCount === 1 && oldCount === 0) return content; // idempotencia
  if (oldCount !== 1 || newCount !== 0) {
    throw new Error(`VERSAO_INCOMPATIVEL: ${file}. Nenhum arquivo sera sobrescrito.`);
  }
  return content.replace(before, after);
}
function changedFiles() {
  const original = new Map();
  for (const rel of files) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) throw new Error(`ARQUIVO_NAO_ENCONTRADO: ${rel}`);
    original.set(rel, fs.readFileSync(file, 'utf8'));
  }
  const adapt = updateOne(updateOne(original.get(adaptiveRel), oldSelector, newSelector, adaptiveRel), oldGuard, newGuard, adaptiveRel);
  const ciot = updateOne(original.get(ciotRel), oldCiot, newCiot, ciotRel);
  if (!adapt.includes('table.parentElement?.classList.remove("radasa-adaptive-container")')) throw new Error('GUARDA_CALENDARIO_INCOMPLETA');
  if (!ciot.includes('overflow-x-auto')) throw new Error('CIOT_ROLAGEM_HORIZ_NOT_FOUND');
  return {original, target: new Map([[adaptiveRel, adapt], [ciotRel, ciot]])};
}

let originals;
let modified = [];
let backup = '';
try {
  const {original, target} = changedFiles();
  originals = original;
  const changes = files.filter(rel => original.get(rel) !== target.get(rel));
  if (changes.length) {
    backup = path.join(root, '_auditoria-ui', `backup-ciot-datas-${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`);
    fs.mkdirSync(backup, {recursive: true});
    for (const rel of files) {
      const location = path.join(backup, rel);
      fs.mkdirSync(path.dirname(location), {recursive: true});
      fs.writeFileSync(location, original.get(rel));
    }
    for (const rel of changes) {
      const file = path.join(root, rel);
      modified.push(rel);
      fs.writeFileSync(file, target.get(rel), 'utf8');
    }
  }
  const testFile = path.join(bundle, 'RADASA-CIOT-DATAS-TESTES', 'radasa-ui-ciot-calendario.test.mjs');
  if (!fs.existsSync(testFile)) throw new Error('TESTES_DO_PACOTE_NAO_ENCONTRADOS');
  const tests = spawnSync(process.execPath, ['--test', '--test-reporter=tap', testFile], {
    cwd: root,
    encoding: 'utf8',
    env: {...process.env, RADASA_UI_ROOT: root},
    maxBuffer: 10 * 1024 * 1024,
  });
  if (tests.status !== 0) {
    process.stderr.write(tests.stdout || '');
    process.stderr.write(tests.stderr || '');
    throw new Error(`TESTES_FALHARAM: ${tests.error?.message || tests.status}`);
  }
  const counts = /# tests (\d+)[\s\S]*?# pass (\d+)[\s\S]*?# fail (\d+)/.exec(tests.stdout || '');
  if (!counts || counts[1] !== '5' || counts[2] !== '5' || counts[3] !== '0') throw new Error('RESUMO_TESTES_INESPERADO');
  console.log('RADASA_UI_TESTES=5/5_APROVADOS');
  console.log(`RADASA_UI_CIOT_DATAS=${changes.length ? 'CORRIGIDO' : 'JA_INSTALADO'}`);
  if (backup) console.log(`RADASA_BACKUP=${backup}`);
  console.log('RADASA_NEON=NAO_ACESSADO');
  console.log('RADASA_CLOUDFLARE=NAO_ALTERADA');
} catch (error) {
  for (const rel of modified.reverse()) {
    if (originals?.has(rel)) fs.writeFileSync(path.join(root, rel), originals.get(rel), 'utf8');
  }
  if (modified.length) console.error('RADASA_UI=REVERTIDO');
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
