import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const root = process.env.RADASA_UI_ROOT || process.cwd();
const adaptivePath = path.join(root, 'client/src/components/responsive/AdaptiveTables.tsx');
const ciotPath = path.join(root, 'client/src/pages/CiotGerados.tsx');
const calendarPath = path.join(root, 'client/src/components/ui/calendar.tsx');

function read(file) { return fs.readFileSync(file, 'utf8'); }
function mockClassList(initial = []) {
  const set = new Set(initial);
  return { contains: (s) => set.has(s), toggle: (s, on) => { if (on) set.add(s); else set.delete(s); }, remove: (s) => set.delete(s) };
}
function tableFor({kind = 'ordinary', width = 650, natural = 1150, initialCard = false} = {}) {
  const container = {clientWidth: width, classList: mockClassList(initialCard ? ['radasa-adaptive-container'] : [])};
  const cells = Array.from({ length: 7 }, (_, i) => ({
    textContent: `Coluna ${i + 1}`, colSpan: 1,
    classList: mockClassList(),
    querySelector: () => null,
    dataset: {},
  }));
  const table = {
    matches: (selector) => kind === 'ciot' && selector.includes('[data-radasa-native-table]') || kind === 'calendar' && selector.includes('[role=\'grid\']'),
    closest: (selector) => kind === 'calendar' && selector.includes('[data-slot=\'calendar\']') ? {} : null,
    tHead: {rows: [{cells}]},
    tBodies: [{rows: [{cells: cells.map(() => ({colSpan: 1, dataset: {}, querySelector: () => null, classList: mockClassList()}))}]}],
    tFoot: null,
    parentElement: container,
    isConnected: true,
    dataset: {},
    scrollWidth: natural,
    classList: mockClassList(initialCard ? ['radasa-adaptive-card'] : []),
  };
  return {table, container};
}

function loadAdaptive() {
  // Execute the actual TypeScript implementation instead of copying its logic in the test.
  const requireFromProject = createRequire(path.join(root, 'package.json'));
  const ts = requireFromProject('typescript');
  const source = read(adaptivePath);
  const output = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  const exports = {};
  const sandbox = {
    exports, require: (module) => module === 'react' ? {useEffect: () => {}} : {},
    window: {getComputedStyle: () => ({minWidth: '1050px'})},
    document: {documentElement: {clientWidth: 930}},
    console,
  };
  vm.runInNewContext(output, sandbox, {filename: adaptivePath});
  return exports.updateAdaptiveTables;
}

test('CIOTs gerados preservam tabela nativa e rolagem horizontal', () => {
  const source = read(ciotPath);
  assert.match(source, /<table\b[^>]*\bdata-radasa-native-table\b/);
  assert.match(source, /overflow-x-auto/);
  assert.match(source, /min-w-\[1050px\]/);
  assert.match(source, /action\(item, "consultar"\)/);
});

test('calendario mantém marcação própria para não ser transformado em cartão', () => {
  assert.match(read(calendarPath), /data-slot="calendar"/);
  const source = read(adaptivePath);
  assert.match(source, /\[data-slot=['"]calendar['"]\]/);
});

test('tabela de CIOT permanece nativa em telas estreitas', () => {
  const update = loadAdaptive();
  const {table, container} = tableFor({kind: 'ciot', initialCard: true});
  update({querySelectorAll: () => [table]});
  assert.equal(table.classList.contains('radasa-adaptive-card'), false);
  assert.equal(container.classList.contains('radasa-adaptive-container'), false);
});

test('calendário continua em grade de dias mesmo dentro de popover estreito', () => {
  const update = loadAdaptive();
  const {table, container} = tableFor({kind: 'calendar', initialCard: true});
  update({querySelectorAll: () => [table]});
  assert.equal(table.classList.contains('radasa-adaptive-card'), false);
  assert.equal(container.classList.contains('radasa-adaptive-container'), false);
});

test('tabelas legadas continuam podendo virar cartões responsivos', () => {
  const update = loadAdaptive();
  const {table} = tableFor({kind: 'ordinary'});
  update({querySelectorAll: () => [table]});
  assert.equal(table.classList.contains('radasa-adaptive-card'), true);
});
