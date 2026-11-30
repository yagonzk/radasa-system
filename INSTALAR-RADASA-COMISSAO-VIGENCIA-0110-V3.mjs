import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const patch = JSON.parse(fs.readFileSync(new URL('./PATCH-COMISSAO-0110.json',import.meta.url),'utf8'));
const fail = (message) => { throw new Error(`RADASA_COMISSAO_0110_V3_NAO_INSTALADA: ${message}`); };
const safe = (relative) => {
  if(typeof relative !== 'string' || !relative || relative.includes('\\') || relative.includes('..') || relative.startsWith('/')) fail('caminho invalido');
  const resolved=path.resolve(root, relative);
  if(!resolved.startsWith(root+path.sep)) fail('caminho fora do projeto');
  return resolved;
};
if(!fs.existsSync(path.join(root,'package.json')) || !fs.existsSync(path.join(root,'prisma','schema.prisma'))) fail('execute na pasta raiz do Radasa');
function current(relative) {
  const p=safe(relative);
  if(fs.existsSync(p) && !fs.statSync(p).isFile()) fail(`nao e arquivo: ${relative}`);
  return fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;
}
const server=current('server/utils/comissao.ts');
const client=current('client/src/lib/comissao.ts');
if(server===null) fail('server/utils/comissao.ts ausente');
const dateReg=/export\s+const\s+VIGENCIA_COMISSAO_OUTROS\s*=\s*["'](\d{4}-\d{2}-\d{2})["']\s*;/g;
function findDate(text) {
  const a=[...(text??'').matchAll(dateReg)].map(x=>x[1]);
  return a.length===0 ? null : a.length===1 ? a[0] : 'DUPLICADO';
}
const sDate=findDate(server), cDate=findDate(client);
let mode;
if(sDate===null && cDate===null && client===null) mode='base';
else if(sDate==='2026-10-26' && cDate==='2026-10-26') mode='update';
else if(sDate==='2026-10-01' && cDate==='2026-10-01') mode='installed';
else fail(`versoes divergentes da regra; servidor=${sDate??'sem-regra'}, interface=${cDate??'sem-regra'}. Nenhum arquivo alterado`);

function adaptServerBase(original) {
  if(original.includes('dataComissaoAnteriorAoReajuste') || original.includes('dataReferencia?:')) fail('server/utils/comissao.ts parcialmente alterado. Nao sobrescrito');
  const header=/export\s+function\s+valorComissaoPorDestino\s*\(\s*input\s*:\s*\{\s*[\s\S]*?\}\s*\)\s*\{/g;
  const matches=[...original.matchAll(header)];
  if(matches.length!==1 || !matches[0][0].includes('cidade: unknown') || !matches[0][0].includes('valorLegado?: unknown')) fail('assinatura de comissao diferente da versao conhecida');
  const tail=/\breturn\s+275\s*;\s*\}\s*$/;
  if(!tail.test(original) || !original.includes('if (cidade === "COLNIZA") return 350;') || !original.includes('if (uf === "PA") return 300;')) fail('estrutura da tabela de comissao divergente. Nao sobrescrito');
  const beforeSignature=patch.base.find(e=>e.path==='server/utils/comissao.ts' && e.find.startsWith('export function'));
  const prefix=beforeSignature.replace.slice(0,beforeSignature.replace.indexOf('export function valorComissaoPorDestino'));
  let result=original.replace(header, m=>m.replace(/\}\s*\)\s*\{$/, '  dataReferencia?: unknown;\n}) {'));
  if(result===original) fail('nao foi possivel adicionar dataReferencia com seguranca');
  result=result.replace(tail,'return dataComissaoAnteriorAoReajuste(input.dataReferencia) ? 275 : 300;\n}');
  if(!result.includes('dataReferencia?: unknown;')) fail('dataReferencia nao foi inserida');
  result=prefix+'\n'+result;
  result=result.replace(/\/\/ 3\) Demais destinos: R\$ 275,00[^\n]*/,'// 3) Demais destinos: R$ 275,00 antes de 01/10/2026; R$ 300,00 a partir desta data.');
  return result;
}
function adaptServerUpdate(original) {
  if(findDate(original)!=='2026-10-26' || !original.includes('dataComissaoAnteriorAoReajuste(input.dataReferencia) ? 275 : 300')) fail('regra do servidor nao reconhecida; nenhuma alteracao');
  let changed=original.replace(/(export\s+const\s+VIGENCIA_COMISSAO_OUTROS\s*=\s*["'])2026-10-26(["']\s*;)/,(m,a,b)=>a+'2026-10-01'+b);
  changed=changed.replaceAll('26/10/2026','01/10/2026');
  if(findDate(changed)!=='2026-10-01') fail('vigencia nao atualizada');
  return changed;
}
function calcOther(relative,changes,original) {
  let next=original;
  for(const e of changes){
    if(Object.hasOwn(e,'create')){
      if(next===null) next=e.create;
      else if(next!==e.create) fail(`arquivo a criar ja existe e difere: ${relative}`);
    } else if(Object.hasOwn(e,'replace_full')) {
      if(next===e.previous) next=e.replace_full;
      else if(next===e.replace_full) {/* ja atualizado */}
      else fail(`teste personalizado: ${relative}; nenhuma alteracao`);
    } else {
      if(next===null) fail(`arquivo ausente: ${relative}`);
      const count=next.split(e.find).length-1;
      const wanted=e.count??1;
      if(count===wanted) next=next.replaceAll(e.find,e.replace);
      else if(next.includes(e.replace) && (count===0 || count!==wanted)) {/* alteracao ja presente */}
      else if(mode==='update' && [
        'client/src/components/cadastros/LocaisTab.tsx',
        'client/src/components/fechamentos/FechamentoForm.tsx',
      ].includes(relative) && e.find==='26/10/2026' && count===0) {/* texto explicativo customizado; sem mudar calculo */}
      else fail(`trecho incompativel em ${relative}: esperado ${wanted}, encontrado ${count}. Nada foi alterado`);
    }
  }
  return next;
}
let groups=new Map();
if(mode!=='installed') {
 for(const e of (mode==='base'?patch.base:patch.update)) {
  safe(e.path);
  if(!groups.has(e.path))groups.set(e.path,[]);
  groups.get(e.path).push(e);
 }
}
const plans=[];
for(const [relative,changes] of groups){
 const before=current(relative);
 let after;
 if(relative==='server/utils/comissao.ts') after=mode==='base'?adaptServerBase(before):adaptServerUpdate(before);
 else after=calcOther(relative,changes,before);
 plans.push({relative,absolute:safe(relative),before,after});
}
if(process.argv.includes('--verificar')) {console.log(`RADASA_COMISSAO_0110_V3=COMPATIVEL (${mode}); ARQUIVOS=${plans.filter(x=>x.before!==x.after).length}`); process.exit(0);}
function run(command,args){
 const result=spawnSync(command,args,{cwd:root,stdio:'inherit',shell:false});
 if(result.error) throw result.error;
 if(result.status!==0)throw new Error(`${command} retornou ${result.status}`);
}
function checks(){
 run(process.execPath,['--experimental-strip-types','--test','tests/test-comissao-outros-historico.mjs','tests/test-comissao-vigencia-0110.mjs']);
 if(process.platform==='win32')run('cmd.exe',['/d','/s','/c','pnpm run check']);
 else run('pnpm',['run','check']);
}
if(mode==='installed') {
 if(!fs.existsSync(safe('tests/test-comissao-vigencia-0110.mjs'))) fail('teste da revisao 01/10 ausente; atualizacao parcial');
 checks(); console.log('RADASA_COMISSAO_0110_V3=JA_INSTALADA_VERIFICADA'); process.exit(0);
}
const changed=plans.filter(x=>x.before!==x.after);
const backupDir=path.join(root,'_backups-radasa','comissao-0110-v3-'+new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(backupDir,{recursive:true});
fs.writeFileSync(path.join(backupDir,'manifesto.json'),JSON.stringify(changed.map(x=>({path:x.relative,existed:x.before!==null})),null,2));
for(const p of changed) if(p.before!==null) {
 const dest=path.join(backupDir,p.relative); fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.writeFileSync(dest,p.before,'utf8');
}
let started=false;
try{
 started=true;
 for(const p of changed){fs.mkdirSync(path.dirname(p.absolute),{recursive:true});fs.writeFileSync(p.absolute,p.after,'utf8');}
 checks();
 console.log('RADASA_COMISSAO_0110_V3=INSTALADA_E_VERIFICADA');
 console.log('VIGENCIA=01/10/2026; SEM_ATUALIZACAO_BANCO');
 console.log('BACKUP='+backupDir);
} catch(err){
 if(started){let ok=true;
 for(const p of [...changed].reverse())try{if(p.before===null)fs.rmSync(p.absolute,{force:true});else fs.writeFileSync(p.absolute,p.before,'utf8');}catch(e){ok=false;console.error('FALHA_RESTAURACAO',p.relative,e.message);}
 console.error(ok?'RADASA_COMISSAO_0110_V3=REVERTIDA_APOS_FALHA':'RADASA_COMISSAO_0110_V3=RESTAURACAO_INCOMPLETA');}
 console.error(err);process.exitCode=1;
}
