/**
 * Transformação pontual no frontend. Sem mudanças na API/ANTT/CT-e.
 * Exige uma versão reconhecida do handler; nunca aplica por tentativa de adivinhação.
 */
export const MARKER = 'RADASA_CIOT_FECHAR_CONFERENCIA_APOS_ANTT_V1';
const START = '  const emitOfficialCiot = async () => {';
const END = '\n  return (';
const AUTHORIZED = /if\s*\(\s*result\.success\s*&&\s*result\.item\?\.status\s*===\s*"AUTORIZADO"\s*&&\s*result\.item\?\.numeroCiot\s*\)\s*\{/g;

function exactlyOne(text, token, label) {
  if (text.indexOf(token) < 0 || text.indexOf(token) !== text.lastIndexOf(token)) {
    throw new Error(`VERSAO_CIOT_INCOMPATIVEL: ${label}`);
  }
}

export function corrigirFechamento(source) {
  if (source.includes(MARKER)) return source; // Reexecutável.
  exactlyOne(source, START, 'função de emissão');
  exactlyOne(source, '\n      const result = response.data as any;', 'resposta de emissão');
  exactlyOne(source, '<Dialog open={debugOpen} onOpenChange={setDebugOpen}>', 'conferência ANTT');
  if (!source.includes('preencherJanelaComprovanteCiot(janelaComprovante, result.item,')) {
    throw new Error('VERSAO_CIOT_INCOMPATIVEL: janela do comprovante personalizado');
  }
  if (!source.includes('const [wizardOpen, setWizardOpen] = useState(false);') ||
      !source.includes('const [debugOpen, setDebugOpen] = useState(false);') ||
      !source.includes('const [choiceOpen, setChoiceOpen] = useState(false);')) {
    throw new Error('VERSAO_CIOT_INCOMPATIVEL: estados dos modais');
  }
  const posStart = source.indexOf(START);
  const posEnd = source.indexOf(END, posStart);
  if (posEnd < 0) throw new Error('VERSAO_CIOT_INCOMPATIVEL: limite do handler');
  let before = source.slice(0, posStart);
  let handler = source.slice(posStart, posEnd);
  const after = source.slice(posEnd);
  let matches = [...handler.matchAll(AUTHORIZED)];
  if (matches.length < 1 || matches.length > 2) throw new Error(`VERSAO_CIOT_INCOMPATIVEL: condicao de autorizacao (${matches.length})`);
  if (matches.length === 2 && !handler.includes('setPreparedPayload(null);')) {
    throw new Error('VERSAO_CIOT_INCOMPATIVEL: segundo retorno de autorizacao nao reconhecido');
  }
  const condition = matches[0][0];
  const authorizedAt = handler.indexOf(condition);
  // Se a versão anterior já fecha os estados após sucesso, remove apenas as
  // três chamadas imediatamente seguintes para substituí-las por flushSync.
  const tail = handler.slice(authorizedAt + condition.length);
  const priorClosings = /^(\s*\/\* RADASA_CIOT_LISTA_COMPACTA_E_IMPRESSAO_AUTOMATICA_V1 \*\/)?\s*(?:setChoiceOpen\(false\);\s*setWizardOpen\(false\);\s*setDebugOpen\(false\);\s*)?/;
  const prefix = tail.match(priorClosings)?.[0] ?? '';
  if (tail.includes('setDebugOpen(false)') && !prefix.includes('setDebugOpen(false)')) {
    // Há outro fechamento em algum fluxo no componente, não necessariamente neste branch.
    // Conferir só até o primeiro 'if (janelaComprovante)' / toast autorizado.
    const branchBeginning = tail.slice(0, 240);
    if (/setDebugOpen\(false\)/.test(branchBeginning)) {
      throw new Error('VERSAO_CIOT_INCOMPATIVEL: fechamento ja alterado de forma desconhecida');
    }
  }
  const replaceAt = authorizedAt + condition.length;
  handler = handler.slice(0, replaceAt) + `\n        /* ${MARKER} */\n        // Desmonta os dois dialogs ANTES de abrir o dialogo de impressao/PDF.\n        // flushSync evita o overlay preso enquanto o navegador processa a impressao.\n        flushSync(() => {\n          setChoiceOpen(false);\n          setWizardOpen(false);\n          setDebugOpen(false);\n          setPreparedPayload(null);\n        });\n` + tail.slice(prefix.length);

  // Em versões que ainda fazem o refresh depois da autorização, o refresh não
  // deve virar um erro de emissão nem reabrir a conferência.
  const legacyTail = `      setEditing(result.item);\n      await refresh();\n      setPreparedPayload({\n        ...(preparedPayload ?? {}),\n        retornoAntt: response.data,\n      });`;
  if (handler.includes(legacyTail)) {
    handler = handler.replace(legacyTail, `      setEditing(result.item);\n      try {\n        await refresh();\n      } catch {\n        toast.warning("CIOT atualizado na ANTT. Atualize a listagem se necessário.");\n      }\n      if (!(result.success && result.item?.status === "AUTORIZADO" && result.item?.numeroCiot)) {\n        setPreparedPayload({\n          ...(preparedPayload ?? {}),\n          retornoAntt: response.data,\n        });\n      }`);
  } else if (!/try\s*\{\s*await refresh\(\);\s*\}\s*catch/.test(handler)) {
    throw new Error('VERSAO_CIOT_INCOMPATIVEL: atualizacao apos emissao');
  }

  // A rotina de impressão já deve estar vinculada ao sucesso. Não modifica a
  // lógica atual de abrir comprovante, seus botões ou seu layout.
  if (!/import\s*\{\s*flushSync\s*\}\s*from\s*"react-dom";/.test(before)) {
    if (!before.includes('from "react";')) throw new Error('VERSAO_CIOT_INCOMPATIVEL: imports React');
    before = before.replace('from "react";', 'from "react";\nimport { flushSync } from "react-dom";');
  }
  return before + handler + after;
}
