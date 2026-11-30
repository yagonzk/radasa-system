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

/** Preferir comissão da viagem já registrada, sem recalcular o passado. */
export function valorComissaoDeViagemRegistrada(input: {
  cidade: string;
  uf?: string | null;
  valorLegado?: number | null;
  localCreatedAt?: string;
  dataViagem?: string;
  motoristaId?: string;
  viagensCadastradas?: Array<{ cidadeEntrega: string; dataManifesto: string; motoristaId: string; valorComissao?: number | null }>;
}): number {
  const chave = (v: string) => normalizeText(v).replace(/\s*[/,\-]\s*[A-Z]{2}\s*$/, "").trim();
  const acerto = input.dataViagem && input.motoristaId
    ? input.viagensCadastradas?.find((v) => v.motoristaId === input.motoristaId
       && v.dataManifesto === input.dataViagem && chave(v.cidadeEntrega) === chave(input.cidade)) : undefined;
  const salvo = Number(acerto?.valorComissao ?? 0);
  if (acerto && salvo !== 0) return salvo;
  return valorComissaoPorDestino(input);
}

/**
 * Ao editar um acerto, conserva o valor persistido por padrão.
 * Uma readequação à tabela nova exige ação explícita e só é oferecida
 * para viagens na vigência; o retorno altera apenas o acerto em edição.
 */
export function resolverComissaoAcerto(input: {
  comissaoTabela: number;
  dataViagem: unknown;
  valorRegistrado?: number | null;
  mesmoAcerto: boolean;
  atualizacaoSolicitada?: boolean;
}): { valor: number; preservandoRegistro: boolean; podeAtualizar: boolean } {
  const tabela = Number(input.comissaoTabela || 0);
  const registrado = Number(input.valorRegistrado ?? 0);
  const data = somenteData(input.dataViagem);
  const podeAtualizar = Boolean(input.mesmoAcerto && data && data >= INICIO_COMISSAO_OUTROS_300
    && tabela > 0 && Math.abs(tabela - registrado) >= 0.005);
  const preservandoRegistro = input.mesmoAcerto && !(podeAtualizar && input.atualizacaoSolicitada);
  return {
    valor: preservandoRegistro ? registrado : tabela,
    preservandoRegistro,
    podeAtualizar,
  };
}

/** Sugere R$ 300 na abertura de um acerto Outros de outubro salvo com R$ 275.
 * Nao altera o banco: apenas salvar o acerto aplica a nova tarifa. */
export function deveAplicarComissaoOutrosAoAbrir(input: {
  cidade: unknown; uf?: unknown; valorLegado?: unknown; localCreatedAt?: unknown;
  dataViagem?: unknown; valorRegistrado?: number | null;
}): boolean {
  const data = somenteData(input.dataViagem);
  if (!data || data < INICIO_COMISSAO_OUTROS_300) return false;
  if (Math.abs(Number(input.valorRegistrado ?? 0) - 275) >= 0.005) return false;
  const anteriores = valorComissaoPorDestino({ ...input, dataViagem: "2026-09-30" });
  const vigente = valorComissaoPorDestino(input);
  return Math.abs(anteriores - 275) < 0.005 && Math.abs(vigente - 300) < 0.005;
}
