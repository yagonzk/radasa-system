/** Sugestões de contratantes extraídas apenas do tomador explícito do CT-e.
 * A confirmação da natureza contratual pertence ao operador do CIOT.
 * Não usa remetente/destinatário como substitutos e não chama a ANTT.
 */
export type CteComTomador = {
  tomadorCnpj?: string | null;
  tomadorNome?: string | null;
};
export type EstadoContratantes<T extends string = string> = {
  contratanteCnpj: string;
  contratanteRazaoSocial: string;
  cnpjsCargaFracionada: string;
  tipoOperacao: T;
};

function documento(value: unknown): string {
  return String(value ?? '').replace(/\D/g, '');
}
function documentoCompleto(value: unknown): string {
  const digits = documento(value);
  return digits.length === 11 || digits.length === 14 ? digits : '';
}
function lista(value: string | null | undefined): string[] {
  return Array.from(new Set(String(value ?? '')
    .split(/[,;\r\n]+/)
    .map(documentoCompleto)
    .filter(Boolean)));
}
function tomadores(ctes: readonly CteComTomador[]): string[] {
  return Array.from(new Set(ctes
    .map(cte => documentoCompleto(cte.tomadorCnpj))
    .filter(Boolean)));
}

/**
 * Reconciliar dados automáticos do XML sem substituir o que o usuário já digitou.
 * @param ctesAgora CT-es depois de importar/remover.
 * @param ctesAntes CT-es vinculados antes da ação (para remover sugestões antigas).
 * @param atual Campos presentes no formulário, com prioridade para edição manual.
 */
export function reconciliarContratantesCte<T extends string>(
  ctesAgora: readonly CteComTomador[],
  ctesAntes: readonly CteComTomador[],
  atual: EstadoContratantes<T>,
): EstadoContratantes<T> {
  const listaAtual = tomadores(ctesAgora);
  const listaAnterior = new Set(tomadores(ctesAntes));
  const documentoManual = documento(atual.contratanteCnpj);
  // Campo explicitamente informado, até se incompleto, nunca é sobrescrito.
  const principal = documentoManual || listaAtual[0] || '';
  const tomadorPrincipal = ctesAgora.find(
    cte => documentoCompleto(cte.tomadorCnpj) === principal,
  );
  const razaoSocial = atual.contratanteRazaoSocial.trim() ||
    (tomadorPrincipal?.tomadorNome ?? '').trim();
  // Itens que não pertenciam a XML anterior são tratados como manuais.
  const manuais = lista(atual.cnpjsCargaFracionada)
    .filter(doc => !listaAnterior.has(doc));
  const candidatos = listaAtual.filter(doc => doc !== principal);
  const adicionais = Array.from(new Set([...manuais, ...candidatos]))
    .filter(doc => doc !== principal);
  // A inferência só parte do padrão LOTACAO; não muda escolha explícita TAC_AGREGADO.
  const tipoOperacao = (atual.tipoOperacao === 'LOTACAO' &&
    ctesAgora.length > 1 && listaAtual.length > 1
      ? 'FRACIONADA'
      : atual.tipoOperacao) as T;
  return {
    contratanteCnpj: principal,
    contratanteRazaoSocial: razaoSocial,
    cnpjsCargaFracionada: adicionais.join(', '),
    tipoOperacao,
  };
}
