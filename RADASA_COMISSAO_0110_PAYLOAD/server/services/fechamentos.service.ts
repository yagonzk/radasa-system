import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";
import { parseDateOnly } from "../utils/date.js";
import { created, dateOnly, number } from "../utils/serialize.js";
import { valorComissaoPorDestino } from "../utils/comissao.js";

const include = { viagens: { select: { localId: true, quantidade: true, dataViagem: true } } } as const;

function listDateRange(query?: Record<string, unknown>) {
  const from = typeof query?.from === "string" && query.from ? parseDateOnly(query.from) : undefined;
  const to = typeof query?.to === "string" && query.to ? parseDateOnly(query.to) : undefined;
  return from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;
}

const serialize = (item: any) => ({
  id: item.id,
  motoristaId: item.motoristaId,
  dataInicio: dateOnly(item.dataInicio),
  dataFim: dateOnly(item.dataFim),
  viagens: item.viagens.map((v: any) => ({
    localId: v.localId,
    quantidade: v.quantidade,
    dataViagem: v.dataViagem ? dateOnly(v.dataViagem) : undefined,
  })),
  salarioFixo: number(item.salarioFixo),
  valorComissoes: number(item.valorComissoes),
  valorTotal: number(item.valorTotal),
  createdAt: created(item.createdAt),
});

const nested = (input: any) =>
  input.viagens.map((v: any) => ({
    localId: v.localId,
    quantidade: 1,
    dataViagem: v.dataViagem ? parseDateOnly(v.dataViagem) : null,
  }));

async function calcularValorComissoes(viagens: Array<{ localId: string; quantidade: number; dataViagem?: string | null }>, dataReferencia: string, motoristaId: string) {
  const localIds = Array.from(new Set(viagens.map((viagem) => viagem.localId)));
  const locais = await prisma.local.findMany({
    where: { id: { in: localIds } },
    select: { id: true, cidade: true, uf: true, valorComissao: true, createdAt: true },
  });

  if (locais.length !== localIds.length) {
    throw new AppError(400, "Um ou mais locais selecionados não foram encontrados.");
  }

  const locaisPorId = new Map(locais.map((local) => [local.id, local]));
  const datas = Array.from(new Set(viagens.map((v) => v.dataViagem).filter((v): v is string => Boolean(v))));
  // Para holerites novos referentes a viagens antigas, a comissão da viagem já
  // lançada prevalece. O marco de 01/10 não reescreve um acerto de outubro já salvo.
  const historico = datas.length ? await prisma.viagem.findMany({
    where: { motoristaId, dataManifesto: { in: datas.map(parseDateOnly) } },
    select: { cidadeEntrega: true, dataManifesto: true, valorComissao: true },
  }) : [];
  const cidadeKey = (v: unknown) => String(v ?? "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s*[/,\-]\s*[A-Z]{2}\s*$/, "").trim();
  return viagens.reduce((total, viagem) => {
    const local = locaisPorId.get(viagem.localId);
    if (!local) return total;
    const acerto = viagem.dataViagem ? historico.find((v) =>
      dateOnly(v.dataManifesto) === viagem.dataViagem && cidadeKey(v.cidadeEntrega) === cidadeKey(local.cidade),
    ) : undefined;
    const persistida = number(acerto?.valorComissao);
    const valor = acerto && persistida !== 0 ? persistida : valorComissaoPorDestino({
      cidade: local.cidade, uf: local.uf, valorLegado: number(local.valorComissao),
      localCreatedAt: local.createdAt, dataViagem: viagem.dataViagem || dataReferencia,
    });
    return total + valor * viagem.quantidade;
  }, 0);
}

async function ensureMotoristaDisponivel(motoristaId: string, fechamentoId?: string) {
  const motorista = await prisma.motorista.findUnique({
    where: { id: motoristaId },
    select: { status: true, salarioBase: true },
  });
  if (!motorista) throw new AppError(404, "Motorista não encontrado.");
  if (motorista.status === "ATIVO") return motorista;

  if (fechamentoId) {
    const atual = await prisma.fechamento.findUnique({
      where: { id: fechamentoId },
      select: { motoristaId: true },
    });
    if (atual?.motoristaId === motoristaId) return motorista;
  }

  throw new AppError(409, "Motorista demitido não pode ser selecionado em um novo holerite.");
}

export const fechamentosService = {
  async list(query?: Record<string, unknown>) {
    const range = listDateRange(query);
    return (
      await prisma.fechamento.findMany({
        where: range ? { dataInicio: range } : undefined,
        include,
        orderBy: { createdAt: "desc" },
      })
    ).map(serialize);
  },

  async get(id: string) {
    const item = await prisma.fechamento.findUnique({ where: { id }, include });
    if (!item) throw new AppError(404, "Holerite não encontrado.");
    return serialize(item);
  },

  async create(input: any) {
    const motorista = await ensureMotoristaDisponivel(input.motoristaId);
    const valorComissoes = await calcularValorComissoes(input.viagens, input.dataFim, input.motoristaId);
    const salarioFixo = number(motorista.salarioBase);
    const valorTotal = salarioFixo + valorComissoes;

    const item = await prisma.fechamento.create({
      include,
      data: {
        id: input.id,
        motoristaId: input.motoristaId,
        dataInicio: parseDateOnly(input.dataInicio),
        dataFim: parseDateOnly(input.dataFim),
        salarioFixo,
        valorComissoes,
        valorTotal,
        createdAt: input.createdAt ? new Date(input.createdAt) : undefined,
        viagens: { create: nested(input) },
      },
    });
    return serialize(item);
  },

  async update(id: string, input: any) {
    const motorista = await ensureMotoristaDisponivel(input.motoristaId, id);
    const anterior = await prisma.fechamento.findUnique({ where: { id }, include });
    if (!anterior) throw new AppError(404, "Holerite não encontrado.");
    const assinatura = (rows: any[]) => rows.map((v: any) => [
      String(v.localId), Number(v.quantidade ?? 1),
      v.dataViagem ? dateOnly(v.dataViagem instanceof Date ? v.dataViagem : parseDateOnly(v.dataViagem)) : "",
    ].join("|")).sort().join(";");
    const semMudancaNasViagens = anterior.motoristaId === input.motoristaId
      && dateOnly(anterior.dataInicio) === input.dataInicio
      && dateOnly(anterior.dataFim) === input.dataFim
      && assinatura(anterior.viagens) === assinatura(input.viagens);
    const valorComissoes = semMudancaNasViagens
      ? number(anterior.valorComissoes)
      : await calcularValorComissoes(input.viagens, input.dataFim, input.motoristaId);
    const salarioFixo = semMudancaNasViagens ? number(anterior.salarioFixo) : number(motorista.salarioBase);
    const valorTotal = semMudancaNasViagens ? number(anterior.valorTotal) : salarioFixo + valorComissoes;

    const item = await prisma.$transaction(async (tx: any) => {
      await tx.fechamentoViagem.deleteMany({ where: { fechamentoId: id } });
      return tx.fechamento.update({
        where: { id },
        include,
        data: {
          motoristaId: input.motoristaId,
          dataInicio: parseDateOnly(input.dataInicio),
          dataFim: parseDateOnly(input.dataFim),
          salarioFixo,
          valorComissoes,
          valorTotal,
          viagens: { create: nested(input) },
        },
      });
    });
    return serialize(item);
  },

  async remove(id: string) {
    await prisma.fechamento.delete({ where: { id } });
  },
};
