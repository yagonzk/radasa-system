#!/usr/bin/env node
// Patch para o Radasa original restaurado, sem mexer no comprovante nem no backend ANTT.
// Escolhe CT-e predominante pela distancia rodoviaria (quando comparavel) e seu destinatario.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const payload=path.join(root,'RADASA-CIOT-DESTINO-PREDOMINANTE');
const relClient='client/src/pages/CiotGerar.tsx';
const relHelper='shared/ciot-destinatario-predominante.ts';
const relTest='tests/ciot-destinatario-predominante.test.mjs';
const marker='RADASA_CIOT_DESTINATARIO_PREDOMINANTE_V1';
const at=relative=>path.join(root,relative);
function ensure(condition,reason){if(!condition)throw new Error('VERSAO_INCOMPATIVEL_NENHUM_ARQUIVO_ALTERADO: '+reason);}
function replaceOnce(source,from,to,tag){const count=source.split(from).length-1;ensure(count===1,tag+' ('+count+' ocorrencias)');return source.replace(from,to);}
function replaceScoped(source,re, replacement,tag){let i=0;const next=source.replace(re,(...args)=>{i++;return typeof replacement==='function'?replacement(...args):replacement;});ensure(i===1,tag+' ('+i+' ocorrencias)');return next;}
function patch(original){
 if(original.includes(marker))return original;
 ensure(original.includes('const importFiles = async') && original.includes('const removeCte =') && original.includes('const goNext ='),'estruturas de importacao CT-e nao encontradas');
 ensure(original.includes('shared/ciot-xml-sugestoes.js'),'instale primeiro o autopreenchimento XML da versao anterior');
 ensure(original.includes('pendenciasContratantesFracionada'),'protecao B119 ausente');
 let src=original.replace(/\r\n/g,'\n');
 src=replaceOnce(src,'import { reconciliarContratantesCte } from "../../../shared/ciot-xml-sugestoes.js";',
 `import { reconciliarContratantesCte } from "../../../shared/ciot-xml-sugestoes.js";\nimport { escolherCteMaisDistante, reconciliarDestinatarios, rotaCte } from "../../../shared/ciot-destinatario-predominante.js";`, 'import helper');
 src=replaceOnce(src,'  const [importing, setImporting] = useState(false);',
 `  const [importing, setImporting] = useState(false);\n  const distanciasCteRef = useRef<Record<string, number>>({});\n  const contratanteEditadoManualmenteRef = useRef(false);`, 'estados');
 // Campo de razao social e CNPJ: distinguir edicao manual da alteracao pelo XML.
 const labels=['Contratante do frete — nome / razão social','CPF/CNPJ do contratante do frete'];
 const point=src.indexOf(labels[0]);
 const secondPoint=src.indexOf(labels[1],point);
 ensure(point>=0 && secondPoint>point,'campos editaveis de contratante ausentes');
 const tailStart=src.indexOf('                    <Field label="Contratante do frete',point-55);
 const tailEnd=src.indexOf('                  </div>',secondPoint);
 ensure(tailStart>=0 && tailEnd>tailStart,'campos de contratante nao localizados');
 let campos=src.slice(tailStart,tailEnd);
 ensure(campos.includes('onChange={(e) =>') && campos.split('onChange={(e) =>').length===3,'manipuladores inesperados de contratante');
 campos=campos.replaceAll('onChange={(e) =>\n                          setForm(', 'onChange={(e) => {\n                          contratanteEditadoManualmenteRef.current = true;\n                          setForm(');
 campos=campos.replaceAll('                          }))\n                        }', '                          }));\n                        }}');
 src=src.slice(0,tailStart)+campos+src.slice(tailEnd);
 src=replaceOnce(src,'  const openManual = () => {',
   '  const openManual = () => {\n    contratanteEditadoManualmenteRef.current = false;', 'reset do manual');
 src=replaceOnce(src,'  const openEdit = (item: Ciot) => {',
   '  const openEdit = (item: Ciot) => {\n    contratanteEditadoManualmenteRef.current = false;', 'reset do editor');
 src=replaceOnce(src,'onClick={() => setChoiceOpen(true)}',
   'onClick={() => { setEditing(null); setForm(emptyForm); setAnttFields(emptyAnttFields); contratanteEditadoManualmenteRef.current = false; setChoiceOpen(true); }}',
   'novo CIOT limpo');
 // Selecionar somente em caso de distancia aferida de TODAS as cidades candidatas.
 const routeHelper=`  // ${marker}\n  const consultarDistanciasDosCtes = async (ctes: CiotCte[]) => {
    const unicos = Array.from(new Map(ctes.map(cte => [rotaCte(cte), cte])).values());
    if (unicos.length < 2) return;
    const pendentes = unicos.filter(cte => !(distanciasCteRef.current[rotaCte(cte)] > 0));
    // Limita simultaneidade para nao sobrecarregar geocodificacao/roteamento.
    let nextIndex = 0;
    await Promise.all(Array.from({length: Math.min(2, pendentes.length)}, async () => {
      while (nextIndex < pendentes.length) {
        const cte = pendentes[nextIndex++];
        try {
          const response = await api.post<{distanciaPercorrida: number}>("/cte/complementar-antt", {
            origemCidade: cte.origemCidade, origemUf: cte.origemUf,
            origemCodigoIbge: cte.origemCodigoIbge, origemCep: cte.origemCep,
            destinoCidade: cte.destinoCidade, destinoUf: cte.destinoUf,
            destinoCodigoIbge: cte.destinoCodigoIbge, destinoCep: cte.destinoCep,
            produto: cte.produto, ncm: cte.ncm,
          }, {timeout: 45_000});
          const km = Number(response.data.distanciaPercorrida);
          if (Number.isFinite(km) && km > 0) distanciasCteRef.current[rotaCte(cte)] = km;
        } catch {
          // Nao inventa distancia, nem usa valor do frete para decidir destino.
        }
      }
    }));
  };

`;
 src=replaceOnce(src,'  const importFiles = async',routeHelper+'  const importFiles = async','seletor rodoviario');
 let start=src.indexOf('const importFiles = async');let middle=src.indexOf('const removeCte =',start);let end=src.indexOf('const goNext =',middle);
 ensure(start>=0 && middle>start && end>middle,'limites de funcao');
 let imported=src.slice(start,middle);
 imported=replaceOnce(imported,'      setForm((current) => {',`      const todosCtes = Array.from(new Map([...form.ctes, ...novosCtes].map(cte => [cte.chave, cte])).values());
      await consultarDistanciasDosCtes(todosCtes);
      const escolha = escolherCteMaisDistante(todosCtes, distanciasCteRef.current);
      if (!escolha.cte) {
        throw new Error("Nao foi possivel determinar qual destino e o mais distante pela rodovia. XML nao importado; confira a conexao e tente novamente.");
      }
      const predominante = escolha.cte;
      setForm((current) => {`,'identificacao do CT-e predominante');
 imported=replaceScoped(imported,/const contratadoPrincipal = primeiroCte;\s*const sugestaoXml = reconciliarContratantesCte\(ctes, current\.ctes, current\);/,
 `const contratadoPrincipal = predominante;
        const sugestaoDest = reconciliarDestinatarios(ctes, current.ctes, current, predominante, contratanteEditadoManualmenteRef.current);`,'destinatario no lugar de tomador');
 imported=replaceOnce(imported,'contratanteRazaoSocial: sugestaoXml.contratanteRazaoSocial,','contratanteRazaoSocial: sugestaoDest.contratanteRazaoSocial,','nome do destinatario');
 imported=replaceOnce(imported,'contratanteCnpj: sugestaoXml.contratanteCnpj,','contratanteCnpj: sugestaoDest.contratanteCnpj,','CNPJ do destinatario');
 imported=replaceOnce(imported,'tipoOperacao: sugestaoXml.tipoOperacao,','tipoOperacao: sugestaoDest.tipoOperacao,','tipo de operacao');
 imported=replaceOnce(imported,'cnpjsCargaFracionada: sugestaoXml.cnpjsCargaFracionada,','cnpjsCargaFracionada: sugestaoDest.cnpjsCargaFracionada,','demais destinatarios');
 imported=replaceScoped(imported,/origemCidade: current\.origemCidade \|\| primeiroCte\.origemCidade,/,'origemCidade: predominante.origemCidade,','origem predominante');
 imported=replaceScoped(imported,/origemUf: current\.origemUf \|\| primeiroCte\.origemUf,/,'origemUf: predominante.origemUf,','uf origem predominante');
 imported=replaceScoped(imported,/destinoCidade: current\.destinoCidade \|\| primeiroCte\.destinoCidade,/,'destinoCidade: predominante.destinoCidade,','cidade destino predominante');
 imported=replaceScoped(imported,/destinoUf: current\.destinoUf \|\| primeiroCte\.destinoUf,/,'destinoUf: predominante.destinoUf,','uf destino predominante');
 imported=replaceOnce(imported,'completeAnttFieldsAutomatically(primeiroCte, {', 'completeAnttFieldsAutomatically(predominante, {','complementacao da ANTT');
 imported=replaceOnce(imported,'cpfCnpjDestinatario: primeiroCte.destinatarioCnpj,',`cpfCnpjDestinatario: predominante.destinatarioCnpj,
        distanciaPercorrida: "",
        codigoMunicipioOrigem: "",
        codigoMunicipioDestino: "",
        cepOrigem: "",
        cepDestino: "",
        codigoNaturezaCarga: "",
        codigoTipoCarga: "",`,'sincronizacao da distancia/codigo IBGE');
 // Impede que um contratante antigo preenchido automaticamente prevaleca se e da origem do CT-e.
 // Reconciliacao controla a edicao manual e remove documentos repetidos da lista de adicionais.
 const removed=`const removeCte = async (chave: string) => {
    const restantes = form.ctes.filter(item => item.chave !== chave);
    await consultarDistanciasDosCtes(restantes);
    const escolha = escolherCteMaisDistante(restantes, distanciasCteRef.current);
    if (restantes.length && !escolha.cte) {
      toast.error("Nao foi possivel comparar as distancias dos CT-es restantes. Tente remover novamente quando o servico de rotas estiver disponivel.");
      return;
    }
    const predominante = escolha.cte;
    setForm(current => {
      const ctes = current.ctes.filter(item => item.chave !== chave);
      const resumo = resumoDosCtes(ctes);
      const sugestaoDest = predominante
        ? reconciliarDestinatarios(ctes, current.ctes, current, predominante, contratanteEditadoManualmenteRef.current)
        : {contratanteCnpj:current.contratanteCnpj,contratanteRazaoSocial:current.contratanteRazaoSocial,
           tipoOperacao:current.tipoOperacao,cnpjsCargaFracionada:""};
      return {
        ...current, ctes,
        contratanteRazaoSocial: sugestaoDest.contratanteRazaoSocial,
        contratanteCnpj: sugestaoDest.contratanteCnpj,
        tipoOperacao: sugestaoDest.tipoOperacao,
        cnpjsCargaFracionada: sugestaoDest.cnpjsCargaFracionada,
        pesoKg: decimalInput(resumo.pesoKg),
        valorMercadoria: decimalInput(resumo.valorMercadoria),
        valorFrete: decimalInput(resumo.valorFrete),
        valorPedagio: decimalInput(resumo.valorPedagio),
        naturezaCarga: resumo.naturezaCarga,
        contratadoRazaoSocial: empresaEmitente?.razaoSocial ?? "",
        contratadoNomeFantasia: empresaEmitente?.nomeFantasia ?? "",
        contratadoCnpj: digits(empresaEmitente?.cnpj ?? ""),
        contratadoInscricaoEstadual: predominante?.destinatarioInscricaoEstadual ?? "",
        contratadoEndereco: predominante?.destinatarioEndereco ?? "",
        contratadoCidade: predominante?.destinatarioCidade ?? predominante?.destinoCidade ?? "",
        contratadoUf: predominante?.destinatarioUf ?? predominante?.destinoUf ?? "",
        origemCidade: predominante?.origemCidade ?? "", origemUf: predominante?.origemUf ?? "",
        destinoCidade: predominante?.destinoCidade ?? "", destinoUf: predominante?.destinoUf ?? "",
      };
    });
    if (predominante) {
      try {
        await completeAnttFieldsAutomatically(predominante, {
          ...anttFields, distanciaPercorrida:"", codigoMunicipioOrigem:"", codigoMunicipioDestino:"",
          cepOrigem:"", cepDestino:"", codigoNaturezaCarga:"", codigoTipoCarga:"",
          cpfCnpjDestinatario:predominante.destinatarioCnpj,
        });
      } catch {
        toast.warning("Revise os campos de municipio, CEP e distancia da ANTT para o novo destino predominante.");
      }
    } else {
      setAnttFields(current => ({...current, distanciaPercorrida:"", codigoMunicipioDestino:"", cepDestino:"", cpfCnpjDestinatario:""}));
    }
    setAnttChecklist([]);
    setPisoMinimo(null);
  };

  `;
 src=src.slice(0,start)+imported+removed+src.slice(end);
 src=src.replace('O XML sugere tomadores distintos; confira quem realmente contratou o frete antes de emitir. Edite os CPF/CNPJs se necessário. O principal não pode aparecer entre os adicionais.',
 'O XML sugere o destinatario do CT-e com destino rodoviario mais distante. Confira se ele e o contratante real do frete antes de emitir. O principal nao pode aparecer entre os adicionais.');
 ensure(src.includes('consultarDistanciasDosCtes') && src.includes('reconciliarDestinatarios'),'edicao nao aplicada');
 return src;
}
ensure(fs.existsSync(at('package.json')) && JSON.parse(fs.readFileSync(at('package.json'),'utf8')).name==='radasa-system','raiz do Radasa original nao identificada');
for(const rel of [relClient,'server/services/antt-ciot.service.ts','shared/ciot-xml-sugestoes.ts','shared/ciot-fracionada.ts'])ensure(fs.existsSync(at(rel)),rel);
const service=fs.readFileSync(at('server/services/antt-ciot.service.ts'),'utf8');
ensure(service.includes('ContratantesCargFrac: contratantesFracionada') && service.includes('pendenciasContratantesFracionada'),'B119 deve estar ativa no backend');
function replaceNamedTest(source,name,replacement){
  const begin=source.indexOf(`test('${name}'`);
  if(begin<0)return source;
  let end=source.indexOf('\ntest(',begin+1);
  if(end<0)end=source.length;
  return source.slice(0,begin)+replacement.trimEnd()+'\n'+source.slice(end);
}
function atualizarTestesLegados(rel,source){
 let result=source;
 if(rel.endsWith('ciot-b119-envio-real.test.mjs')){
   result=replaceNamedTest(result,'CT-e sugere tomadores sem substituir edição manual e preserva B119',`test('destinatario do CT-e predominante e sugerido sem prejudicar B119',()=>{
  const imported = client.split('const importFiles = async')[1]?.split('const removeCte =')[0];
  const removed = client.split('const removeCte =')[1]?.split('const goNext =')[0];
  for(const code of [imported,removed]){ assert.ok(code); assert.match(code,/reconciliarDestinatarios/); }
  assert.match(imported,/contratanteCnpj:\\s*sugestaoDest\\.contratanteCnpj/);
  assert.match(service,/ContratantesCargFrac:\\s*contratantesFracionada/);
});`);
 }
 if(rel.endsWith('ciot-contratantes-manuais.test.mjs')){
   result=replaceNamedTest(result,'importação sugere tomador apenas se principal estiver vazio',`test('importação sugere destinatario do mais distante, respeitando edicao manual',()=>{
  assert.match(imported,/reconciliarDestinatarios\\(ctes, current\\.ctes, current, predominante/);
  assert.match(imported,/contratanteCnpj:\\s*sugestaoDest\\.contratanteCnpj/);
});`);
   result=replaceNamedTest(result,'a importação preserva dados manuais e filtra principal nos adicionais',`test('importação mantem edicao manual e filtra principal entre adicionais',()=>{
  assert.match(imported,/tipoOperacao:\\s*sugestaoDest\\.tipoOperacao/);
  assert.match(imported,/cnpjsCargaFracionada:\\s*sugestaoDest\\.cnpjsCargaFracionada/);
});`);
   result=replaceNamedTest(result,'remoção de CT-e reconcilia sugestões, preservando adicionais manuais',`test('remocao de CT-e recalcula predominante, preservando adicionais manuais',()=>{
  assert.match(removed,/escolherCteMaisDistante/);
  assert.match(removed,/reconciliarDestinatarios/);
  assert.match(removed,/cnpjsCargaFracionada:\\s*sugestaoDest\\.cnpjsCargaFracionada/);
});`);
   result=replaceNamedTest(result,'a tela solicita conferência manual dos tomadores sugeridos pelo XML',`test('tela solicita confirmacao de destinatario como contratante real',()=>{
  assert.match(client,/Confira se ele e o contratante real do frete antes de emitir/);
});`);
 }
 if(rel.endsWith('ciot-xml-autopreenchimento-b119.test.mjs')){
   result=replaceNamedTest(result,'interface usa helper ao importar e remover, mantendo os demais dados do CT-e',`test('interface escolhe destinatario de destino mais distante sem perder somas e remocao',()=>{
 const s=readFileSync(join(root,'client/src/pages/CiotGerar.tsx'),'utf8');
 const imported=s.split('const importFiles = async')[1]?.split('const removeCte =')[0]||'';
 const removed=s.split('const removeCte =')[1]?.split('const goNext =')[0]||'';
 assert.match(imported,/reconciliarDestinatarios/); assert.match(removed,/reconciliarDestinatarios/);
 assert.match(imported,/origemCidade:\\s*predominante\\.origemCidade/);
 assert.match(imported,/destinoCidade:\\s*predominante\\.destinoCidade/);
 assert.match(imported,/valorFrete:\\s*decimalInput\\(resumo\\.valorFrete\\)/);
});`);
 }
 return result;
}
const planned=new Map([[relClient,patch(fs.readFileSync(at(relClient),'utf8'))]]);
for(const rel of [relHelper,relTest]){
 const input=path.join(payload,rel);ensure(fs.existsSync(input),'arquivo pacote: '+rel);
 const output=fs.readFileSync(input,'utf8');
 if(fs.existsSync(at(rel)))ensure(fs.readFileSync(at(rel),'utf8')===output,'arquivo existente divergente: '+rel);
 planned.set(rel,output);
}
const oldTests=['tests/ciot-b119-envio-real.test.mjs','tests/ciot-contratantes-manuais.test.mjs','tests/ciot-xml-autopreenchimento-b119.test.mjs'];
for(const rel of oldTests){if(fs.existsSync(at(rel))){
  const before=fs.readFileSync(at(rel),'utf8'); planned.set(rel,atualizarTestesLegados(rel,before));
}}
const changes=[...planned].filter(([rel,output])=>!fs.existsSync(at(rel)) || fs.readFileSync(at(rel),'utf8')!==output);
const backup=path.join(root,'_backups-radasa','ciot-destinatario-predominante-'+new Date().toISOString().replace(/[:.]/g,'-'));
const touched=[];
try {
  for(const [rel,output] of changes){
    const existed=fs.existsSync(at(rel));
    if(existed){fs.mkdirSync(path.dirname(path.join(backup,rel)),{recursive:true});fs.copyFileSync(at(rel),path.join(backup,rel));}
    touched.push({rel,existed}); fs.mkdirSync(path.dirname(at(rel)),{recursive:true});fs.writeFileSync(at(rel),output,'utf8');
  }
  const run=spawnSync(process.execPath,['--experimental-strip-types','--test','--test-reporter=tap',relTest,...oldTests.filter(rel=>fs.existsSync(at(rel)))],{cwd:root,encoding:'utf8',timeout:90_000,env:{...process.env,RADASA_TEST_ROOT:root},windowsHide:true});
  if(run.stdout)process.stdout.write(run.stdout);if(run.stderr)process.stderr.write(run.stderr);
  if(run.status!==0 || run.error)throw new Error('TESTES_CIOT_DESTINATARIO_FALHARAM');
  if(!process.argv.includes('--somente-testes')) {
    console.log('Executando pnpm run check...');
    const check=spawnSync(process.platform==='win32' ? 'pnpm.cmd':'pnpm',['run','check'],
      {cwd:root,stdio:'inherit',shell:process.platform==='win32',windowsHide:true,timeout:180_000});
    if(check.error || check.status!==0)throw new Error('CHECK_TYPESCRIPT_FALHOU_E_ARQUIVOS_RESTAURADOS');
  }
  console.log('RADASA_CIOT_DESTINATARIO_PREDOMINANTE='+(changes.length?'CORRIGIDO':'JA_INSTALADO'));
  if(changes.length)console.log('BACKUP='+backup);
  console.log('VERIFIQUE_PNPM_RUN_CHECK_ANTES_DO_DEPLOY');
  console.log('ANTT_BANCO_CLOUDFLARE=NAO_ALTERADOS');
}catch(err){
 for(const {rel,existed} of touched.reverse()){
  if(existed)fs.copyFileSync(path.join(backup,rel),at(rel));else fs.rmSync(at(rel),{force:true});
 }
 console.error('RADASA_CIOT_DESTINATARIO_PREDOMINANTE=REVERTIDO');throw err;
}
