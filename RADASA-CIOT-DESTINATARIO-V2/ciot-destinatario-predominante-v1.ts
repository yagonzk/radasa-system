/**
 * CT-e predominante por distancia rodoviaria entre os municipios de origem e destino.
 * Dados do destinatario apenas sugerem a identidade; operador confere o contrato real.
 */
export type CteDestino = {
  chave: string;
  origemCidade: string;
  origemUf: string;
  destinoCidade: string;
  destinoUf: string;
  destinatarioCnpj?: string;
  destinatarioNome?: string;
  tomadorCnpj?: string;
  tomadorNome?: string;
};
export type CamposContratante = {
  contratanteCnpj: string;
  contratanteRazaoSocial: string;
  cnpjsCargaFracionada: string;
  tipoOperacao: string;
};
const doc = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const documentoValido = (v: unknown) => {
  const value = doc(v);
  return [11,14].includes(value.length) ? value : '';
};
const normalizar = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
export function rotaCte(cte: CteDestino): string {
  return [cte.origemCidade, cte.origemUf, cte.destinoCidade, cte.destinoUf].map(normalizar).join('|');
}
export function escolherCteMaisDistante<T extends CteDestino>(
  ctes: readonly T[], distancias: Readonly<Record<string, number>>,
): { cte: T | null; distanciaKm: number | null; destinosNaoCalculados: string[] } {
  if (!ctes.length) return {cte:null,distanciaKm:null,destinosNaoCalculados:[]};
  const rotas = [...new Set(ctes.map(rotaCte))];
  if (rotas.length === 1) return {cte:ctes[0], distanciaKm: Number(distancias[rotas[0]]) > 0 ? Number(distancias[rotas[0]]) : null, destinosNaoCalculados:[]};
  const faltantes = rotas.filter(rota => !Number.isFinite(distancias[rota]) || distancias[rota] <= 0);
  // A escolha pela ordem do arquivo ou pelo valor de carga seria falsa quando uma distancia falhar.
  if (faltantes.length) return {cte:null,distanciaKm:null,destinosNaoCalculados:faltantes};
  let principal=ctes[0];
  for (const atual of ctes.slice(1)) {
    if (distancias[rotaCte(atual)] > distancias[rotaCte(principal)]) principal=atual;
  }
  return {cte:principal,distanciaKm:distancias[rotaCte(principal)],destinosNaoCalculados:[]};
}
const docsDe = (v: unknown) => [...new Set(String(v ?? '').split(/[,;\r\n]+/).map(documentoValido).filter(Boolean))];
const nomeIdentico = (a: unknown,b: unknown) => normalizar(a) === normalizar(b);

export function reconciliarDestinatarios<T extends CteDestino, F extends CamposContratante>(
  ctes: readonly T[], anteriores: readonly T[], atual: F, predominante: T,
  edicaoManual = false,
): Pick<F,'contratanteCnpj'|'contratanteRazaoSocial'|'cnpjsCargaFracionada'|'tipoOperacao'> {
  const anterior = new Set(anteriores.flatMap(cte => [documentoValido(cte.destinatarioCnpj), documentoValido(cte.tomadorCnpj)].filter(Boolean)));
  const todosDestinatarios = [...new Set(ctes.map(cte => documentoValido(cte.destinatarioCnpj)).filter(Boolean))];
  const cnpjAtual = doc(atual.contratanteCnpj);
  const identidadeFoiManual = edicaoManual || (!!cnpjAtual && !anterior.has(cnpjAtual));
  const principal = identidadeFoiManual ? cnpjAtual : documentoValido(predominante.destinatarioCnpj);
  const nomesAnteriores = anteriores.flatMap(cte => [cte.destinatarioNome, cte.tomadorNome]).filter(Boolean);
  const nomeAnteriorAutomatico = nomesAnteriores.some(nome => nomeIdentico(nome,atual.contratanteRazaoSocial));
  const nomeAtual = atual.contratanteRazaoSocial.trim();
  const nome = edicaoManual || (identidadeFoiManual && nomeAtual) || (nomeAtual && !nomeAnteriorAutomatico)
    ? nomeAtual : String(predominante.destinatarioNome ?? '').trim();
  const manuais = docsDe(atual.cnpjsCargaFracionada).filter(cnpj => !anterior.has(cnpj));
  const adicionais = [...new Set([...manuais,...todosDestinatarios])].filter(cnpj => cnpj !== principal);
  const tipoOperacao = atual.tipoOperacao === 'LOTACAO' && adicionais.length > 0 && ctes.length > 1
    ? 'FRACIONADA' : atual.tipoOperacao;
  return { contratanteCnpj:principal, contratanteRazaoSocial:nome, cnpjsCargaFracionada:adicionais.join(', '), tipoOperacao } as Pick<F,'contratanteCnpj'|'contratanteRazaoSocial'|'cnpjsCargaFracionada'|'tipoOperacao'>;
}
