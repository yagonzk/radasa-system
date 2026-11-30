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

test('a importação dos CT-es não preenche o contratante principal a partir do XML', () => {
  assert.ok(imported, 'função de importação do XML deve existir');
  assert.match(imported, /contratanteRazaoSocial:\s*current\.contratanteRazaoSocial/);
  assert.match(imported, /contratanteCnpj:\s*current\.contratanteCnpj/);
  assert.doesNotMatch(imported, /const contratantePrincipal\s*=|const cteContratantePrincipal\s*=/);
});

test('a importação preserva a escolha manual de carga fracionada e os demais contratantes', () => {
  assert.match(imported, /tipoOperacao:\s*current\.tipoOperacao/);
  assert.match(imported, /cnpjsCargaFracionada:\s*current\.cnpjsCargaFracionada/);
  assert.doesNotMatch(imported, /outrosContratantesFracionada\s*\(/);
});

test('remover CT-e não substitui nem apaga os contratantes informados', () => {
  assert.ok(removed, 'função de remover CT-e deve existir');
  assert.match(removed, /tipoOperacao:\s*current\.tipoOperacao/);
  assert.match(removed, /cnpjsCargaFracionada:\s*current\.cnpjsCargaFracionada/);
  assert.doesNotMatch(removed, /outrosContratantesFracionada\s*\(/);
});

test('o envio à ANTT usa o principal persistido no CIOT, nunca o tomador/remetente do XML como fallback', () => {
  assert.match(service, /const contractorCnpj\s*=\s*digits\(ciot\.contratanteCnpj\);/);
  assert.match(service, /CpfCnpjContratante:\s*contractorCnpj/);
  assert.match(service, /ContratantesCargFrac:\s*documentosUnicos\(ciot\.cnpjsCargaFracionada\)/);
});

test('continuam obrigatórios o contratante principal, os adicionais e a regra B119', () => {
  assert.match(client, /pendenciasContratantesFracionada\(\s*form\.contratanteCnpj/);
  assert.match(service, /pendenciasContratantesFracionada\(contractorCnpj,\s*ciot\.cnpjsCargaFracionada\)/);
  assert.match(shared, /outros\.includes\(principal\)/);
  assert.match(shared, /outros\.length === 0/);
});

test('XML continua importando CT-es e valores, sem perder a função de importar', () => {
  assert.match(imported, /\/cte\/interpretar/);
  assert.match(imported, /\.\.\.current\.ctes,\s*\.\.\.novosCtes/);
  assert.match(imported, /pesoKg:\s*decimalInput\(resumo\.pesoKg\)/);
  assert.match(imported, /valorFrete:\s*decimalInput\(resumo\.valorFrete\)/);
});

test('instruções da tela informam que contratantes devem ser digitados manualmente', () => {
  assert.match(client, /contratantes devem ser informados manualmente/i);
});
