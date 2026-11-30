import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.env.RADASA_TEST_ROOT || process.cwd();
const sharedPath = path.join(root, 'shared/ciot-fracionada.ts');
const service = fs.readFileSync(path.join(root, 'server/services/antt-ciot.service.ts'), 'utf8');
const client = fs.readFileSync(path.join(root, 'client/src/pages/CiotGerar.tsx'), 'utf8');
const { contratantesAdicionaisValidos } = await import(pathToFileURL(sharedPath).href);

test('principal presente no rascunho legado nunca aparece no payload de adicionais', () => {
  assert.deepEqual(contratantesAdicionaisValidos('11.111.111/0001-11, 22.222.222/0001-22, 33.333.333/0001-33', '11111111000111'), ['22222222000122', '33333333000133']);
});
test('duplicatas de demais contratantes e formatos de CPF/CNPJ nao alteram a lista valida', () => {
  assert.deepEqual(contratantesAdicionaisValidos('22.222.222/0001-22,22222222000122, 11111111000111', '11.111.111/0001-11'), ['22222222000122']);
});
test('operacao sem outros contratantes nao pode ser enviada', () => {
  assert.deepEqual(contratantesAdicionaisValidos('11111111000111,11111111000111', '11111111000111'), []);
});
test('backend usa lista saneada na declaracao E na checagem da ANTT', () => {
  assert.match(service, /const adicionaisValidos\s*=\s*contratantesAdicionaisValidos\(ciot\.cnpjsCargaFracionada,\s*contractorCnpj\)/);
  assert.match(service, /ContratantesCargFrac:\s*adicionaisValidos/);
  assert.match(service, /pendenciasContratantesFracionada\(contractorCnpj,\s*adicionaisValidos\.join\(","\)\)/);
  assert.match(service, /if \(prepared\.missing\.length\)\s*throw new AppError/);
});
test('rascunhos anteriores sao limpos ao abrir, preservando entrada manual de CT-e', () => {
  assert.match(client, /cnpjsCargaFracionada:\s*contratantesAdicionaisValidos\(item\.cnpjsCargaFracionada\s*\?\?\s*"",\s*item\.contratanteCnpj\)\.join\(", "\)/);
  assert.match(client, /cnpjsCargaFracionada:\s*current\.cnpjsCargaFracionada/);
  assert.match(client, /contratanteCnpj:\s*current\.contratanteCnpj/);
});
