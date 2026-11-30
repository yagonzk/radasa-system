/** Vigência da tabela: os valores registrados nas viagens/holerites são históricos. */
export const INICIO_COMISSAO_OUTROS_300 = "2026-10-01";
export const INICIO_COMISSAO_COLNIZA_PA_0111 = "2026-11-01";

function normalizeText(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

function somenteData(value: unknown): string | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString().slice(0, 10);
  }
  if (typeof value !== "string") return undefined;
  const input = value.trim();
  if (/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(input)) return input.slice(0, 10);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : undefined;
}

export function valorComissaoPorDestino(input: {
  cidade: unknown;
  uf?: unknown;
  valorLegado?: unknown;
  dataViagem?: unknown;
  localCreatedAt?: unknown;
}): number {
  const cidade = normalizeText(input.cidade).replace(/\s*[/,\-]\s*[A-Z]{2}\s*$/, "").trim();
  const uf = normalizeText(input.uf);
  const data = somenteData(input.dataViagem);
  const criadoEm = somenteData(input.localCreatedAt);
  const legado = Number(input.valorLegado ?? 0);

  // Data ausente representa o valor atual para NOVOS cadastros, nunca uma viagem histórica.
  // As tarifas anteriores permanecem calculáveis sem modificar registros existentes.
  const vigenteNovembro = !data || data >= INICIO_COMISSAO_COLNIZA_PA_0111;
  if (cidade === "COLNIZA") return vigenteNovembro ? 400 : 350;
  if (uf === "PA") return vigenteNovembro ? 350 : 300;
  // Cadastro legado sem UF, anterior a outubro: R$ 300 identificava Pará.
  // Esse fallback NÃO deve transformar locais novos de outras UFs em Pará.
  if (!uf && Math.abs(legado - 300) < 0.005 && (!criadoEm || criadoEm < INICIO_COMISSAO_OUTROS_300)) return vigenteNovembro ? 350 : 300;
  // Sem data: tabela atual para novos cadastros. Histórico precisa passar dataViagem.
  return data && data < INICIO_COMISSAO_OUTROS_300 ? 275 : 300;
}

/** Preserva comissões salvas, salvo pedido explícito e exato da tabela vigente. */
export function resolverAtualizacaoComissaoViagem(input: {
  comissaoTabela: number;
  comissaoRegistrada: number;
  comissaoRecebida: unknown;
  dataViagem: unknown;
  mesmoDestino: boolean;
  mesmaData: boolean;
}): number {
  const tabela = Number(input.comissaoTabela || 0);
  const registrada = Number(input.comissaoRegistrada || 0);
  const solicitada = Number(input.comissaoRecebida);
  const dia = somenteData(input.dataViagem);
  if (!input.mesmoDestino || !input.mesmaData) return tabela;
  // A tela envia o valor previamente registrado por padrão. Se o usuário
  // optar por aplicar a tarifa da vigência, envia exatamente a tarifa nova.
  const pedidoValido = dia && dia >= INICIO_COMISSAO_OUTROS_300
    && tabela > 0 && input.comissaoRecebida !== undefined
    && input.comissaoRecebida !== null
    && Number.isFinite(solicitada)
    && Math.abs(tabela - solicitada) < 0.005
    && Math.abs(registrada - tabela) >= 0.005;
  return pedidoValido ? tabela : registrada;
}
