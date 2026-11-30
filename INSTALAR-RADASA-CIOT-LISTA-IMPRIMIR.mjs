#!/usr/bin/env node
/* Ajusta apenas o layout da lista e o comportamento pós-autorização do CIOT.
   Não altera importação XML, regras B119, backend ou dados do banco. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const files = ['client/src/pages/CiotGerados.tsx', 'client/src/pages/CiotGerar.tsx'];
const marker = 'RADASA_CIOT_LISTA_COMPACTA_E_IMPRESSAO_AUTOMATICA_V1';
const log = value => process.stdout.write(`${value}\n`);
function stop(msg) { throw new Error(msg); }
if (!fs.existsSync(pkgPath) || JSON.parse(fs.readFileSync(pkgPath, 'utf8')).name !== 'radasa-system') stop('PROJETO_RADASA_NAO_ENCONTRADO');
for (const f of files) if (!fs.existsSync(path.join(root, f))) stop(`ARQUIVO_NAO_ENCONTRADO: ${f}`);
const originals = new Map(files.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));

function once(src, from, to, description) {
  if (!src.includes(from)) stop(`VERSAO_INCOMPATIVEL: ${description}`);
  if (src.split(from).length !== 2) stop(`TRECHO_AMBIGUO: ${description}`);
  return src.replace(from, to);
}
function onceRe(src, re, to, description) {
  const hits = [...src.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))];
  if (hits.length !== 1) stop(`VERSAO_INCOMPATIVEL: ${description} (${hits.length})`);
  return src.replace(re, to);
}
function compactar(src) {
  if (src.includes(`/* ${marker} */`)) return src;
  src = once(src,
    'import { Download, Eye, Printer, Search } from "lucide-react";',
    'import { Ban, CircleCheck, Download, Eye, Printer, RefreshCw, Search } from "lucide-react";',
    'importação dos ícones');
  src = once(src,
    '<table className="w-full min-w-[1050px] text-sm">',
    `<table data-radasa-native-table className="w-full min-w-[1020px] table-fixed text-xs">\n              {/* ${marker} */}\n              <colgroup>\n                <col className="w-[14%]" />\n                <col className="w-[17%]" />\n                <col className="w-[14%]" />\n                <col className="w-[17%]" />\n                <col className="w-[10%]" />\n                <col className="w-[8%]" />\n                <col className="w-[20%]" />\n              </colgroup>`,
    'tabela original da lista');
  src = src.replace(/className="px-4 py-3 text-left"/g, 'className="px-2.5 py-2 text-left"');
  src = src.replace(/className="px-4 py-3 text-right"/g, 'className="px-2.5 py-2 text-right"');
  src = src.replace(/className="px-4 py-3 font-medium"/g, 'className="px-2.5 py-2 align-middle font-medium"');
  src = src.replace(/className="px-4 py-3"/g, 'className="px-2.5 py-2 align-middle"');
  const actions = [
    ['consultar', 'Consultar ANTT', 'RefreshCw', ''],
    ['encerrar', 'Encerrar CIOT', 'CircleCheck', ''],
    ['cancelar', 'Cancelar CIOT', 'Ban', ' text-destructive'],
  ];
  for (const [key, label, icon, color] of actions) {
    const title = key === 'consultar' ? 'Consultar ANTT' : key === 'encerrar' ? 'Encerrar' : 'Cancelar';
    const re = new RegExp(`<Button\\s+size="sm"\\s+variant="outline"\\s+disabled=\\{busy !== null\\}\\s+onClick=\\{\\(\\) => void action\\(item, "${key}"\\)\\}\\s*>\\s*${title}\\s*<\\/Button>`);
    src = onceRe(src, re,
`<Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 shrink-0"
                                  title="${label}"
                                  aria-label="${label}"
                                  disabled={busy !== null}
                                  onClick={() => void action(item, "${key}")}
                                >
                                  <${icon} className="h-4 w-4${color}" />
                                </Button>`,
      `ação ${key}`);
  }
  src = once(src, 'className="flex flex-wrap justify-end gap-1"', 'className="flex items-center justify-end gap-0.5"', 'alinhamento ações');
  for (const title of ['Visualizar', 'Salvar comprovante PDF', 'Imprimir']) {
    src = once(src,
`                              size="icon"
                              variant="ghost"
                              title="${title}"`,
`                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 shrink-0"
                              title="${title}"
                              aria-label="${title}"`,
      `ação ${title}`);
  }
  return src;
}
function fluxoImpressao(src) {
  if (src.includes(`/* ${marker} */`)) return src;
  // Fontes anteriores usam CRLF; preserva o conteúdo e muda apenas linhas de patch.
  src = src.replace(/\r\n/g, '\n');
  const success = 'if (result.success && result.item?.status === "AUTORIZADO" && result.item?.numeroCiot) {';
  const possuiPopup = src.includes('const janelaComprovante = window.open("", "_blank", "width=980,height=850");');
  if (possuiPopup) {
    src = once(src, success,
      `${success}\n        /* ${marker} */\n        setChoiceOpen(false);\n        setWizardOpen(false);\n        setDebugOpen(false);`,
      'retorno autorizado da ANTT');
    src = once(src,
      'preencherJanelaComprovanteCiot(janelaComprovante, result.item, { motorista, veiculo });',
      'preencherJanelaComprovanteCiot(janelaComprovante, result.item, { motorista, veiculo }, true);',
      'impressão automática do comprovante');
  } else {
    // Variante anterior à inclusão do popup: preserva o fluxo B119 e cria
    // a aba apenas depois de um clique real, antes da chamada assíncrona.
    src = once(src,
      'import { toast } from "sonner";',
      'import { toast } from "sonner";\nimport { preencherJanelaComprovanteCiot } from "@/lib/ciot-comprovante";',
      'import do comprovante');
    if (!fs.existsSync(path.join(root, 'client/src/lib/ciot-comprovante.ts'))) {
      stop('MODELO_DE_IMPRESSAO_AUSENTE: client/src/lib/ciot-comprovante.ts');
    }
    const openAnchor = '    setAnttSending(true);\n    try {\n      const response = await api.post(\n        `/ciots/${editing.id}/antt/emitir`,';
    src = once(src, openAnchor,
`    // Abre durante o clique do usuário; evita bloqueio de popup após a chamada ANTT.
    const janelaComprovante = window.open("", "_blank", "width=980,height=850");
    if (janelaComprovante) {
      janelaComprovante.document.write('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Radasa · CIOT</title><body style="font:16px Arial,sans-serif;padding:40px;color:#075181">Aguardando confirmação da ANTT para preparar o comprovante...</body></html>');
      janelaComprovante.document.close();
    }
