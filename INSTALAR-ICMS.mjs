import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
// Execute na raiz do Radasa. Faz apenas inserções pontuais; não substitui páginas existentes.
const root=process.cwd();
const model=`
model IcmsGuia {
  id             String   @id @default(cuid())
  codigoBarras   String   @unique
  contribuinte   String
  destinatario   String   @default("")
  referencia     String   @default("")
  periodo        String   @default("")
  vencimento     DateTime @db.Date
  codigoReceita  String   @default("")
  documentos     String   @default("") @db.Text
  valorCentavos  Int
  arquivoNome    String
  pdfUrl         String   @db.Text
  pago           Boolean  @default(false)
  pagoEm         DateTime?
  pagoPor        String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([vencimento])
  @@index([pago])
  @@map("icms_guias")
}
`;
const edits=new Map();
function read(path){if(!edits.has(path))edits.set(path,readFileSync(resolve(root,path),'utf8'));return edits.get(path);}
function insert(path,marker,anchor,replace){const old=read(path);if(old.includes(marker))return;const matches=old.match(new RegExp(anchor.source,anchor.flags.replace('g','')+'g'));if(matches?.length!==1)throw new Error(`Não encontrei uma única âncora em ${path}: ${anchor}. Nenhum arquivo existente foi alterado.`);edits.set(path,old.replace(anchor,replace));}
try{
  for(const path of ['client/src/pages/ICMS.tsx','shared/icms.ts','server/routes/icms.routes.ts','prisma/migrations/20261209140000_add_icms_guias/migration.sql'])if(!existsSync(resolve(root,path)))throw new Error(`Arquivo ausente: ${path}. Extraia o ZIP na raiz do projeto.`);
  insert('client/src/App.tsx','const ICMS = lazy',/const Romaneios = lazy\(\(\) => import\(["']\.\/pages\/Romaneios["']\)\);/,m=>`${m}\nconst ICMS = lazy(() => import("./pages/ICMS"));`);
  insert('client/src/App.tsx','path="/icms"',/<Route path="\/viagens" component=\{Viagens\} \/>/,m=>`${m}\n        <Route path="/icms" component={ICMS} />`);
  insert('client/src/App.tsx','"viagens", "icms", "romaneios"',/"viagens",\s*"romaneios",/,()=>`"viagens", "icms", "romaneios",`);
  insert('client/src/components/Layout.tsx','label: "ICMS"',/^[ \t]*\{ label: "Acerto de Viagem", href: "\/viagens"[^\r\n]*\},\r?$/m,m=>`${m.replace(/\r$/,'')}\n      { label: "ICMS", href: "/icms", icon: <FileBadge2 className="h-4 w-4" />, matchPaths: ["/icms"] },`);
  insert('client/src/components/Layout.tsx','href.startsWith("/icms")',/href\.startsWith\("\/ciot"\)\s*\|\|\s*href\.startsWith\("\/fiscal"\)/,m=>`${m} || href.startsWith("/icms")`);
  insert('server/routes/index.ts','import { icmsRoutes }',/import \{ viagensRoutes \} from "\.\/viagens\.routes\.js";/,m=>`${m}\nimport { icmsRoutes } from "./icms.routes.js";`);
  insert('server/routes/index.ts','apiRoutes.use("/icms"',/apiRoutes\.use\("\/viagens", viagensRoutes\);/,m=>`${m}\napiRoutes.use("/icms", icmsRoutes);`);
  insert('server/middlewares/permissions.ts','icms: "fiscal"',/fiscal: "fiscal",/,m=>`${m} icms: "fiscal",`);
  const schemaPath='prisma/schema.prisma'; const schema=read(schemaPath);if(!/\bmodel\s+IcmsGuia\s*\{/.test(schema))edits.set(schemaPath,schema.trimEnd()+'\n'+model);
  for(const [path,content] of edits){const p=resolve(root,path);const original=readFileSync(p,'utf8');if(content!==original){const crlf=original.includes('\r\n');writeFileSync(p,crlf?content.replace(/\r?\n/g,'\r\n'):content);console.log('Atualizado:',path);}}
  console.log('ICMS integrado. Execute os testes, check, migration e deploy conforme instruções. Nenhum banco foi alterado por este instalador.');
}catch(error){console.error(error.message);process.exitCode=1;}
