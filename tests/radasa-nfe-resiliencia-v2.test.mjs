import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=process.env.RADASA_TEST_ROOT ?? process.cwd();
const src=(p)=>fs.readFileSync(path.join(root,p),'utf8');

test('app aplica limite finito na API, mantendo login fora da fila de tarefas pesadas',()=>{
  const app=src('server/app.ts');
  assert.match(app,/RADASA_NFE_RESILIENCIA_V2/);
  assert.match(app,/createApiOverloadGate\(\{/);
  assert.match(app,/maxQueue: 24/);
  assert.match(app,/req\.path === "\/auth\/login"/);
  assert.match(src('server/routes/auth.routes.ts'),/authRoutes\.post\("\/login", authRateLimit/);
});
test('importacao tem fila menor e original gate de gravacoes permanece',()=>{
  const app=src('server/app.ts');
  assert.match(app,/maxActive: 1,[\s\S]*?notas-fiscais/);
  const n=[...app.matchAll(/createMutationConcurrencyGate\(\{/g)].length;
  assert.ok(n>=2);
});
test('frontend importa em lotes de cinco, sem importacoes concorrentes na mesma tela',()=>{
  const rom=src('client/src/pages/Romaneios.tsx');
  assert.match(rom,/const nfImportingRef = useRef\(false\)/);
  assert.match(rom,/nfImportingRef\.current = true/);
  assert.match(rom,/const NF_BATCH_SIZE = 5/);
  assert.match(rom,/offset \+= NF_BATCH_SIZE/);
});
test('falha ambigua de upload interrompe sem reenvio automatico',()=>{
  const rom=src('client/src/pages/Romaneios.tsx');
  assert.match(rom,/interrompida = true/);
  assert.match(rom,/Verifique as notas vinculadas antes de reenviar/);
});
test('fila nao grava banco nem fica ilimitada',()=>{
  const mod=src('server/middlewares/api-overload-gate.ts');
  assert.match(mod,/queue\.length >= maxQueue/);
  assert.match(mod,/res\.once\("close",/);
  assert.doesNotMatch(mod,/prisma\.|DATABASE_URL|\$connect/);
});