` + openAnchor, 'abertura antecipada do comprovante');
    const oldSuccess = `      if (result.success) {
        toast.success(
          \`CIOT \${result.item.numeroCiot}\${result.item.codigoVerificador} autorizado\${integration.environment === "homologacao" ? " em homologação (sem validade operacional)" : ""}.\`,
        );
      } else {
        toast.error(
          result.item?.mensagemRetorno || "ANTT não autorizou a operação.",
          { duration: 15000 },
        );
      }`.replaceAll('\\`','`').replaceAll('\\$', '$');
    const newSuccess = `      ${success}
        /* ${marker} */
        setChoiceOpen(false);
        setWizardOpen(false);
        setDebugOpen(false);
        if (janelaComprovante) {
          const motorista = motoristas.find(m => m.id === result.item.motoristaId);
          const veiculo = veiculos.find(v => v.id === result.item.veiculoId);
          preencherJanelaComprovanteCiot(janelaComprovante, result.item, { motorista, veiculo }, true);
        } else {
          toast.info("CIOT autorizado. Permita pop-ups ou abra o comprovante em CIOTs gerados.");
        }
        toast.success(
          \`CIOT \${result.item.numeroCiot}\${result.item.codigoVerificador ?? ""} autorizado\${integration.environment === "homologacao" ? " em homologação (sem validade operacional)" : ""}.\`,
        );
      } else {
        janelaComprovante?.close();
        toast.error(
          result.item?.mensagemRetorno || "ANTT não autorizou a operação.",
          { duration: 15000 },
        );
      }`.replaceAll('\\`','`').replaceAll('\\$', '$');
    src = once(src, oldSuccess, newSuccess, 'condição de autorização anterior');
    src = once(src,
`    } catch (error: any) {
      toast.error(apiValidationMessage(error), { duration: 15000 });
      const current = await api`,
`    } catch (error: any) {
      janelaComprovante?.close();
      toast.error(apiValidationMessage(error), { duration: 15000 });
      const current = await api`,
      'fechamento seguro ao falhar');
  }
  src = once(src,
`      setEditing(result.item);
      await refresh();
      setPreparedPayload({
        ...(preparedPayload ?? {}),
        retornoAntt: response.data,
      });`,
`      setEditing(result.item);
      try {
        await refresh();
      } catch {
        // A emissão foi concluída: falha no refresh não deve fechar o comprovante.
        toast.warning("Atualize a página para ver o resultado mais recente do CIOT.");
      }
      if (result.success && result.item?.status === "AUTORIZADO" && result.item?.numeroCiot) {
        setPreparedPayload(null);
      } else {
        // Retém diagnóstico quando o registro não foi autorizado.
        setPreparedPayload({
          ...(preparedPayload ?? {}),
          retornoAntt: response.data,
        });
      }`,
    'preservar retornos de rejeição');
  return src;
}

