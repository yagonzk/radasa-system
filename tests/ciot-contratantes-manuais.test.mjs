import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.RADASA_TEST_ROOT || process.cwd();
const client = fs.readFileSync(path.join(root, 'client/src/pages/CiotGerar.tsx'), 'utf8');
const service = fs.readFileSync(path.join(root, 'server/services/antt-ciot.service.ts'), 'utf8');
const shared = fs.readFileSync(path.join(root, 'shared/ciot-fracionada.ts'), 'utf8');
const imported = client.split('const importFiles = async')[1]?.split('const removeCte =')[0];
const removed = client.split('const removeCte =')[1]?.split('const goNext =')[0];

test('importação sugere tomador apenas se principal estiver vazio', () => {
  assert.match(imported, /reconciliarContratantesCte\(ctes, current\.ctes, current\)/);
  assert.match(imported, /contratanteCnpj:\s*sugestaoXml\.contratanteCnpj/);
});

test('a importação preserva dados manuais e filtra principal nos adicionais', () => {
  assert.match(imported, /tipoOperacao:\s*sugestaoXml\.tipoOperacao/);
  assert.match(imported, /cnpjsCargaFracionada:\s*sugestaoXml\.cnpjsCargaFracionada/);
});

test('remoção de CT-e reconcilia sugestões, preservando adicionais manuais', () => {
  assert.ok(removed);
  assert.match(removed, /reconciliarContratantesCte\(ctes, current\.ctes, current\)/);
  assert.match(removed, /cnpjsCargaFracionada:\s*sugestaoXml\.cnpjsCargaFracionada/);
});

test('o envio à ANTT usa o principal persistido no CIOT, nunca o tomador/remetente do XML como fallback', () => {
  assert.match(service, /const contractorCnpj\s*=\s*digits\(ciot\.contratanteCnpj\);/);
  assert.match(service, /CpfCnpjContratante:\s*contractorCnpj/);
  assert.match(service, /ContratantesCargFrac:\s*contratantesFracionada/);
});

test('continuam obrigatórios o contratante principal, os adicionais e a regra B119', () => {
  assert.match(client, /pendenciasContratantesFracionada\(\s*form\.contratanteCnpj/);
  assert.match(service, /pendenciasContratantesFracionada\(\s*contractorCnpj,\s*ciot\.cnpjsCargaFracionada,?\s*\)/);
  assert.match(shared, /filter\(\(doc\) => doc !== principal\)/);
  assert.match(shared, /outros\.length === 0/);
});

test('XML continua importando CT-es e valores, sem perder a função de importar', () => {
  assert.match(imported, /\/cte\/interpretar/);
  assert.match(imported, /\.\.\.current\.ctes,\s*\.\.\.novosCtes/);
  assert.match(imported, /pesoKg:\s*decimalInput\(resumo\.pesoKg\)/);
  assert.match(imported, /valorFrete:\s*decimalInput\(resumo\.valorFrete\)/);
});

test('a tela solicita conferência manual dos tomadores sugeridos pelo XML', () => {
  assert.match(client, /O XML sugere tomadores distintos/i);
});
