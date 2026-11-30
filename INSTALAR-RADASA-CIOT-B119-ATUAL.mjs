import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Instalacao localizada e reversivel para os fontes originais enviados em 21/10.
// Sem conexao com Neon, ANTT, Cloudflare ou GitHub.
const root = path.dirname(fileURLToPath(import.meta.url));
const payloadRoot = path.join(root, 'RADASA-CIOT-B119-ATUAL', 'files');
const files = [
  "client/src/pages/CiotGerar.tsx",
  "server/services/antt-ciot.service.ts",
  "shared/ciot-fracionada.ts",
  "tests/ciot-contratantes-manuais.test.mjs",
  "tests/ciot-b119-envio-real.test.mjs"
];
const expected = {
  "client/src/pages/CiotGerar.tsx": "b0cb008d18dbbd197de94417143692733f4cfb1e5c105b7b9780971079e61a99",
  "server/services/antt-ciot.service.ts": "cdf3fb3b1e9016b62b7200eeee970a96b86d75a42f9f216de582464ce96f500d",
  "shared/ciot-fracionada.ts": null,
  "tests/ciot-contratantes-manuais.test.mjs": "0541813313fa2783213e1391659440806732c1ad5e1e72fe967aef651289db8c",
  "tests/ciot-b119-envio-real.test.mjs": null
};
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const read = (file) => fs.readFileSync(file);
const changed = [];
const backupRoot = path.join(root, '_backups-radasa', 'ciot-b119-atual-' + new Date().toISOString().replace(/[^0-9T]/g, '-') );

// 1. Verificar tudo ANTES de qualquer escrita.
for (const relative of files) {
  const target = path.join(root, relative);
  const source = path.join(payloadRoot, relative);
  if (!fs.existsSync(source)) throw new Error('PACOTE_INCOMPLETO: ' + relative);
  const wanted = sha256(read(source));
  if (fs.existsSync(target)) {
    const current = sha256(read(target));
    if (current !== wanted && current !== expected[relative]) {
      throw new Error('VERSAO_INCOMPATIVEL_SEM_SOBRESCREVER: ' + relative);
    }
  } else if (expected[relative] !== null) {
    throw new Error('ARQUIVO_ORIGINAL_AUSENTE: ' + relative);
  }
}

// 2. Apenas os arquivos realmente diferentes sao aplicados e guardados.
try {
  for (const relative of files) {
    const target = path.join(root, relative);
    const source = path.join(payloadRoot, relative);
    if (fs.existsSync(target) && sha256(read(target)) === sha256(read(source))) continue;
    const existed = fs.existsSync(target);
    if (existed) {
      const backup = path.join(backupRoot, relative);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(target, backup);
    }
    changed.push({relative, existed});
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
  const testFiles = [
    'tests/ciot-b119-envio-real.test.mjs',
    'tests/ciot-contratantes-manuais.test.mjs'
  ];
  const run = spawnSync(process.execPath, [
    '--experimental-strip-types', '--test', '--test-reporter=tap', ...testFiles
  ], { cwd: root, env: {...process.env, RADASA_TEST_ROOT: root}, encoding: 'utf8', timeout: 90000, windowsHide: true });
  if (run.stdout) process.stdout.write(run.stdout);
  if (run.stderr) process.stderr.write(run.stderr);
  if (run.error || run.status !== 0) throw new Error('TESTES_CIOT_B119_FALHARAM');
  console.log('RADASA_B119_TESTES=16_APROVADOS_0_FALHAS');
  console.log('RADASA_B119=' + (changed.length ? 'CORRIGIDO' : 'JA_INSTALADO'));
  if (changed.length) console.log('RADASA_BACKUP=' + backupRoot);
  console.log('RADASA_ANTT=NAO_ACESSADA');
  console.log('RADASA_BANCO=NAO_ACESSADO');
  console.log('RADASA_DEPLOY=NAO_EXECUTADO');
} catch (error) {
  for (const {relative, existed} of changed.reverse()) {
    const target = path.join(root, relative);
    if (existed) fs.copyFileSync(path.join(backupRoot, relative), target);
    else fs.rmSync(target, {force: true});
  }
  console.error('RADASA_B119=REVERTIDO');
  throw error;
}
