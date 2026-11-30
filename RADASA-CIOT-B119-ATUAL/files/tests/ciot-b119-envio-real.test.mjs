import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.env.RADASA_TEST_ROOT || process.cwd();
const client = fs.readFileSync(path.join(root, 'client/src/pages/CiotGerar.tsx'), 'utf8');
const service = fs.readFileSync(path.join(root, 'server/services/antt-ciot.service.ts'), 'utf8');
const helperPath = path.join(root, 'shared/ciot-fracionada.ts');
const helper = fs.existsSync(helperPath) ? await import(pathToFileURL(helperPath).href) : null;

test('helper de segurança existe para uso no cliente e servidor', () => {
  assert.ok(helper, 'shared/ciot-fracionada.ts ausente');
});
test('B119: rascunho antigo remove principal e preserva adicionais distintos', () => {
  assert.ok(helper);
  assert.deepEqual(helper.contratantesAdicionaisValidos('11.111.111/0001-11, 22.222.222/0001-22, 11.111.111/0001-11, 33.333.333/0001-33', '11111111000111'), ['22222222000122','33333333000133']);
});
test('B119: não inventa novos contratantes e exige ao menos um adicional', () => {
  assert.ok(helper);
  assert.deepEqual(helper.contratantesAdicionaisValidos('11.111.111/0001-11', '11111111000111'), []);
  assert.match(helper.pendenciasContratantesFracionada('11111111000111', '11111111000111').join(' '), /outro contratante/i);
});
test('B119: rejeita documentos adicionais incompletos', () => {
  assert.ok(helper);
  assert.match(helper.pendenciasContratantesFracionada('11111111000111', '22.222').join(' '), /11 ou 14/);
});
test('B119: aceita CPF/CNPJ com separador de linha e não duplica', () => {
  assert.ok(helper);
  assert.deepEqual(helper.contratantesAdicionaisValidos('22222222000122;\n33333333000133, 22222222000122', '11111111000111'), ['22222222000122','33333333000133']);
});
test('cliente não importa contratantes nem tipo de operação dos CT-es', () => {
  const imported = client.split('const importFiles = async')[1]?.split('const removeCte =')[0];
  const removed = client.split('const removeCte =')[1]?.split('const goNext =')[0];
  for (const source of [imported,removed]) {
    assert.ok(source);
    assert.match(source, /tipoOperacao:\s*current\.tipoOperacao/);
    assert.match(source, /cnpjsCargaFracionada:\s*current\.cnpjsCargaFracionada/);
    assert.doesNotMatch(source,/cnpjsCargaFracionada:[\s\S]*?resumo\.cnpjs/);
  }
  assert.match(imported, /contratanteCnpj:\s*current\.contratanteCnpj/);
  assert.match(imported, /contratanteRazaoSocial:\s*current\.contratanteRazaoSocial/);
});
test('frontend remove duplicidade em rascunho legado e em gravação', () => {
  assert.match(client, /contratantesAdicionaisValidos\(item\.cnpjsCargaFracionada[^\n]*item\.contratanteCnpj\)/);
  assert.match(client, /contratantesAdicionaisValidos\(form\.cnpjsCargaFracionada[^\n]*form\.contratanteCnpj\)/);
});
test('backend nunca usa tomador/remetente do XML como principal', () => {
  assert.match(service, /const contractorCnpj\s*=\s*digits\(ciot\.contratanteCnpj\);/);
  assert.doesNotMatch(service, /firstUseful\(ciot\.contratanteCnpj/);
});
test('backend monta payload final filtrado e bloqueia fracionada sem adicional', () => {
  assert.match(service,/const contratantesFracionada\s*=\s*contratantesAdicionaisValidos\(/);
  assert.match(service,/ContratantesCargFrac:\s*contratantesFracionada/);
  assert.match(service,/missing\.push\(\.\.\.pendenciasContratantesFracionada\(/);
  assert.match(service,/if \(prepared\.missing\.length\)[\s\S]*?throw new AppError\(/);
});
