/**
 * Radasa - Reconciliação seletiva de comissões Outubro/2026.
 * PREVIA (default): read-only.
 * APLICAR: explicit --aplicar --confirmar=APLICAR_OUTUBRO_2026, with audit file.
 * No schema changes. Does not touch fechamentos, payments, or Sept/older.
 */
import { config } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { destinarComissao, diaISO } from './reconciliar-comissoes-outubro-core.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const aplicar = args.has('--aplicar');
const confirmacao = args.has('--confirmar=APLICAR_OUTUBRO_2026');
if (aplicar && !confirmacao) {
  console.error('ALTERACAO_NAO_EXECUTADA: execute a previa e depois use --aplicar --confirmar=APLICAR_OUTUBRO_2026');
  process.exit(2);
}
if (!aplicar && [...args].some(x => x !== '--previa')) {
  console.error('Argumento desconhecido. Use --previa, ou --aplicar --confirmar=APLICAR_OUTUBRO_2026');
  process.exit(2);
}
if (aplicar && [...args].some(x => !['--aplicar','--confirmar=APLICAR_OUTUBRO_2026'].includes(x))) {
  console.error('Argumento desconhecido: alteracao nao executada.');
  process.exit(2);
}
const pkg = JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
if (pkg.name !== 'radasa-system') throw new Error('Execute somente na raiz do projeto Radasa.');
config({ path: path.join(raiz, '.env'), quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL nao configurada na pasta do projeto. Nada alterado.');
let destino;
try { const u = new URL(url); destino = `${u.hostname}/${u.pathname.replace(/^\//, '') || '(banco nao identificado)'}`; }
catch { throw new Error('DATABASE_URL invalida. Nada alterado.'); }
const janela = { gte: new Date('2026-10-01T00:00:00.000Z'), lt: new Date('2026-11-01T00:00:00.000Z') };
const pasta = path.join(raiz, '_backups-radasa', 'reconciliacao-comissoes-outubro-2026');
fs.mkdirSync(pasta,{recursive:true});
const carimbo = new Date().toISOString().replace(/[:.]/g,'-');
const arquivo = path.join(pasta, `${aplicar ? 'backup-aplicacao' : 'previa'}-${carimbo}.json`);
const prisma = new PrismaClient({
  adapter: new PrismaPg({connectionString:url,max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:3000}),
  log: ['error'],
});
const format = v => `${v.codigo || v.id} | ${diaISO(v.dataManifesto)} | ${v.cidadeEntrega}`;
try {
  console.log(`BANCO_ALVO=${destino}`);
  console.log(`MODO=${aplicar ? 'APLICAR (corrigira registros elegiveis)' : 'SOMENTE_LEITURA'}`);
  const [viagens, locais, fechamentos] = await Promise.all([
    prisma.viagem.findMany({
      where:{dataManifesto: janela, valorComissao:275},
      select:{id:true,codigo:true,motoristaId:true,cidadeEntrega:true,dataManifesto:true,valorComissao:true,editVersion:true},
      orderBy:[{dataManifesto:'asc'},{id:'asc'}],
    }),
    prisma.local.findMany({select:{cidade:true,uf:true,valorComissao:true,createdAt:true}}),
    prisma.fechamento.findMany({where:{dataFim:{gte:janela.gte},dataInicio:{lt:janela.lt}},select:{id:true,motoristaId:true,dataInicio:true,dataFim:true}}),
  ]);
  const analises = viagens.map(v => ({v, regra:destinarComissao(v,locais,fechamentos)}));
  const elegiveis = analises.filter(a => a.regra.atualizar);
  const omitidos = analises.filter(a => !a.regra.atualizar);
  const porMotivo = {};
  for (const a of omitidos) porMotivo[a.regra.motivo] = (porMotivo[a.regra.motivo] ?? 0) + 1;
  const relatorio = {
    geradoEm:new Date().toISOString(), bancoAlvo:destino, modo: aplicar?'APLICACAO':'SOMENTE_LEITURA',
    periodo:'01/10/2026 a 31/10/2026',
    viagensCom275:viagens.length,
    candidatas:elegiveis.map(({v})=>({id:v.id,codigo:v.codigo,dataManifesto:diaISO(v.dataManifesto),cidadeEntrega:v.cidadeEntrega,motoristaId:v.motoristaId,valorOriginal:Number(v.valorComissao),novoValor:300,editVersion:v.editVersion})),
    ignoradas:omitidos.map(({v,regra})=>({id:v.id,codigo:v.codigo,dataManifesto:diaISO(v.dataManifesto),cidadeEntrega:v.cidadeEntrega,motivo:regra.motivo})),
    resumoIgnoradas:porMotivo,
    resultado:[],
  };
  fs.writeFileSync(arquivo,JSON.stringify(relatorio,null,2),{encoding:'utf8',flag:'wx',mode:0o600});
  console.log(`VIAGENS_OUTUBRO_COM_275=${viagens.length}`);
  console.log(`ELEGIVEIS_PARA_300=${elegiveis.length}`);
  console.log(`PRESERVADAS_OU_PENDENTES_REVISAO=${omitidos.length}`);
  console.log(`IGNORADAS_POR_MOTIVO=${JSON.stringify(porMotivo)}`);
  for (const {v} of elegiveis.slice(0,30)) console.log(`ELEGIVEL: ${format(v)} | 275 -> 300`);
  if(elegiveis.length>30) console.log(`... mais ${elegiveis.length-30} no relatorio`);
  console.log(`RELATORIO=${arquivo}`);
  if (!aplicar) {
    console.log('PREVIA_CONCLUIDA_NENHUM_REGISTRO_ALTERADO');
    console.log('Para aplicar SOMENTE os registros elegiveis, revise a previa e execute:');
    console.log('node .\\scripts\\reconciliar-comissoes-outubro-2026.mjs --aplicar --confirmar=APLICAR_OUTUBRO_2026');
  } else {
    let atualizadas=0,ignoradasNaAplicacao=0;
    for (const {v} of elegiveis) {
      try {
        const estado = await prisma.$transaction(async tx => {
          const atual = await tx.viagem.findUnique({where:{id:v.id},select:{id:true,codigo:true,motoristaId:true,cidadeEntrega:true,dataManifesto:true,valorComissao:true,editVersion:true}});
          if (!atual || !diaISO(atual.dataManifesto).startsWith('2026-10')) return 'MUDOU_DATA';
          const periodos = await tx.fechamento.findMany({where:{motoristaId:atual.motoristaId,dataInicio:{lte:atual.dataManifesto},dataFim:{gte:atual.dataManifesto}},select:{id:true,motoristaId:true,dataInicio:true,dataFim:true}});
          const locaisAtuais = await tx.local.findMany({where:{cidade:{not:''}},select:{cidade:true,uf:true,valorComissao:true,createdAt:true}});
          const decisao=destinarComissao(atual,locaisAtuais,periodos);
          if (!decisao.atualizar) return `NAO_ELEGIVEL_${decisao.motivo}`;
          const resultado = await tx.viagem.updateMany({
            where:{id:atual.id,editVersion:atual.editVersion,valorComissao:275,dataManifesto:{gte:janela.gte,lt:janela.lt}},
            data:{valorComissao:300,editVersion:{increment:1}},
          });
          return resultado.count === 1 ? 'ATUALIZADA' : 'CONCORRENCIA';
        },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:15000});
        relatorio.resultado.push({id:v.id,codigo:v.codigo,estado});
        if(estado==='ATUALIZADA') atualizadas++; else ignoradasNaAplicacao++;
        console.log(`${estado}: ${format(v)}`);
      } catch(e) {
        relatorio.resultado.push({id:v.id,codigo:v.codigo,estado:'ERRO',erro:String(e?.code || e?.message || e).slice(0,200)});
        fs.writeFileSync(arquivo,JSON.stringify(relatorio,null,2));
        throw new Error('ERRO_NA_APLICACAO: processamento interrompido. Verifique o backup e as viagens ja atualizadas. '+String(e?.code||e?.message||e));
      }
      // Auditoria atualizada apos cada viagem: permite verificar mudancas parciais.
      fs.writeFileSync(arquivo,JSON.stringify(relatorio,null,2));
    }
    console.log(`CORRECAO_CONCLUIDA: ATUALIZADAS=${atualizadas} | IGNORADAS_DURANTE_APLICACAO=${ignoradasNaAplicacao}`);
    console.log('NAO ALTERADOS: periodos anteriores a outubro, holerites, Colniza, Para, valores personalizados.');
    console.log('Atualize o navegador para recarregar os custos e a visualizacao rapida.');
  }
} finally {
  await prisma.$disconnect();
}
