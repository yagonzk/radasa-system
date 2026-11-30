import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const bundle = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(bundle,'RADASA-ACERTO-300-AUTO-MANIFEST.json'),'utf8'));
const payload = path.join(bundle,'RADASA_ACERTO_300_AUTO_PAYLOAD');
const verify = process.argv.includes('--verificar');
const hash = filename => createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
const abort = reason => { throw new Error('RADASA_ACERTO_300_AUTO_NAO_INSTALADO: '+reason); };
const pkgPath = path.join(root,'package.json');
if(!fs.existsSync(pkgPath) || JSON.parse(fs.readFileSync(pkgPath,'utf8')).name !== 'radasa-system') abort('Execute na raiz correta do Radasa.');
if(!Array.isArray(manifest.files) || manifest.files.length!==3) abort('Manifesto inesperado.');
const changes=[];
for(const entry of manifest.files){
  if(entry.path.split('/').some(segment=>!segment || segment==='.' || segment==='..')) abort('Caminho inseguro.');
  const target=path.join(root,...entry.path.split('/'));
  const source=path.join(payload,...entry.path.split('/'));
  if(!fs.existsSync(source) || hash(source)!==entry.newSha256) abort('ZIP incompleto ou adulterado: '+entry.path);
  const existing=fs.existsSync(target)?hash(target):null;
  if(existing===entry.newSha256) continue;
  if(existing!==entry.oldSha256) abort('O arquivo '+entry.path+' mudou desde a ultima entrega. Nenhum arquivo alterado.');
  changes.push({entry,target,source,existing:existing!==null});
}
if(verify){
  console.log('RADASA_ACERTO_300_AUTO=VERSAO_COMPATIVEL');
  console.log('ARQUIVOS_A_ATUALIZAR='+changes.length);
  process.exit(0);
}
if(!changes.length){console.log('RADASA_ACERTO_300_AUTO=JA_INSTALADO');process.exit(0);}
const backup=path.join(root,'_backups-radasa','acerto-300-auto-'+new Date().toISOString().replace(/[.:]/g,'-'));
let written=[];
try{
  for(const item of changes){
    if(item.existing){
      const saved=path.join(backup,...item.entry.path.split('/'));
      fs.mkdirSync(path.dirname(saved),{recursive:true});
      fs.copyFileSync(item.target,saved);
    }
  }
  fs.mkdirSync(backup,{recursive:true});
  fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(changes.map(({entry,existing})=>({path:entry.path,existing})),null,2));
  for(const item of changes){
    fs.mkdirSync(path.dirname(item.target),{recursive:true});
    fs.copyFileSync(item.source,item.target);
    written.push(item);
  }
  const tests=['tests/comissao-abertura-automatica-0110.test.mjs','tests/comissao-acerto-0110.test.mjs','tests/comissao-vigencia-0110-fontes-atuais.test.mjs'];
  for(const test of tests){if(!fs.existsSync(path.join(root,...test.split('/')))) abort('Teste obrigatorio ausente: '+test);}
  console.log('RODANDO_TESTES_COMISSAO...');
  const t=spawnSync(process.execPath,['--experimental-strip-types','--test',...tests],{cwd:root,stdio:'inherit',shell:false,timeout:120000});
  if(t.error || t.status!==0) abort('Testes nao passaram.');
  console.log('EXECUTANDO_PNPM_RUN_CHECK...');
  const windows=process.platform==='win32';
  const c=spawnSync(windows?'cmd.exe':'pnpm',windows?['/d','/s','/c','pnpm run check']:['run','check'],{cwd:root,stdio:'inherit',shell:false,timeout:240000});
  if(c.error || c.status!==0) abort('pnpm run check falhou.');
  console.log('RADASA_ACERTO_300_AUTO=INSTALADO_E_VERIFICADO');
  console.log('BACKUP='+backup);
  console.log('BANCO_NEON=NAO_ALTERADO');
} catch(error){
  for(const item of written.reverse()){
    const saved=path.join(backup,...item.entry.path.split('/'));
    if(item.existing && fs.existsSync(saved)) fs.copyFileSync(saved,item.target);
    else if(!item.existing && fs.existsSync(item.target)) fs.unlinkSync(item.target);
  }
  console.error('ARQUIVOS_REVERTIDOS_POR_FALHA');
  throw error;
}
