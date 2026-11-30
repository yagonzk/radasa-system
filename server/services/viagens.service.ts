import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";
import { parseDateOnly } from "../utils/date.js";
import { created, dateOnly, number } from "../utils/serialize.js";
import { createHash } from "node:crypto";
import { valorComissaoPorDestino, resolverAtualizacaoComissaoViagem } from "../utils/comissao.js";
import { assertEditVersion, diffIds, runWithConcurrency } from "../utils/concurrency.js";

const serialize = (item: any) => {
  const despesas = Array.isArray(item.despesasExtrato) ? item.despesasExtrato : [];
  const pedagioImportado = despesas.filter((x: any) => x.tipo === "PEDAGIO").reduce((s: number, x: any) => s + number(x.valor), 0);
  const chapaImportada = despesas.filter((x: any) => x.tipo === "CHAPA").reduce((s: number, x: any) => s + number(x.valor), 0);
  const valorPedagioManual = number(item.valorPedagio);
  const valorChapaManual = number(item.valorChapa);
  const abastecimentosVinculados = Array.isArray(item.abastecimentosVinculados)
    ? item.abastecimentosVinculados.map((link: any) => ({
        abastecimentoId: link.abastecimentoId,
        valorVinculado: number(link.valorVinculado),
        abastecimento: link.abastecimento ? {
          id: link.abastecimento.id,
          numeroNfe: link.abastecimento.numeroNfe,
          serieNfe: link.abastecimento.serieNfe,
          chaveNfe: link.abastecimento.chaveNfe,
          emitenteRazaoSocial: link.abastecimento.emitenteRazaoSocial,
          emitenteNomeFantasia: link.abastecimento.emitenteNomeFantasia,
          emitenteCnpj: link.abastecimento.emitenteCnpj,
          valorTotal: number(link.abastecimento.valorTotal),
          dataEmissao: dateOnly(link.abastecimento.dataEmissao),
        } : undefined,
      }))
    : [];
  const abastecimentoIds = abastecimentosVinculados.length
    ? abastecimentosVinculados.map((link: any) => link.abastecimentoId)
    : (item.abastecimentoId ? [item.abastecimentoId] : []);
  // Os vÃ­nculos sÃ£o a fonte de verdade do combustÃ­vel da viagem. Isso evita
  // exibir R$ 0,00 quando o campo legado valorAbastecimento ficou desatualizado.
  const valorAbastecimentoVinculado = abastecimentosVinculados.reduce(
    (total: number, link: any) => total + number(link.abastecimento?.valorTotal ?? link.valorVinculado),
    0,
  );
  return {
    ...item,
    abastecimentoIds,
    abastecimentosVinculados,
    valorFrete: number(item.valorFrete), distanciaKm: number(item.distanciaKm),
    valorPedagioManual, valorChapaManual,
    valorPedagioImportado: pedagioImportado, valorChapaImportado: chapaImportada,
    valorPedagio: valorPedagioManual + pedagioImportado, valorDiaria: number(item.valorDiaria),
    valorAbastecimento: abastecimentosVinculados.length ? valorAbastecimentoVinculado : number(item.valorAbastecimento), abastecimentoId: item.abastecimentoId ?? null, valorComissao: number(item.valorComissao), valorChapa: valorChapaManual + chapaImportada,
    valorMulta: number(item.valorMulta), custoExtraTag: String(item.custoExtraTag || ""), valorCustoExtra: number(item.valorCustoExtra),
    despesasExtrato: despesas.map((x: any) => ({ ...x, valor: number(x.valor), data: dateOnly(x.data), createdAt: created(x.createdAt) })),
    kmSaida: item.kmSaida == null ? null : number(item.kmSaida), kmChegada: item.kmChegada == null ? null : number(item.kmChegada),
    dataManifesto: dateOnly(item.dataManifesto),
    dataSaida: item.dataSaida ? item.dataSaida.toISOString() : null,
    previsaoChegada: item.previsaoChegada ? item.previsaoChegada.toISOString() : null,
    dataChegada: item.dataChegada ? item.dataChegada.toISOString() : null,
    createdAt: created(item.createdAt),
  };
};
const data = (input: any) => {
  const result: any = {
    ...input,
    ...(Object.prototype.hasOwnProperty.call(input, "dataManifesto")
      ? { dataManifesto: parseDateOnly(input.dataManifesto) }
      : {}),
    createdAt: input.createdAt ? new Date(input.createdAt) : undefined,
  };

  // Acerto de Viagem: origem padronizada e situação definida pelo formulário.
  result.cidadeOrigem = "Ipiranga do Norte, MT";
  if (input.situacaoAcerto) {
    result.status = input.situacaoAcerto === "CONCLUIDO" ? "FINALIZADA" : "EM_TRANSITO";
  } else {
    delete result.status;
  }
  delete result.situacaoAcerto;
  // Controle de concorrÃªncia Ã© gerenciado exclusivamente pelo servidor.
  delete result.editVersion;

  // Cliente foi removido do formulÃ¡rio de Viagens. NÃ£o force clienteId=null em ediÃ§Ãµes:
  // bases antigas podem conservar um vÃ­nculo legado e o UPDATE deve preservar esse valor.
  if (!Object.prototype.hasOwnProperty.call(input, "clienteId")) delete result.clienteId;

  // A timeline operacional foi removida do cadastro de viagens.
  // SÃ³ altera estes campos em chamadas legadas que os enviarem explicitamente.
  if (Object.prototype.hasOwnProperty.call(input, "dataSaida")) result.dataSaida = input.dataSaida ? new Date(input.dataSaida) : null;
  if (Object.prototype.hasOwnProperty.call(input, "previsaoChegada")) result.previsaoChegada = input.previsaoChegada ? new Date(input.previsaoChegada) : null;
  if (Object.prototype.hasOwnProperty.call(input, "dataChegada")) result.dataChegada = input.dataChegada ? new Date(input.dataChegada) : null;
  if (Object.prototype.hasOwnProperty.call(input, "kmSaida")) result.kmSaida = input.kmSaida === "" || input.kmSaida == null ? null : input.kmSaida;
  if (Object.prototype.hasOwnProperty.call(input, "kmChegada")) result.kmChegada = input.kmChegada === "" || input.kmChegada == null ? null : input.kmChegada;

  return result;
};