const updates = new Map();
updates.set(files[0], compactar(originals.get(files[0])));
updates.set(files[1], fluxoImpressao(originals.get(files[1])));
if (files.every(f => updates.get(f) === originals.get(f))) {
  log('RADASA_CIOT_LISTA_IMPRESSAO=JA_INSTALADO');
  process.exit(0);
}
// Verifica sintaxe TSX antes de sobrescrever arquivos do usuário.
let ts;
try { ts = createRequire(pkgPath)('typescript'); }
catch {
  try { ts = createRequire(import.meta.url)('typescript'); }
  catch { stop('TYPESCRIPT_AUSENTE: execute pnpm install antes de instalar.'); }
}
for (const [filename, source] of updates) {
  const result = ts.transpileModule(source, { fileName: filename, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } });
  const errors = result.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) ?? [];
  if (errors.length) stop(`FALHA_SINTAXE_${filename}: ${errors.map(e => ts.flattenDiagnosticMessageText(e.messageText, ' ')).join('; ')}`);
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(os.homedir(), 'Downloads', `RADASA-BACKUP-CIOT-LISTA-${stamp}`);
for (const [f, content] of originals) {
  const target = path.join(backupDir, f);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
}
log(`BACKUP=${backupDir}`);
try {
  for (const [f, content] of updates) fs.writeFileSync(path.join(root, f), content, 'utf8');
  // Os testes são distribuídos com o patch e não substituem a suíte do projeto.
  const testFile = path.join(root, 'RADASA-CIOT-LISTA-IMPRIMIR', 'tests', 'ciot-listagem-e-comprovante-auto.test.mjs');
  if (!fs.existsSync(testFile)) stop('TESTES_DO_PACOTE_AUSENTES');
  const testDest = path.join(root, 'tests', 'ciot-listagem-e-comprovante-auto.test.mjs');
  const testSource = fs.readFileSync(testFile, 'utf8');
  // Executa em arquivo temporário dentro da pasta tests para manter os paths do teste.
  if (fs.existsSync(testDest)) {
    if (fs.readFileSync(testDest, 'utf8') !== testSource) stop('TESTE_EXISTENTE_DIFERENTE: nenhum teste sobrescrito');
  } else fs.writeFileSync(testDest, testSource, 'utf8');
  execFileSync(process.execPath, ['--test', 'tests/ciot-listagem-e-comprovante-auto.test.mjs'], { cwd: root, stdio: 'inherit' });
  if (!process.argv.includes('--validar-sem-dependencias')) {
    log('Executando pnpm run check...');
    execSync('pnpm run check', { cwd: root, stdio: 'inherit', shell: true });
  }
  log('RADASA_CIOT_LISTA_IMPRESSAO=CORRIGIDO_E_TESTADO');
  log('PRONTO_PARA_DEPLOY=SIM');
} catch (error) {
  for (const [f, content] of originals) fs.writeFileSync(path.join(root, f), content, 'utf8');
  log('INSTALACAO_REVERTIDA=SIM');
  log(`BACKUP_PRESERVADO=${backupDir}`);
  throw error;
}
