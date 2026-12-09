import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const path = 'prisma/schema.prisma';
try {
  for (const file of ['client/src/pages/ICMS.tsx','server/routes/icms.routes.ts','shared/icms-comprovante.ts','prisma/migrations/20261209150000_add_icms_comprovante/migration.sql']) {
    if(!existsSync(file)) throw new Error(`Arquivo ausente: ${file}. Extraia o ZIP na raiz do Radasa.`);
  }
  const original=readFileSync(path,'utf8');
  const match=original.match(/^model IcmsGuia\s*\{[\s\S]*?^\}/m);
  if(!match) throw new Error('O modelo IcmsGuia não existe. Instale primeiro o patch ICMS original.');
  const model=match[0];
  const fields=[['comprovanteNome','String?'],['comprovantePdfUrl','String? @db.Text'],['comprovanteEm','DateTime?']];
  const missing=fields.filter(([name])=>!new RegExp(`^\\s*${name}\\s`, 'm').test(model));
  if(missing.length){
    const newline=original.includes('\r\n')?'\r\n':'\n';
    const updated=model.replace(/^(\s*@@map\("icms_guias"\))/m,(_,anchor)=>missing.map(([name,type])=>`  ${name.padEnd(19)} ${type}`).join(newline)+newline+anchor);
    if(updated===model)throw new Error('Não foi possível localizar @@map do ICMS; schema não alterado.');
    writeFileSync(path,original.replace(model,updated));
    console.log('Schema ICMS atualizado.');
  } else console.log('Schema já atualizado.');
  console.log('Nenhuma alteração executada no banco. Rode check, db:deploy e build.');
} catch(error){console.error(error.message);process.exitCode=1;}