async function ensureMotoristaDisponivel(
  motoristaId: string,
  viagemId?: string,
  motoristaAtualId?: string | null,
  db: any = prisma,
) {
  const motorista = await db.motorista.findUnique({
    where: { id: motoristaId },
    select: { status: true },
  });
  if (!motorista) throw new AppError(404, "Motorista nÃ£o encontrado.");
  if (motorista.status === "ATIVO") return;

  if (viagemId && motoristaAtualId === motoristaId) return;

  throw new AppError(409, "Motorista demitido nÃ£o pode ser selecionado em uma nova viagem.");
}


const normalizeText = (value: unknown) => String(value ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(/\s+/g, " ").trim();

const parseMoneyBR = (value: unknown) => {
  if (typeof value === "number") return Number.isFinite(value) ? Math.abs(value) : 0;

  let raw = String(value ?? "")
    .replace(/-?R\$/gi, "")
    .replace(/\s/g, "")
    .replace(/[^0-9,.-]/g, "");
  if (!raw) return 0;

  const negative = raw.startsWith("-");
  raw = raw.replace(/-/g, "");

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let normalized = raw;

  if (lastComma >= 0 && lastDot >= 0) {
    // O Ãºltimo separador Ã© o decimal; o outro Ã© separador de milhar.
    if (lastComma > lastDot) normalized = raw.replace(/\./g, "").replace(",", ".");
    else normalized = raw.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // Formato brasileiro: 385,60 / 3.856,00.
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (lastDot >= 0) {
    const parts = raw.split(".");
    const decimalDigits = parts[parts.length - 1]?.length ?? 0;
    if (parts.length === 2 && decimalDigits >= 1 && decimalDigits <= 2) {
      // Planilhas XLSX podem chegar como 385.6 ou 385.60 mesmo no locale pt-BR.
      normalized = raw;
    } else {
      // 3.856 ou 1.234.567 sem vÃ­rgula: tratar como separador de milhar.
      normalized = raw.replace(/\./g, "");
    }
  }

  const n = Number(normalized);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(negative ? -n : n);
};

const parseTruckPagCsv = (text: string) => {
  const lines = String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = lines.findIndex((line) => line.startsWith("Data;Hora;LanÃ§amento;Colaborador;DescriÃ§Ã£o;Valor;"));
  if (header < 0) throw new AppError(400, "Arquivo TruckPag invÃ¡lido: cabeÃ§alho nÃ£o encontrado.");
  const rows: any[] = [];
  for (const line of lines.slice(header + 1)) {
    if (!line.trim()) continue;
    const cols = line.split(";");
    if (cols.length < 6) continue;
    rows.push({ data: cols[0]?.trim(), hora: cols[1]?.trim(), lancamento: cols[2]?.trim(), colaborador: cols[3]?.trim(), descricao: cols[4]?.trim(), valor: cols[5]?.trim() });
  }
  return rows;
};

const classifyTruckPag = (row: any) => {
  if (normalizeText(row.lancamento) !== "SAIDA") return "IGNORAR";
  const valor = parseMoneyBR(row.valor);
  const desc = normalizeText(row.descricao);
  if (Math.abs(valor - 248) < 0.001) return "IGNORAR";
  if (desc.includes("PIX ENVIADO") && [150, 300, 600].some((v) => Math.abs(valor - v) < 0.001)) return "CHAPA";
  // PedÃ¡gio sÃ³ pode ser classificado quando o estabelecimento/descriÃ§Ã£o identifica
  // explicitamente uma concessionÃ¡ria ou praÃ§a conhecida. Valor baixo, sozinho, NÃƒO
  // Ã© evidÃªncia de pedÃ¡gio (PIX, restaurante e outras compras pequenas causavam
  // somas indevidas de R$ 1.000+ em uma Ãºnica viagem).
  const tollTerms = [
    "VIA BRASIL", "VIANORTESUL", "APASI CONCESSIONARIA", "CONCESSIONARIA ROTA",
    "ROTA DO OESTE", "ADMINISTRADORA DE PEDA", "ASSOCIACAO WAYMAR", "WAY 306",
    "NOVA ROTA DO OESTE", "MORRO DA MESA", "VIA 040", "ECOVIAS", "CCR"
  ];
  if (tollTerms.some((term) => desc.includes(term))) return "PEDAGIO";
  return "IGNORAR";
};

const parseBrDate = (value: string) => {
  const [d, m, y] = String(value).split("/").map(Number);
  if (!d || !m || !y) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return Number.isNaN(date.getTime()) ? null : date;
};


const normalizePlate = (value: unknown) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const parseImportDate = (value: unknown) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const br = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (br) return new Date(Date.UTC(Number(br[3]), Number(br[2]) - 1, Number(br[1])));
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
  return null;
};

const optionalMoney = (row: any, keys: string[]) => {
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(row ?? {}, key)) continue;
    const value = row?.[key];
    if (value === "" || value == null) return null;
    if (typeof value === "number") return Number.isFinite(value) ? Math.abs(value) : null;
    return parseMoneyBR(value);
  }
  return null;
};


