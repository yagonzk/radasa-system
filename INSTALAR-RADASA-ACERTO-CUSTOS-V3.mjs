import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const bundle = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(bundle,'RADASA-ACERTO-CUSTOS-V3-MANIFEST.json'),'utf8'));
const payload = path.join(bundle,'RADASA_ACERTO_CUSTOS_V3_PAYLOAD');
const verify = process.argv.includes('--verificar');
const sha = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const abort = reason => { throw new Error('RADASA_ACERTO_CUSTOS_V3_NAO_INSTALADO: '+reason); };
const pkg = path.join(root, 'package.json');
if (!fs.existsSync(pkg) || JSON.parse(fs.readFileSync(pkg,'utf8')).name !== 'radasa-system') abort('Execute na raiz do Radasa.');
if (manifest.files?.length !== 2) abort('Manifesto invalido.');
const changes = [];
for(const entry of manifest.files){
  const parts = entry.path.split('/');
  if(parts.some(p => !p || p === '..' || p === '.' || p.includes('\\'))) abort('Caminho inseguro.');
  const destination = path.join(root, ...parts);
  const source = path.join(payload, ...parts);
  if(!fs.existsSync(source) || sha(source) !== entry.newSha256) abort('Conteudo do ZIP incompleto: '+entry.path);
  const current = fs.existsSync(destination)?sha(destination):null;
  if(current === entry.newSha256) continue;
  if(current !== entry.oldSha256) abort('Arquivo diferente da versao esperada: '+entry.path+'. Nada alterado.');
  changes.push({entry,destination,source,existed:current!==null});
}
if(verify){
  console.log('RADASA_ACERTO_CUSTOS_V3=VERSAO_COMPATIVEL');
  console.log('ARQUIVOS_A_ATUALIZAR='+changes.length);
  process.exit(0);
}
if(!changes.length){
  console.log('RADASA_ACERTO_CUSTOS_V3=JA_INSTALADO');
  process.exit(0);
}
const backup=path.join(root,'_backups-radasa','acerto-custos-v3-'+new Date().toISOString().replace(/[.:]/g,'-'));
let written=[];
try{
  fs.mkdirSync(backup,{recursive:true});
  for(const item of changes){
    if(item.existed){
      const dst = path.join(backup,...item.entry.path.split('/'));
      fs.mkdirSync(path.dirname(dst),{recursive:true});
      fs.copyFileSync(item.destination,dst);
    }
  }
  fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(changes.map(({entry,existed})=>({path:entry.path,existed})),null,2));
  for(const item of changes){
    fs.mkdirSync(path.dirname(item.destination),{recursive:true});
    fs.copyFileSync(item.source,item.destination);
    written.push(item);
  }
  const tests=spawnSync(process.execPath,['--test','tests/comissao-custos-pos-salvamento.test.mjs'],{cwd:root,stdio:'inherit',shell:false,timeout:90000});
  if(tests.error || tests.status!==0) abort('Teste da atualizacao da listagem falhou.');
  const win=process.platform==='win32';
  const check=spawnSync(win?'cmd.exe':'pnpm',win?['/d','/s','/c','pnpm run check']:['run','check'],{cwd:root,stdio:'inherit',shell:false,timeout:240000});
  if(check.error || check.status!==0) abort('pnpm run check falhou.');
  console.log('RADASA_ACERTO_CUSTOS_V3=INSTALADO_E_VERIFICADO');
  console.log('BACKUP='+backup);
  console.log('BANCO_NEON=NAO_ALTERADO');
}catch(error){
  for(const item of written.reverse()){
    const saved = path.join(backup,...item.entry.path.split('/'));
    if(item.existed && fs.existsSync(saved)) fs.copyFileSync(saved,item.destination);
    else if(!item.existed && fs.existsSync(item.destination)) fs.unlinkSync(item.destination);
  }
  console.error('ARQUIVOS_REVERTIDOS_POR_FALHA');
  throw error;
}
