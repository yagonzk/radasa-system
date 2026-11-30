/** Contratantes declarados MANUALMENTE para a operação CIOT.
 * Nunca deduzir contratantes a partir de tomador/remetente de CT-e.
 */
export function apenasNumerosDocumento(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

/** Aceita lista separada por vírgula, ponto e vírgula ou quebra de linha. */
export function documentosUnicos(value: string | null | undefined): string[] {
  return Array.from(new Set(
    String(value ?? "")
      .split(/[,;\r\n]+/)
      .map(apenasNumerosDocumento)
      .filter(Boolean),
  ));
}

/** B119: o principal fica SOMENTE em CpfCnpjContratante.
 * Preserva adicionais distintos do principal, inclusive de rascunhos antigos.
 * Não cria documentos, não busca dados do XML e não modifica o banco.
 */
export function contratantesAdicionaisValidos(
  documentosManuais: string | null | undefined,
  documentoPrincipal: string | null | undefined,
): string[] {
  const principal = apenasNumerosDocumento(documentoPrincipal);
  return documentosUnicos(documentosManuais).filter((doc) => doc !== principal);
}

/** Para a fracionada, ao menos um outro CPF/CNPJ válido deve ser informado.
 * Essa validação é executada também no backend ANTES de chamar a ANTT.
 */
export function pendenciasContratantesFracionada(
  documentoPrincipal: string | null | undefined,
  documentosManuais: string | null | undefined,
): string[] {
  const outros = contratantesAdicionaisValidos(documentosManuais, documentoPrincipal);
  const pendencias: string[] = [];
  if (outros.length === 0) {
    pendencias.push("Carga fracionada: informe pelo menos um outro contratante diferente do principal.");
  }
  if (outros.some((doc) => doc.length !== 11 && doc.length !== 14)) {
    pendencias.push("Carga fracionada: cada contratante adicional precisa ter CPF/CNPJ com 11 ou 14 dígitos.");
  }
  return pendencias;
}