const normalizeCidade = (value: unknown) => normalizeText(value).replace(/\s*[\/,-]?\s*(MT|PA)$/i, "").trim();

async function resolverCustosAutomaticosViagem(input: any, atual?: any, db: any = prisma) {
  const inputTemLista = Object.prototype.hasOwnProperty.call(input, "abastecimentoIds");
  const inputTemLegado = Object.prototype.hasOwnProperty.call(input, "abastecimentoId");
  const atuais = Array.isArray(atual?.abastecimentosVinculados)
    ? atual.abastecimentosVinculados.map((link: any) => String(link.abastecimentoId))
    : (atual?.abastecimentoId ? [String(atual.abastecimentoId)] : []);

  const idsBrutos = inputTemLista
    ? input.abastecimentoIds
    : inputTemLegado
      ? (input.abastecimentoId ? [input.abastecimentoId] : [])
      : atuais;
  const abastecimentoIds = Array.from(new Set((Array.isArray(idsBrutos) ? idsBrutos : []).map((id) => String(id)).filter(Boolean)));
  const placa = String(input.placa ?? atual?.placa ?? "");

  const abastecimentosSelecionados = abastecimentoIds.length
    ? await db.abastecimento.findMany({
        where: { id: { in: abastecimentoIds } },
        select: { id: true, valorTotal: true, veiculo: { select: { placa: true } } },
      })
    : [];

  if (abastecimentosSelecionados.length !== abastecimentoIds.length) {
    throw new AppError(404, "Um ou mais abastecimentos selecionados nÃ£o foram encontrados.");
  }
  const abastecimentoOutraPlaca = abastecimentosSelecionados.find(
    (abastecimento: any) => normalizePlate(abastecimento.veiculo.placa) !== normalizePlate(placa),
  );
  if (abastecimentoOutraPlaca) {
    throw new AppError(409, "Todos os abastecimentos selecionados devem pertencer Ã  mesma placa da viagem.");
  }

  const valorAbastecimento = abastecimentosSelecionados.reduce((total: number, abastecimento: any) => total + number(abastecimento.valorTotal), 0);

  const cidadeEntrega = String(input.cidadeEntrega ?? atual?.cidadeEntrega ?? "");
  const locais = await db.local.findMany({ select: { cidade: true, uf: true, valorComissao: true, createdAt: true } });
  const local = locais.find((item: any) => normalizeCidade(item.cidade) === normalizeCidade(cidadeEntrega));
  const dataViagem = input.dataManifesto ?? atual?.dataManifesto;
  const mesmoDestino = Boolean(atual) && normalizeCidade(atual.cidadeEntrega) === normalizeCidade(cidadeEntrega);
  const mesmaData = Boolean(atual) && dateOnly(atual.dataManifesto) === dateOnly(
    typeof dataViagem === "string" ? parseDateOnly(dataViagem) : dataViagem,
  );
  // Editar despesas ou valores de frete não muda a comissão histórica já registrada.
  // A comissão da viagem não muda ao editar outras despesas. Uma opção
  // explícita na tela permite corrigir este acerto para a tarifa vigente.
  const comissaoTabela = local ? valorComissaoPorDestino({
    cidade: local.cidade, uf: local.uf, valorLegado: number(local.valorComissao),
    localCreatedAt: (local as any).createdAt, dataViagem,
  }) : 0;
  const valorComissao = resolverAtualizacaoComissaoViagem({
    comissaoTabela,
    comissaoRegistrada: number(atual?.valorComissao),
    comissaoRecebida: input.valorComissao,
    dataViagem,
    mesmoDestino,
    mesmaData,
  });

  return { abastecimentoIds, abastecimentosSelecionados, valorAbastecimento, valorComissao };
}

