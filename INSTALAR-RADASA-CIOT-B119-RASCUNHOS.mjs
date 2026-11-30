import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const project = process.cwd();
const pkg = path.dirname(fileURLToPath(import.meta.url));
const required = [
  'shared/ciot-fracionada.ts',
  'server/services/antt-ciot.service.ts',
  'client/src/pages/CiotGerar.tsx',
];
const optional = [
  'tests/ciot-fracionada-b119.test.mjs',
  'tests/ciot-contratantes-manuais.test.mjs',
];
const file = (relative) => path.join(project, ...relative.split('/'));
for (const relative of required) {
  if (!fs.existsSync(file(relative))) throw new Error(`ARQUIVO_OBRIGATORIO_AUSENTE: ${relative}`);
}
const original = new Map();
for (const relative of [...required, ...optional]) {
  if (fs.existsSync(file(relative))) original.set(relative, fs.readFileSync(file(relative), 'utf8'));
}
function replaceOne(text, oldText, newText, label) {
  const first = text.indexOf(oldText);
  if (first === -1 || text.indexOf(oldText, first + 1) !== -1)
    throw new Error(`VERSAO_INCOMPATIVEL_${label}: esperado exatamente um trecho, encontrados ${first < 0 ? 0 : 'varios'}`);
  return text.slice(0, first) + newText + text.slice(first + oldText.length);
}
function patchShared(source) {
  if (!source.includes('export function documentosUnicos(') || !source.includes('export function outrosContratantesFracionada('))
    throw new Error('VERSAO_INCOMPATIVEL_SHARED');
  if (source.includes('export function contratantesAdicionaisValidos(')) return source;
  return `${source.trimEnd()}\n\n/** Somente os documentos manuais de outros contratantes.\n * Rascunhos antigos podem ter o principal duplicado; nunca o declare novamente\n * em ContratantesCargFrac e nunca o substitua por um documento do XML.\n */\nexport function contratantesAdicionaisValidos(\n  documentosManuais: string,\n  documentoPrincipal: string,\n): string[] {\n  return outrosContratantesFracionada(documentosUnicos(documentosManuais), documentoPrincipal);\n}\n`;
}
function patchService(source) {
  if (source.includes('const adicionaisValidos = contratantesAdicionaisValidos(')) {
    if (!source.includes('ContratantesCargFrac: adicionaisValidos') ||
        !source.includes('pendenciasContratantesFracionada(contractorCnpj, adicionaisValidos.join(","))'))
      throw new Error('VERSAO_INCOMPATIVEL_CORRECAO_PARCIAL_BACKEND');
    return source;
  }
  if (!source.includes('const contractorCnpj = digits(ciot.contratanteCnpj);'))
    throw new Error('INSTALAR_CORRECAO_XML_MANUAL_ANTES: backend usa contratante XML ou versao desconhecida');
  let s = replaceOne(source,
    'import { documentosUnicos, pendenciasContratantesFracionada } from "../../shared/ciot-fracionada.js";',
    'import { contratantesAdicionaisValidos, pendenciasContratantesFracionada } from "../../shared/ciot-fracionada.js";',
    'IMPORT_BACKEND');
  s = replaceOne(s,
    '  const contractorCnpj = digits(ciot.contratanteCnpj);',
    '  const contractorCnpj = digits(ciot.contratanteCnpj);\n  const adicionaisValidos = contratantesAdicionaisValidos(ciot.cnpjsCargaFracionada, contractorCnpj);',
    'PRINCIPAL_BACKEND');
  s = replaceOne(s,
    'ContratantesCargFrac: documentosUnicos(ciot.cnpjsCargaFracionada)',
    'ContratantesCargFrac: adicionaisValidos',
    'PAYLOAD_FINAL');
  s = replaceOne(s,
    '...pendenciasContratantesFracionada(contractorCnpj, ciot.cnpjsCargaFracionada)',
    '...pendenciasContratantesFracionada(contractorCnpj, adicionaisValidos.join(","))',
    'VALIDACAO_PAYLOAD');
  return s;
}
function patchClient(source) {
  if (source.includes('cnpjsCargaFracionada: contratantesAdicionaisValidos(item.cnpjsCargaFracionada ?? "", item.contratanteCnpj).join(", "),')) {
    if (!source.includes('const others = contratantesAdicionaisValidos('))
      throw new Error('VERSAO_INCOMPATIVEL_CORRECAO_PARCIAL_CLIENTE');
    return source;
  }
  if (!source.includes('contratanteCnpj: current.contratanteCnpj') || !source.includes('cnpjsCargaFracionada: current.cnpjsCargaFracionada'))
    throw new Error('INSTALAR_CORRECAO_XML_MANUAL_ANTES: interface nao esta na versao esperada');
  let s = replaceOne(source,
    'import { pendenciasContratantesFracionada } from "@shared/ciot-fracionada";',
    'import { contratantesAdicionaisValidos, pendenciasContratantesFracionada } from "@shared/ciot-fracionada";',
    'IMPORT_CLIENTE');
  s = replaceOne(s,
    '    cnpjsCargaFracionada: item.cnpjsCargaFracionada ?? "",',
    '    cnpjsCargaFracionada: contratantesAdicionaisValidos(item.cnpjsCargaFracionada ?? "", item.contratanteCnpj).join(", "),',
    'RASCUNHO_ANTIGO');
  s = replaceOne(s,
    '  const openEdit = (item: Ciot) => {\n    setEditing(item);',
    '  const openEdit = (item: Ciot) => {\n    const saved = uniqueCnpjs(item.cnpjsCargaFracionada ?? "");\n    const others = contratantesAdicionaisValidos(item.cnpjsCargaFracionada ?? "", item.contratanteCnpj);\n    if (saved.length !== others.length) {\n      toast.warning("O contratante principal repetido foi retirado da lista de carga fracionada. Revise e salve antes de emitir.", { duration: 12000 });\n    }\n    setEditing(item);',
    'AVISO_RASCUNHO');
  return s;
}
function patchOldTest(source, replacements) {
  let s = source;
  for (const [oldText, newText] of replacements) {
    if (s.includes(oldText)) s = replaceOne(s, oldText, newText, 'TESTE_HISTORICO');
  }
  return s;
}
const patches = new Map();
patches.set(required[0], patchShared(original.get(required[0])));
patches.set(required[1], patchService(original.get(required[1])));
patches.set(required[2], patchClient(original.get(required[2])));
if (original.has(optional[0])) patches.set(optional[0], patchOldTest(original.get(optional[0]), [
  ['pendenciasContratantesFracionada\\(contractorCnpj, ciot\\.cnpjsCargaFracionada\\)', 'pendenciasContratantesFracionada\\(contractorCnpj, adicionaisValidos\\.join\\(","\\)\\)'],
]));
if (original.has(optional[1])) patches.set(optional[1], patchOldTest(original.get(optional[1]), [
  ['ContratantesCargFrac:\\s*documentosUnicos\\(ciot\\.cnpjsCargaFracionada\\)', 'ContratantesCargFrac:\\s*adicionaisValidos'],
  ['pendenciasContratantesFracionada\\(contractorCnpj,\\s*ciot\\.cnpjsCargaFracionada\\)', 'pendenciasContratantesFracionada\\(contractorCnpj,\\s*adicionaisValidos\\.join\\(","\\)\\)'],
]));
const changed = [...patches.entries()].filter(([name, updated]) => updated !== original.get(name));
const backup = path.join(project, '_backups-radasa', `ciot-b119-rs-${new Date().toISOString().replace(/[:.]/g, '-')}`);
if (changed.length) {
  fs.mkdirSync(backup, { recursive: true });
  for (const [name,] of changed) {
    const target = path.join(backup, ...name.split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, original.get(name), 'utf8');
  }
}
function executeTests() {
  const args = ['--experimental-strip-types', '--test', '--test-reporter=tap', path.join(pkg, 'tests', 'ciot-b119-payload-final.test.mjs')];
  for (const name of optional) if (original.has(name)) args.push(file(name));
  const result = spawnSync(process.execPath, args, { cwd: project, env: {...process.env, RADASA_TEST_ROOT: project}, encoding:'utf8', maxBuffer:16 * 1024 * 1024 });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  console.log(output);
  if (result.error || result.status !== 0 || /(?:^|\n)not ok\s/m.test(output)) throw new Error(`TESTES_REPROVADOS_EXIT_${result.status}`);
  const m = output.match(/# tests (\d+)[\s\S]*?# pass (\d+)[\s\S]*?# fail (\d+)/);
  if (!m || Number(m[1]) !== Number(m[2]) || Number(m[3]) !== 0) throw new Error('RESUMO_TESTES_INCONSISTENTE');
  console.log(`RADASA_CIOT_B119_TESTES=${m[2]}/${m[1]};FALHAS=${m[3]}`);
}
try {
  for (const [name, updated] of changed) fs.writeFileSync(file(name), updated, 'utf8');
  executeTests();
  console.log(`RADASA_CIOT_B119=${changed.length ? 'INSTALADO' : 'JA_INSTALADO'}`);
  if (changed.length) console.log(`RADASA_BACKUP=${backup}`);
  console.log('ANTT=NAO_ACESSADA');
  console.log('NEON=NAO_ACESSADO');
  console.log('CLOUDFLARE=NAO_ALTERADA');
} catch(error) {
  for (const [name] of changed) fs.writeFileSync(file(name), original.get(name), 'utf8');
  console.error('RADASA_CIOT_B119=REVERTIDO');
  throw error;
}
