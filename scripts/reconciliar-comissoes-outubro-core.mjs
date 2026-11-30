export const DATA_VIGENCIA = '2026-10-01';
export const DE = 275;
export const PARA = 300;

export function diaISO(valor) {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? '' : valor.toISOString().slice(0, 10);
  const texto = String(valor ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(texto)) return texto.slice(0, 10);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : '';
}

export function cidadeNormalizada(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/\s*[,/\-]\s*[A-Z]{2}\s*$/, '')
    .replace(/\s+/g, ' ').trim();
}

export function ufExplicita(valor) {
  const m = String(valor ?? '').trim().match(/[,/\-]\s*([A-Za-z]{2})\s*$/);
  return m ? m[1].toUpperCase() : '';
}

export function destinarComissao(viagem, locais, fechamentos = []) {
  const dia = diaISO(viagem.dataManifesto);
  const valor = Number(viagem.valorComissao);
  if (!dia || dia < DATA_VIGENCIA) return { atualizar: false, motivo: 'ANTES_DA_VIGENCIA' };
  if (Math.abs(valor - DE) > 0.005) return { atualizar: false, motivo: 'VALOR_NAO_EH_275' };

  const destino = cidadeNormalizada(viagem.cidadeEntrega);
  if (!destino) return { atualizar: false, motivo: 'DESTINO_VAZIO' };
  if (destino === 'COLNIZA') return { atualizar: false, motivo: 'COLNIZA' };

  const ufViagem = ufExplicita(viagem.cidadeEntrega);
  const encontradas = locais.filter(local => cidadeNormalizada(local.cidade) === destino)
    .filter(local => !ufViagem || !local.uf || String(local.uf).toUpperCase() === ufViagem);
  if (encontradas.length !== 1) {
    return { atualizar: false, motivo: encontradas.length ? 'DESTINO_AMBIGUO' : 'DESTINO_SEM_CADASTRO' };
  }
  const local = encontradas[0];
  const uf = ufViagem || String(local.uf ?? '').trim().toUpperCase() || ufExplicita(local.cidade);
  if (ufViagem && local.uf && String(local.uf).trim().toUpperCase() !== ufViagem) {
    return { atualizar: false, motivo: 'UF_CONFLITANTE' };
  }
  if (uf === 'PA') return { atualizar: false, motivo: 'PARA' };
  // Nas bases antigas, cadastro sem UF e R$300 significava 'Pará'.
  const criado = diaISO(local.createdAt);
  if (!uf && Math.abs(Number(local.valorComissao) - PARA) < 0.005 && (!criado || criado < DATA_VIGENCIA)) {
    return { atualizar: false, motivo: 'POSSIVEL_PARA_LEGADO' };
  }
  if (fechamentos.some(f => f.motoristaId === viagem.motoristaId
      && diaISO(f.dataInicio) <= dia && dia <= diaISO(f.dataFim))) {
    return { atualizar: false, motivo: 'HOLERITE_EXISTENTE' };
  }
  return { atualizar: true, motivo: 'OUTROS_PENDENTE_0110', local: local.cidade };
}
