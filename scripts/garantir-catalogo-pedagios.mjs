import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = join(root, 'server', 'data', 'pedagios-nacional.generated.ts');
const generator = join(root, 'scripts', 'atualizar-pedagios-nacionais.mjs');

async function validCatalog() {
  try {
    const contents = await readFile(catalog, 'utf8');
    return contents.includes('export const GENERATED_TOLL_PLAZAS')
      && contents.includes('export const GENERATED_TOLL_META')
      && /["']id["']\s*:/.test(contents);
  } catch {
    return false;
  }
}

if (await validCatalog()) {
  console.log('[Pedágios] Catálogo nacional já disponível.');
} else {
  console.log('[Pedágios] Catálogo ausente ou inválido. Gerando com fontes ANTT/OSM...');
  const result = spawnSync(process.execPath, [generator], { cwd: root, stdio: 'inherit' });
  if (result.error || result.status !== 0 || !(await validCatalog())) {
    throw new Error('Não foi possível gerar um catálogo real de pedágios. Confira a conexão com ANTT/OSM; build e publicação bloqueados.');
  }
  console.log('[Pedágios] Catálogo válido gerado.');
}
