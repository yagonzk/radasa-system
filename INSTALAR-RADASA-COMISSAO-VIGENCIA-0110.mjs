import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root=process.cwd();
const patch=JSON.parse(fs.readFileSync(new URL('./PATCH-COMISSAO-0110.json',import.meta.url),'utf8'));
const fail=(message)=>{throw new Error(`RADASA_COMISSAO_0110_NAO_INSTALADA: ${message}`)};
if(!fs.existsSync(path.join(root,'package.json')) || !fs.existsSync(path.join(root,'prisma','schema.prisma')))
  fail('execute na raiz do projeto Radasa');
const safe=(relative)=>{
  if(typeof relative!=='string'||!relative||relative.includes('\\')||relative.includes('..')||relative.startsWith('/')) fail('caminho invalido');
  const absolute=path.resolve(root,relative);
  if(!absolute.startsWith(root+path.sep)) fail('caminho fora da raiz');
  return absolute;
};
const serverFile=safe('server/utils/comissao.ts');
const clientFile=safe('client/src/lib/comissao.ts');
if(!fs.existsSync(serverFile)) fail('arquivo base de comissoes nao encontrado');
const server=fs.readFileSync(serverFile,'utf8');
const client=fs.existsSync(clientFile)?fs.readFileSync(clientFile,'utf8'):'';
let mode;
if(server.includes('export const VIGENCIA_COMISSAO_OUTROS = "2026-10-26";') && client.includes('export const VIGENCIA_COMISSAO_OUTROS = "2026-10-26";')) mode='update';
else if(server.includes('export const VIGENCIA_COMISSAO_OUTROS = "2026-10-01";') && client.includes('export const VIGENCIA_COMISSAO_OUTROS = "2026-10-01";')) mode='installed';
else if(!server.includes('VIGENCIA_COMISSAO_OUTROS') && !client) mode='base';
else fail('versoes de regra de comissao incompatíveis ou parcialmente instaladas. Nenhum arquivo alterado');

function planEdits(edits){
  const grouped=new Map();
  for(const e of edits){
    const absolute=safe(e.path);
    if(!grouped.has(e.path)) grouped.set(e.path,{absolute,changes:[]});
    grouped.get(e.path).changes.push(e);
  }
  const result=[];
  for(const [relative,{absolute,changes}] of grouped){
    const exists=fs.existsSync(absolute);
    if(exists && !fs.statSync(absolute).isFile()) fail('nao e arquivo: '+relative);
    const original=exists?fs.readFileSync(absolute,'utf8'):null;
    let next=original;
    for(const e of changes){
      if(Object.hasOwn(e,'create')){
        if(next===null) next=e.create;
        else if(next!==e.create) fail('arquivo que deveria ser novo ja existe: '+relative);
      }else if(Object.hasOwn(e,'replace_full')){
        if(next!==e.previous) fail('arquivo de teste anterior difere: '+relative);
        next=e.replace_full;
      } else {
        if(next===null) fail('arquivo obrigatorio ausente: '+relative);
        const count=next.split(e.find).length-1;
        if(count!==(e.count??1)) fail(`trecho nao compativel: ${relative} (${count} encontrado)`);
        next=next.replaceAll(e.find,e.replace);
      }
    }
    result.push({relative,absolute,original,next});
  }
  return result;
}
const changes = mode==='installed' ? [] : planEdits(mode==='base' ? patch.base : patch.update);
if(process.argv.includes('--verificar')){
  console.log(`RADASA_COMISSAO_0110=COMPATIVEL (${mode})`);
  process.exit(0);
}
const run=(command,args)=>{
 const result=spawnSync(command,args,{cwd:root,stdio:'inherit',shell:false});
 if(result.error) throw result.error;
 if(result.status!==0) throw new Error(`${command} retornou ${result.status}`);
};
const checks=()=>{
 run(process.execPath,['--experimental-strip-types','--test','tests/test-comissao-outros-historico.mjs','tests/test-comissao-vigencia-0110.mjs']);
 if(process.platform==='win32') run('cmd.exe',['/d','/s','/c','pnpm run check']);
 else run('pnpm',['run','check']);
};
if(mode==='installed'){
 if(!fs.existsSync(safe('tests/test-comissao-vigencia-0110.mjs'))) fail('teste desta revisao ausente; versao instalada incompleta');
 checks();console.log('RADASA_COMISSAO_0110=JA_INSTALADA_VERIFICADA');process.exit(0);
}
const backupDir=path.join(root,'_backups-radasa','comissao-0110-'+new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(backupDir,{recursive:true});
fs.writeFileSync(path.join(backupDir,'manifesto.json'),JSON.stringify(changes.map(x=>({path:x.relative,existed:x.original!==null})),null,2));
for(const ch of changes){if(ch.original!==null){const p=path.join(backupDir,ch.relative);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,ch.original,'utf8');}}
let restored=true;
try{
  for(const ch of changes){fs.mkdirSync(path.dirname(ch.absolute),{recursive:true});fs.writeFileSync(ch.absolute,ch.next,'utf8');}
  checks();
  console.log('RADASA_COMISSAO_0110=INSTALADA_E_VERIFICADA');
  console.log('VIGENCIA=01/10/2026');
  console.log('NEON=SEM_ALTERACAO_DE_DADOS');
  console.log('BACKUP='+backupDir);
} catch(err){
  for(const ch of [...changes].reverse()){
    try {if(ch.original===null)fs.rmSync(ch.absolute,{force:true});else fs.writeFileSync(ch.absolute,ch.original,'utf8');}
    catch(e){restored=false;console.error('FALHA_AO_RESTAURAR:',ch.relative,e.message);}
  }
  console.error(restored?'RADASA_COMISSAO_0110=REVERTIDA_APOS_FALHA':'RADASA_COMISSAO_0110=RESTAURACAO_INCOMPLETA');
  console.error(err);
  process.exitCode=1;
}
