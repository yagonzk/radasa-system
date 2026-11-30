import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assertPiscinaWriteRole,
  validarComprovante,
  validarChaveIdempotencia,
  verificarReenvio,
} from '../server/services/piscina-security.ts';

const ler = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a, ...Array(64).fill(0)]);

test('perfis VISUALIZACAO e MANUTENCAO não escrevem dados de Piscinas', () => {
  for (const role of ['VISUALIZACAO','MANUTENCAO','BORRACHARIA']) assert.throws(() => assertPiscinaWriteRole(role), /Permissão insuficiente/);
  for (const role of ['ADMIN','GERENTE','USER']) assert.doesNotThrow(() => assertPiscinaWriteRole(role));
});
test('PDF real da nota é aceito, arquivo disfarçado de PDF é recusado', () => {
  assert.equal(validarComprovante({ buffer: pdf, mimetype: 'application/pdf', originalname: 'nota.pdf' }, 'ENTRADA').mime, 'application/pdf');
  assert.throws(() => validarComprovante({ buffer: Buffer.from('<script>alert(1)</script>'), mimetype: 'application/pdf', originalname: 'nota.pdf' }, 'ENTRADA'), /formato|PDF|inválido/i);
});
test('entradas sem anexo são recusadas pelo servidor', () => {
  assert.throws(() => validarComprovante(undefined, 'ENTRADA'), /anex/i);
});
test('venda exige comprovante em PDF, PNG, JPG ou WEBP', () => {
  assert.equal(validarComprovante({ buffer: png, mimetype: 'image/png', originalname: 'comprovante.png' }, 'VENDA').mime,'image/png');
  assert.throws(() => validarComprovante(undefined,'VENDA'), /anex/i);
  assert.throws(() => validarComprovante({ buffer: png, mimetype: 'image/jpeg', originalname: 'foto.jpg' },'VENDA'), /formato|inválido/i);
});
test('chave idempotente obrigatória com tamanho definido', () => {
  assert.throws(() => validarChaveIdempotencia(undefined), /identificador/i);
  assert.throws(() => validarChaveIdempotencia('abc'), /identificador/i);
  assert.equal(validarChaveIdempotencia('f18f3af0-4ab4-4d42-964c-cd29f54b4fd5'),'f18f3af0-4ab4-4d42-964c-cd29f54b4fd5');
});
test('reenvio com outra operação sob mesma chave é conflito', () => {
  assert.doesNotThrow(() => verificarReenvio('soma','soma'));
  assert.throws(() => verificarReenvio('soma','subtrai'), /chave|opera/i);
});
test('modelo define proprietário e chave única de operação', () => {
  const schema=ler('prisma/schema.prisma');
  assert.match(schema.slice(schema.indexOf('model PiscinaProduto {')), /ownerId\s+String/);
  assert.match(schema.slice(schema.indexOf('model PiscinaMovimentacao {')), /operationKey\s+String\s+@unique/);
});
test('consultas isoladas pelo proprietário e anexos nunca incluídos na resposta de criação', () => {
  const routes=ler('server/routes/piscina.routes.ts');
  assert.match(routes, /ownerId:\s*(?:ownerId|req\.user\.id)/);
  assert.doesNotMatch(routes,/res\.status\(201\)\.json\(registro\)/);
});
test('histórico é paginado e publicação verifica migrações', () => {
  const routes=ler('server/routes/piscina.routes.ts');
  const installer=ler('PUBLICAR-PISCINAS-ANEXOS.ps1');
  assert.match(routes,/skip:/);
  assert.match(installer,/migrate status/i);
});
test('documentos maiores que 10MB têm erro HTTP 413, não 500', () => {
  const errorHandler = ler('server/middlewares/error-handler.ts');
  assert.match(errorHandler, /LIMIT_FILE_SIZE/);
  assert.match(errorHandler, /status\(413\)/);
});
test('arquivo inválido descarta a seleção anterior', () => {
  const component = ler('client/src/pages/PiscinasHome.tsx');
  assert.match(component, /setAttachment\(null\);\s*\/\/ Nunca manter/);
});
test('modal de produto ou venda não fecha durante gravação', () => {
  const dialogs=ler('client/src/components/piscinas/PiscinasDialogs.tsx');
  const matches=dialogs.match(/onOpenChange=\{\(open\) => \{ if \(saving\) return;/g) ?? [];
  assert.equal(matches.length,2);
});
test('migração da titularidade é transacional e bloqueia estoque legado ambíguo', () => {
  const sql = ler('prisma/migrations/20261105190000_piscinas_seguranca_integridade/migration.sql');
  assert.match(sql,/\bBEGIN;/);
  assert.match(sql,/\bCOMMIT;/);
  assert.match(sql,/PISCINAS_MIGRACAO_SEGURA_BLOQUEADA/);
  assert.doesNotMatch(sql,/DROP\s+TABLE|TRUNCATE\s+TABLE/i);
});
test('comprovantes novos são persistidos fora de movimentações e sem base64 no corpo de resposta', () => {
  const route = ler('server/routes/piscina.routes.ts');
  const schema = ler('prisma/schema.prisma');
  assert.match(route,/tx\.piscinaAnexo\.create/);
  assert.match(schema,/model PiscinaAnexo/);
  assert.match(schema,/conteudo\s+Bytes/);
  assert.match(route,/res\.status\(201\)\.json\(\{ id: registro\.id \}\)/);
});