const fingerprintExpense = (row: any, tipo: string) => createHash("sha256")
  .update([row.data, row.hora, row.colaborador, row.descricao, parseMoneyBR(row.valor).toFixed(2), tipo].join("|"))
  .digest("hex");

function listDateRange(query?: Record<string, unknown>) {
  const from = typeof query?.from === "string" && query.from ? parseDateOnly(query.from) : undefined;
  const to = typeof query?.to === "string" && query.to ? parseDateOnly(query.to) : undefined;
  return from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;
}

const viagemInclude = {
  despesasExtrato: true,
  abastecimentosVinculados: {
    include: {
      abastecimento: {
        select: {
          id: true, numeroNfe: true, serieNfe: true, chaveNfe: true,
          emitenteRazaoSocial: true, emitenteNomeFantasia: true, emitenteCnpj: true,
          valorTotal: true, dataEmissao: true,
        },
      },
    },
  },
} as const;


const viagemListInclude = {
  despesasExtrato: {
    select: {
      id: true,
      viagemId: true,
      tipo: true,
      data: true,
      hora: true,
      valor: true,
      descricao: true,
      colaborador: true,
      origem: true,
      fingerprint: true,
      createdAt: true,
    },
  },
  abastecimentosVinculados: {
    select: {
      abastecimentoId: true,
      valorVinculado: true,
    },
  },
} as const;
export const viagensService = {
  async alterarSituacao(id: string, situacao: "EM_ABERTO" | "CONCLUIDO", editVersion: number) {
    const result = await prisma.viagem.updateMany({
      where: { id, editVersion },
      data: { status: situacao === "CONCLUIDO" ? "FINALIZADA" : "EM_TRANSITO", editVersion: { increment: 1 } },
    });
    if (!result.count) {
      const exists = await prisma.viagem.findUnique({ where: { id }, select: { id: true } });
      throw new AppError(exists ? 409 : 404, exists ? "O acerto foi alterado por outra pessoa. Atualize a página." : "Acerto não encontrado.");
    }
    const item = await prisma.viagem.findUnique({ where: { id }, include: viagemInclude });
    return serialize(item);
  },
  async list(query?: Record<string, unknown>) {
    const range = listDateRange(query);
    const rawLimit = Number(query?.limit ?? query?.take ?? 200);
    const take = Math.min(Math.max(Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 200, 1), 300);
    const rawSkip = Number(query?.skip ?? 0);
    const skip = Math.max(Number.isFinite(rawSkip) ? Math.trunc(rawSkip) : 0, 0);

    return (await prisma.viagem.findMany({
      where: range ? { dataManifesto: range } : undefined,
      include: viagemListInclude,
      orderBy: [{ dataManifesto: "desc" }, { createdAt: "desc" }],
      take,
      skip,
    })).map(serialize);
  },
  async get(id: string) { const item = await prisma.viagem.findUnique({ where: { id }, include: viagemInclude }); if (!item) throw new AppError(404, "Viagem nÃ£o encontrada."); return serialize(item); },
  async create(input: any) {
    await ensureMotoristaDisponivel(input.motoristaId);
    const count = await prisma.viagem.count();
    let codigo = input.codigo || `RAD-${String(count + 1).padStart(5, "0")}`;
    while (await prisma.viagem.findFirst({ where: { codigo }, select: { id: true } })) {
      codigo = `RAD-${String(Number(codigo.replace(/\D/g, "")) + 1).padStart(5, "0")}`;
    }
    const custosAutomaticos = await resolverCustosAutomaticosViagem(input);
    const { abastecimentoIds, abastecimentosSelecionados, ...custosViagem } = custosAutomaticos;
    const payload = data(input);
    delete payload.abastecimentoIds;
    const item = await prisma.$transaction(async (tx) => {
      const createdItem = await tx.viagem.create({
        data: { ...payload, ...custosViagem, abastecimentoId: abastecimentoIds[0] ?? null, codigo },
      });
      if (abastecimentoIds.length) {
        const valores = new Map<string, number>(
          abastecimentosSelecionados.map((abastecimento: any): [string, number] => [
            String(abastecimento.id),
            number(abastecimento.valorTotal),
          ]),
        );
        await tx.viagemAbastecimento.createMany({
          data: abastecimentoIds.map((abastecimentoId) => ({
            viagemId: createdItem.id,
            abastecimentoId,
            valorVinculado: valores.get(abastecimentoId) ?? 0,
          })),
        });
      }
      return createdItem;
    });
    const veiculo=await prisma.veiculo.findFirst({where:{placa:input.placa}});if(veiculo&&["CARREGANDO","EM_TRANSITO"].includes(item.status))await prisma.veiculo.update({where:{id:veiculo.id},data:{situacaoOperacional:"EM_VIAGEM"}}).catch(()=>undefined);
    const completo = await prisma.viagem.findUnique({ where: { id: item.id }, include: viagemInclude });
    return serialize(completo ?? item);
  },
  async update(id: string, input: any) {
    const result = await prisma.$transaction(async (tx) => {
      // Lock no PostgreSQL: protege a mesma viagem mesmo entre isolates diferentes
      // do Cloudflare Worker. RequisiÃ§Ãµes concorrentes ficam serializadas.
      const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT "id" FROM "viagens" WHERE "id" = $1 FOR UPDATE',
        id,
      );
      if (!locked.length) throw new AppError(404, "Viagem nÃ£o encontrada.");

      const atual = await tx.viagem.findUnique({
        where: { id },
        include: { abastecimentosVinculados: { select: { abastecimentoId: true } } },
      });
      if (!atual) throw new AppError(404, "Viagem nÃ£o encontrada.");

      assertEditVersion(Number((atual as any).editVersion ?? 1), input?.editVersion);

      const motoristaId = input.motoristaId ?? atual.motoristaId;
      await ensureMotoristaDisponivel(motoristaId, id, atual.motoristaId, tx);

      const custosAutomaticos = await resolverCustosAutomaticosViagem(input, atual, tx);
      const { abastecimentoIds, abastecimentosSelecionados, ...custosViagem } = custosAutomaticos;
      const { createdAt, id: _id, clienteId: _clienteId, ...rest } = data(input);
      delete rest.abastecimentoIds;

      const currentIds = (atual.abastecimentosVinculados ?? []).map((link) => String(link.abastecimentoId));
      const { toAdd, toRemove } = diffIds(currentIds, abastecimentoIds);

      const updatedItem = await tx.viagem.update({
        where: { id },
        data: {
          ...rest,
          ...custosViagem,
          abastecimentoId: abastecimentoIds[0] ?? null,
          editVersion: { increment: 1 },
        },
      });

      if (toRemove.length) {
        await tx.viagemAbastecimento.deleteMany({
          where: { viagemId: id, abastecimentoId: { in: toRemove } },
        });
      }

      if (toAdd.length) {
        const valores = new Map<string, number>(
          abastecimentosSelecionados.map((abastecimento: any): [string, number] => [
            String(abastecimento.id),
            number(abastecimento.valorTotal),
          ]),
        );
        await tx.viagemAbastecimento.createMany({
          data: toAdd.map((abastecimentoId) => ({
            viagemId: id,
            abastecimentoId,
            valorVinculado: valores.get(abastecimentoId) ?? 0,
          })),
          skipDuplicates: true,
        });
      }

      const sit = ["CARREGANDO", "EM_TRANSITO"].includes(updatedItem.status)
        ? "EM_VIAGEM"
        : ["ENTREGUE", "FINALIZADA", "CANCELADA"].includes(updatedItem.status)
          ? "DISPONIVEL"
          : null;
      if (sit) {
        await tx.veiculo.updateMany({
          where: { placa: updatedItem.placa },
          data: { situacaoOperacional: sit as any },
        });
      }

      const completo = await tx.viagem.findUnique({ where: { id }, include: viagemInclude });
      if (!completo) throw new AppError(404, "Viagem nÃ£o encontrada apÃ³s atualizaÃ§Ã£o.");
      return completo;
    }, {
      maxWait: 5_000,
      timeout: 20_000,
    });

    return serialize(result);
  },
  async remove(id: string) { await prisma.viagem.delete({ where: { id } }); },

  async importarCustosPorData(rows: any[]) {
    if (!Array.isArray(rows) || !rows.length) throw new AppError(400, "A planilha nÃ£o possui linhas para importar.");

    const [viagens, motoristas] = await Promise.all([
      prisma.viagem.findMany({
        select: {
          id: true, codigo: true, placa: true, motoristaId: true, dataManifesto: true,
          valorPedagio: true, valorDiaria: true, valorChapa: true,
          despesasExtrato: { select: { tipo: true, valor: true } },
        },
      }),
      prisma.motorista.findMany({ select: { id: true, nome: true } }),
    ]);
    const motoristaNome = new Map(motoristas.map((m) => [m.id, m.nome]));

    let atualizadas = 0;
    const naoEncontradas: any[] = [];
    const ambiguas: any[] = [];
    const erros: any[] = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index] ?? {};
      const dataValue = row.DATA_VIAGEM ?? row.data_viagem ?? row.Data_Viagem ?? row.DATA ?? row.data ?? row["Data da Viagem"] ?? row["Data viagem"];
      const placaValue = row.PLACA ?? row.placa ?? row.Placa;
      const motoristaValue = row.MOTORISTA ?? row.motorista ?? row.Motorista;
      const dataViagem = parseImportDate(dataValue);
      const placaKey = normalizePlate(placaValue);
      const motoristaKey = normalizeText(motoristaValue);
      if (!dataViagem || !placaKey) {
        erros.push({ linha: index + 2, motivo: "Data da viagem ou placa invÃ¡lida.", data: String(dataValue ?? ""), placa: String(placaValue ?? "") });
        continue;
      }

      let candidatos = viagens.filter((v) => v.dataManifesto.getTime() === dataViagem.getTime() && normalizePlate(v.placa) === placaKey);
      if (candidatos.length > 1 && motoristaKey) {
        const porMotorista = candidatos.filter((v) => {
          const nome = normalizeText(motoristaNome.get(v.motoristaId));
          return nome === motoristaKey || nome.includes(motoristaKey) || motoristaKey.includes(nome);
        });
        if (porMotorista.length) candidatos = porMotorista;
      }
      if (!candidatos.length) {
        naoEncontradas.push({ linha: index + 2, data: dateOnly(dataViagem), placa: String(placaValue ?? ""), motorista: String(motoristaValue ?? "") });
        continue;
      }
      if (candidatos.length > 1) {
        ambiguas.push({ linha: index + 2, data: dateOnly(dataViagem), placa: String(placaValue ?? ""), motorista: String(motoristaValue ?? ""), viagens: candidatos.map((v) => v.codigo || v.id) });
        continue;
      }

      const viagem = candidatos[0];
      const diaria = optionalMoney(row, ["DIARIA", "diaria", "DiÃ¡ria", "DIÃRIA", "valorDiaria", "VALOR_DIARIA"]);
      const chapa = optionalMoney(row, ["CHAPA", "chapa", "Chapa", "valorChapa", "VALOR_CHAPA"]);
      const pedagio = optionalMoney(row, ["PEDAGIO", "pedagio", "PedÃ¡gio", "PEDÃGIO", "valorPedagio", "VALOR_PEDAGIO"]);
      if (diaria == null && chapa == null && pedagio == null) {
        erros.push({ linha: index + 2, motivo: "Nenhum valor de diÃ¡ria, chapa ou pedÃ¡gio encontrado." });
        continue;
      }

      const updateData: any = {};
      if (diaria != null) updateData.valorDiaria = diaria;
      if (pedagio != null) updateData.valorPedagio = pedagio;
      if (chapa != null) updateData.valorChapa = chapa;

      // A planilha de Acerto de Viagens Ã© a fonte de verdade para estes trÃªs campos.
      // Se a viagem jÃ¡ possuir lanÃ§amentos TruckPag classificados anteriormente,
      // removemos apenas o tipo que estÃ¡ sendo sobrescrito para impedir soma dupla.
      // Assim, PEDAGIO=345,00 na planilha sempre termina em R$ 345,00 na viagem,
      // mesmo que uma importaÃ§Ã£o antiga tenha associado lanÃ§amentos incorretos.
      await prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          'SELECT "id" FROM "viagens" WHERE "id" = $1 FOR UPDATE',
          viagem.id,
        );
        const tiposParaLimpar: string[] = [];
        if (pedagio != null) tiposParaLimpar.push("PEDAGIO");
        if (chapa != null) tiposParaLimpar.push("CHAPA");
        if (tiposParaLimpar.length) {
          await tx.viagemDespesaExtrato.deleteMany({
            where: { viagemId: viagem.id, tipo: { in: tiposParaLimpar } },
          });
        }
        await tx.viagem.update({
          where: { id: viagem.id },
          data: { ...updateData, editVersion: { increment: 1 } },
        });
      }, { maxWait: 5_000, timeout: 20_000 });
      atualizadas += 1;
    }

    return {
      atualizadas,
      naoEncontradas,
      ambiguas,
      erros,
      totalLinhas: rows.length,
      mensagem: `${atualizadas} viagem(ns) atualizada(s) automaticamente por data e placa.`,
    };
  },

  async previewExtratoTruckPag(arquivos: Array<{ nome?: string; texto?: string }>) {
    if (!Array.isArray(arquivos) || !arquivos.length) throw new AppError(400, "Selecione ao menos um extrato TruckPag.");
    const [motoristas, viagens, fingerprints] = await runWithConcurrency([
      () => prisma.motorista.findMany({ select: { id: true, nome: true } }),
      () => prisma.viagem.findMany({ select: { id: true, codigo: true, motoristaId: true, placa: true, dataManifesto: true }, orderBy: { dataManifesto: "asc" } }),
      () => prisma.viagemDespesaExtrato.findMany({ select: { fingerprint: true } }),
    ] as const, 2);
    const existing = new Set(fingerprints.map((x) => x.fingerprint));
    const items: any[] = [];
    let ignorados = 0;
    for (const arquivo of arquivos) {
      for (const row of parseTruckPagCsv(String(arquivo?.texto ?? ""))) {
        const tipo = classifyTruckPag(row);
        if (tipo === "IGNORAR") { ignorados += 1; continue; }
        const data = parseBrDate(row.data);
        if (!data) { ignorados += 1; continue; }
        const colaboradorNome = String(row.colaborador ?? "").split(" - Conta:")[0].trim();
        const colaboradorKey = normalizeText(colaboradorNome);
        const motorista = motoristas
          .map((m) => { const key = normalizeText(m.nome); const first = key.split(" ")[0]; let score = key === colaboradorKey ? 100 : 0; if (!score && first && colaboradorKey.includes(first)) score = 50 + first.length; return { ...m, score }; })
          .sort((a, b) => b.score - a.score)[0];
        const candidates = motorista?.score
          ? viagens.filter((v) => v.motoristaId === motorista.id && v.dataManifesto.getTime() <= data.getTime())
          : [];
        const candidate = candidates[candidates.length - 1];
        const gapDays = candidate ? Math.floor((data.getTime() - candidate.dataManifesto.getTime()) / 86400000) : null;
        const viagem = candidate && gapDays !== null && gapDays <= 10 ? candidate : null;
        const fingerprint = fingerprintExpense(row, tipo);
        items.push({
          fingerprint, arquivo: arquivo?.nome || "Extrato", data: dateOnly(data), hora: row.hora || "", tipo, valor: parseMoneyBR(row.valor),
          descricao: row.descricao || "", colaborador: colaboradorNome, motoristaId: motorista?.score ? motorista.id : null,
          viagemId: viagem?.id || null, viagemCodigo: viagem?.codigo || null, viagemData: viagem ? dateOnly(viagem.dataManifesto) : null, placa: viagem?.placa || null,
          diasDesdeInicio: viagem ? gapDays : null, duplicado: existing.has(fingerprint), status: existing.has(fingerprint) ? "DUPLICADO" : viagem ? "VINCULADO" : "REVISAR",
        });
      }
    }
    return {
      items,
      resumo: {
        total: items.length, ignorados, duplicados: items.filter((x) => x.duplicado).length, vinculados: items.filter((x) => x.status === "VINCULADO").length, revisar: items.filter((x) => x.status === "REVISAR").length,
        pedagios: items.filter((x) => x.tipo === "PEDAGIO").length, valorPedagios: items.filter((x) => x.tipo === "PEDAGIO").reduce((s, x) => s + x.valor, 0),
        chapas: items.filter((x) => x.tipo === "CHAPA").length, valorChapas: items.filter((x) => x.tipo === "CHAPA").reduce((s, x) => s + x.valor, 0),
      },
    };
  },
  async importarExtratoTruckPag(items: any[]) {
    if (!Array.isArray(items) || !items.length) throw new AppError(400, "Nenhum lanÃ§amento selecionado.");
    const valid = items.filter((x) => x?.viagemId && ["PEDAGIO", "CHAPA"].includes(String(x?.tipo)));
    if (!valid.length) throw new AppError(400, "Nenhum lanÃ§amento estÃ¡ vinculado a uma viagem.");
    const viagemIds = Array.from(new Set(valid.map((x) => String(x.viagemId))));
    const viagens = await prisma.viagem.findMany({ where: { id: { in: viagemIds } }, select: { id: true } });
    const allowed = new Set(viagens.map((v) => v.id));
    let importados = 0, duplicados = 0;
    for (const x of valid) {
      if (!allowed.has(String(x.viagemId))) continue;
      try {
        await prisma.viagemDespesaExtrato.create({ data: { viagemId: String(x.viagemId), tipo: String(x.tipo), data: parseDateOnly(String(x.data)), hora: String(x.hora || ""), valor: Number(x.valor || 0), descricao: String(x.descricao || ""), colaborador: String(x.colaborador || ""), origem: "TRUCKPAG", fingerprint: String(x.fingerprint) } });
        importados += 1;
      } catch (error: any) {
        if (String(error?.code) === "P2002") duplicados += 1; else throw error;
      }
    }
    return { importados, duplicados };
  },
  async despesasExtrato(id: string) {
    const rows = await prisma.viagemDespesaExtrato.findMany({ where: { viagemId: id }, orderBy: [{ data: "asc" }, { hora: "asc" }] });
    return rows.map((x) => ({ ...x, valor: number(x.valor), data: dateOnly(x.data), createdAt: created(x.createdAt) }));
  },
  async rentabilidade(id: string) {
    const viagem = await prisma.viagem.findUnique({
      where: { id },
      include: {
        abastecimentosVinculados: {
          include: { abastecimento: { select: { valorTotal: true } } },
        },
      },
    });
    if (!viagem) throw new AppError(404, "Viagem nÃ£o encontrada.");

    const lancamentos = await prisma.lancamentoFinanceiro.findMany({
      where: { viagemId: id, status: { not: "CANCELADO" } },
      orderBy: [{ dataCompetencia: "asc" }, { createdAt: "asc" }],
    });

    const frete = number(viagem.valorFrete);
    const combustivelReal = viagem.abastecimentosVinculados.length
      ? viagem.abastecimentosVinculados.reduce(
          (total, link) => total + number(link.abastecimento?.valorTotal ?? link.valorVinculado),
          0,
        )
      : number(viagem.valorAbastecimento);
    // Registros legados podem ter valorComissao=0 mesmo quando a comissÃ£o do
    // destino aparece corretamente na visualizaÃ§Ã£o. A rentabilidade precisa usar
    // a mesma regra de resoluÃ§Ã£o para que Custo Total/Custo por KM nÃ£o fiquem zerados.
    const comissaoPersistida = number(viagem.valorComissao);
    let valorComissaoRentabilidade = comissaoPersistida;
    if (valorComissaoRentabilidade === 0) {
      const locais = await prisma.local.findMany({ select: { cidade: true, uf: true, valorComissao: true, createdAt: true } });
      const localComissao = locais.find((item) => normalizeCidade(item.cidade) === normalizeCidade(viagem.cidadeEntrega));
      if (localComissao) {
        valorComissaoRentabilidade = valorComissaoPorDestino({
          cidade: localComissao.cidade,
          uf: localComissao.uf,
          valorLegado: number(localComissao.valorComissao),
          dataViagem: viagem.dataManifesto,
          localCreatedAt: localComissao.createdAt,
        });
      }
    }

    const extrato = await prisma.viagemDespesaExtrato.findMany({ where: { viagemId: id }, select: { tipo: true, valor: true } });
    const pedagioImportado = extrato.filter((x) => x.tipo === "PEDAGIO").reduce((s, x) => s + number(x.valor), 0);
    const chapaImportada = extrato.filter((x) => x.tipo === "CHAPA").reduce((s, x) => s + number(x.valor), 0);
    const custosBase = [
      { categoria: "CombustÃ­vel", valor: combustivelReal },
      { categoria: "PedÃ¡gio", valor: number(viagem.valorPedagio) + pedagioImportado },
      { categoria: "DiÃ¡ria", valor: number(viagem.valorDiaria) },
      { categoria: "Chapa", valor: number(viagem.valorChapa) + chapaImportada },
      { categoria: "Multas", valor: number(viagem.valorMulta) },
      { categoria: "Custo Extra", valor: number(viagem.valorCustoExtra) },
      { categoria: "ComissÃ£o", valor: valorComissaoRentabilidade },
    ];
    const despesasBase = custosBase.reduce((total, item) => total + item.valor, 0);
    const receitasAdicionais = lancamentos
      .filter((item) => item.tipo === "RECEITA")
      .reduce((total, item) => total + number(item.valor), 0);
    const despesasFinanceiras = lancamentos
      .filter((item) => item.tipo === "DESPESA")
      .reduce((total, item) => total + number(item.valor), 0);
    const receitaTotal = frete + receitasAdicionais;
    const custoTotal = despesasBase + despesasFinanceiras;
    const lucro = receitaTotal - custoTotal;
    const distanciaPlanejada = number(viagem.distanciaKm);const distanciaReal=viagem.kmSaida!=null&&viagem.kmChegada!=null&&number(viagem.kmChegada)>number(viagem.kmSaida)?number(viagem.kmChegada)-number(viagem.kmSaida):0;const distanciaKm=distanciaReal||distanciaPlanejada;

    return {
      viagemId: id,
      clienteId: viagem.clienteId ?? null,
      receitaFrete: frete,
      receitasAdicionais,
      receitaTotal,
      despesasBase,
      despesasFinanceiras,
      custoTotal,
      lucro,
      margem: receitaTotal > 0 ? (lucro / receitaTotal) * 100 : 0,
      custoKm: distanciaKm > 0 ? custoTotal / distanciaKm : 0,
      lucroKm: distanciaKm > 0 ? lucro / distanciaKm : 0,
      distanciaPlanejada, distanciaReal, combustivelReal,
      custosBase,
      lancamentos: lancamentos.map((item) => ({
        id: item.id,
        tipo: item.tipo,
        descricao: item.descricao,
        categoria: item.categoria,
        valor: number(item.valor),
        status: item.status,
        dataCompetencia: dateOnly(item.dataCompetencia),
      })),
    };
  },
};

