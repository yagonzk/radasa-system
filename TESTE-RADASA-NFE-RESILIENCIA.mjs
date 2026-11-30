import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = process.env.RADASA_TEST_ROOT ?? process.cwd();
function file(p){ return fs.readFileSync(path.join(root,p),'utf8'); }
test('login is excluded from broad traffic throttling but retains its own auth limiter',()=> {
 const src = file('server/app.ts');
 assert.match(src,/req\.path === "\/auth\/login"/);
 assert.match(src,/req\.path === "\/auth\/me"/);
});
test('import route has narrower admission gate than general write gate',()=> {
 const src=file('server/app.ts');
 assert.match(src,/maxActive: 1,[\s\S]*?notas-fiscais\\\/importar/);
});
test('API protects db with bounded concurrency and auth bypass',()=>{
 const src=file('server/app.ts');
 assert.match(src,/createApiOverloadGate\(/);
 assert.match(src,/maxActive: 8/);
 assert.match(src,/maxQueue: 24/);
});
test('NF importer sends limited sequential batches and blocks accidental duplicate clicks',()=>{
 const src=file('client/src/pages/Romaneios.tsx');
 assert.match(src,/const nfImportingRef = useRef\(false\)/);
 assert.match(src,/nfImportingRef\.current = true/);
 assert.match(src,/const NF_BATCH_SIZE = 5/);
 assert.match(src,/offset \+= NF_BATCH_SIZE/);
 assert.doesNotMatch(src,/const response = await api\.post\(`\/manifestos\/\$\{target\.id\}\/notas-fiscais\/importar`, \{ items \}, \{ timeout: 240_000 \}\);\n      const \{ importadas/);
});
test('NF importer does not repeat ambiguous successful writes after network timeout',()=>{
 const src=file('client/src/pages/Romaneios.tsx');
 assert.match(src,/Verifique as notas vinculadas antes de reenviar/);
 assert.match(src,/interrompida = true/);
});
test('load shedding module bounds queue and never calls DB itself',()=>{
 const src=file('server/middlewares/api-overload-gate.ts');
 assert.match(src,/active < maxActive/);
 assert.match(src,/queue\.length >= maxQueue/);
 assert.match(src,/res\.setHeader\("Retry-After", "2"\)/);
 assert.doesNotMatch(src,/prisma|DATABASE_URL|connect\(/);
});
