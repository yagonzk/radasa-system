import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';
import { movimentoPiscina } from '../services/piscina-stock-core.js';
import {
  assertPiscinaWriteRole,
  hashOperacao,
  PiscinaValidationError,
  validarChaveIdempotencia,
  validarComprovante,
  verificarReenvio,
} from '../services/piscina-security.js';

export const piscinaRoutes = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const money = z.coerce.number().finite().nonnegative().max(1e9);
const qty = z.coerce.number().finite().positive().max(1e9);
const produtoSchema = z.object({
  codigo: z.string().trim().max(60).optional(),
  nome: z.string().trim().min(2).max(180),
  categoria: z.string().trim().max(80).default('Produtos químicos'),
  unidade: z.string().trim().min(1).max(12).default('UN'),
  precoVenda: money.default(0), custo: money.default(0), estoqueMinimo: money.default(0),
});
const movimentoSchema = z.object({
  produtoId: z.string().min(1), tipo: z.enum(['ENTRADA', 'VENDA']),
  quantidade: qty, valorUnitario: money.optional(),
  cliente: z.string().trim().max(180).default(''),
  observacao: z.string().trim().max(400).default(''),
});
const dataHistoricoSchema = z.object({ page: z.coerce.number().int().min(1).max(200000).default(1), limit: z.coerce.number().int().min(1).max(100).default(40) });

function parse<T>(result: { success: true; data: T } | { success: false; error: { issues: unknown } }): T {
  if (!result.success) throw new AppError(400, 'Dados inválidos.', result.error.issues);
  return result.data;
}

const requirePiscinasUser: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(new AppError(401, 'Autenticação obrigatória para dados do Piscinas.'));
  next();
};
const requirePiscinasWrite: RequestHandler = (req, _res, next) => {
  try {
    if (!req.user) throw new AppError(401, 'Autenticação obrigatória.');
    assertPiscinaWriteRole(req.user.role);
    next();
  } catch (error) { next(error instanceof PiscinaValidationError ? new AppError(error.status, error.message) : error); }
};
const ownerIdFrom = (req: { user?: { id: string } }) => req.user!.id;
function operationKeyFrom(req: { get: (header: string) => string | undefined }) {
  try { return validarChaveIdempotencia(req.get('Idempotency-Key')); }
  catch (error) { throw error instanceof PiscinaValidationError ? new AppError(error.status, error.message) : error; }
}
function ensureSameOperation(previousHash: string, nextHash: string) {
  try { verificarReenvio(previousHash, nextHash); }
  catch (error) { throw error instanceof PiscinaValidationError ? new AppError(error.status, error.message) : error; }
}
function uuidCode() { return `PISC-${randomUUID().toUpperCase()}`; }
function isUniqueConstraint(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

piscinaRoutes.use(requirePiscinasUser);
piscinaRoutes.get('/status', (_req, res) => res.json({ status: 'ok', modulo: 'PISCINAS' }));

piscinaRoutes.get('/produtos', asyncHandler(async (req, res) => {
  const produtos = await prisma.piscinaProduto.findMany({ where: { ownerId: ownerIdFrom(req) }, orderBy: { nome: 'asc' } });
  res.json(produtos);
}));

piscinaRoutes.post('/produtos', requirePiscinasWrite, asyncHandler(async (req, res) => {
  const input = parse(produtoSchema.safeParse(req.body));
  const creationKey = `produto:${operationKeyFrom(req)}`;
  const ownerId = ownerIdFrom(req);
  const assertSameProduct = (found: {
    ownerId: string; nome: string; precoVenda: unknown; custo: unknown; estoqueMinimo: unknown; categoria: string; unidade: string;
  }) => {
    if (found.ownerId !== ownerId || found.nome !== input.nome || Number(found.precoVenda) !== input.precoVenda || Number(found.custo) !== input.custo || Number(found.estoqueMinimo) !== input.estoqueMinimo || found.categoria !== input.categoria || found.unidade !== input.unidade) {
      throw new AppError(409, 'Identificador de cadastro já utilizado para outro produto.');
    }
  };
  const existing = await prisma.piscinaProduto.findUnique({ where: { creationKey } });
  if (existing) {
    assertSameProduct(existing);
    return res.status(200).json(existing);
  }
  try {
    const produto = await prisma.piscinaProduto.create({ data: {
      ownerId, creationKey, codigo: uuidCode(), nome: input.nome, categoria: input.categoria,
      unidade: input.unidade, precoVenda: input.precoVenda, custo: input.custo, estoqueMinimo: input.estoqueMinimo,
    } });
    return res.status(201).json(produto);
  } catch (error) {
    if (isUniqueConstraint(error)) {
      const saved = await prisma.piscinaProduto.findUnique({ where: { creationKey } });
      if (saved) { assertSameProduct(saved); return res.status(200).json(saved); }
    }
    throw error;
  }
}));

piscinaRoutes.put('/produtos/:id', requirePiscinasWrite, asyncHandler(async (req, res) => {
  const data = parse(produtoSchema.partial().extend({ ativo: z.boolean().optional() }).safeParse(req.body));
  const ownerId = ownerIdFrom(req);
  // Nunca aceita a troca de proprietário, código interno ou saldo em PUT.
  const { codigo: _ignored, ...allowedData } = data;
  const found = await prisma.piscinaProduto.findFirst({ where: { id: String(req.params.id), ownerId } });
  if (!found) throw new AppError(404, 'Produto não encontrado.');
  const result = await prisma.piscinaProduto.update({ where: { id: found.id }, data: allowedData });
  res.json(result);
}));

piscinaRoutes.get('/movimentacoes', asyncHandler(async (req, res) => {
  const { page, limit } = parse(dataHistoricoSchema.safeParse(req.query));
  const ownerId = ownerIdFrom(req);
  const where = { produto: { ownerId } };
  const [total, items] = await prisma.$transaction([
    prisma.piscinaMovimentacao.count({ where }),
    prisma.piscinaMovimentacao.findMany({
      where, orderBy: [{ data: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit, take: limit,
      select: {
        id: true, tipo: true, quantidade: true, valorUnitario: true, valorTotal: true,
        saldoAnterior: true, saldoPosterior: true, data: true, cliente: true,
        documento: true, observacao: true, anexoNome: true, anexoMime: true,
        anexo: { select: { nome: true, mime: true } },
        produto: { select: { nome: true, codigo: true, unidade: true } },
      },
    }),
  ]);
  res.json({ items: items.map(({ anexo, ...item }) => ({
    ...item,
    anexoNome: anexo?.nome || item.anexoNome,
    anexoMime: anexo?.mime || item.anexoMime,
    possuiAnexo: Boolean(anexo || item.anexoNome),
  })), page, limit, total, totalPages: Math.ceil(total / limit) });
}));

piscinaRoutes.get('/movimentacoes/:id/anexo', asyncHandler(async (req, res) => {
  const ownerId = ownerIdFrom(req);
  const movimento = await prisma.piscinaMovimentacao.findFirst({
    where: { id: String(req.params.id), produto: { ownerId } },
    select: { anexo: { select: { nome: true, mime: true, conteudo: true } }, anexoNome: true, anexoMime: true, anexoConteudo: true },
  });
  if (!movimento) throw new AppError(404, 'Documento não encontrado.');
  let nome = movimento.anexo?.nome;
  let mime = movimento.anexo?.mime;
  let buffer = movimento.anexo?.conteudo ? Buffer.from(movimento.anexo.conteudo) : undefined;
  if (!buffer && movimento.anexoConteudo && movimento.anexoNome && movimento.anexoMime) {
    const old = /^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(movimento.anexoConteudo);
    if (old) { nome = movimento.anexoNome; mime = old[1]; buffer = Buffer.from(old[2], 'base64'); }
  }
  if (!buffer || !nome || !mime) throw new AppError(404, 'Documento não encontrado.');
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', 'sandbox');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`);
  res.send(buffer);
}));

piscinaRoutes.post('/movimentacoes', requirePiscinasWrite, upload.single('arquivo'), asyncHandler(async (req, res) => {
  const input = parse(movimentoSchema.safeParse(req.body));
  let attachment;
  try { attachment = validarComprovante(req.file ?? undefined, input.tipo); }
  catch (error) { throw error instanceof PiscinaValidationError ? new AppError(error.status, error.message) : error; }
  const operationKey = operationKeyFrom(req);
  const ownerId = ownerIdFrom(req);
  const requestHash = hashOperacao({ ownerId, ...input }, attachment.sha256);
  const findExisting = () => prisma.piscinaMovimentacao.findUnique({
    where: { operationKey },
    select: { id: true, requestHash: true, produto: { select: { ownerId: true } } },
  });
  const previous = await findExisting();
  if (previous) {
    if (previous.produto.ownerId !== ownerId) throw new AppError(409, 'Identificador de operação já utilizado.');
    ensureSameOperation(previous.requestHash, requestHash);
    return res.status(200).json({ id: previous.id, duplicado: true });
  }
  try {
    const registro = await prisma.$transaction(async (tx) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const produto = await tx.piscinaProduto.findFirst({ where: { id: input.produtoId, ownerId, ativo: true } });
        if (!produto) throw new AppError(404, 'Produto não encontrado ou inativo.');
        const preco = input.valorUnitario ?? Number(input.tipo === 'VENDA' ? produto.precoVenda : produto.custo);
        let resultado;
        try { resultado = movimentoPiscina({ tipo: input.tipo, quantidade: input.quantidade, saldo: Number(produto.saldo), preco }); }
        catch (error) { throw new AppError(400, (error as Error).message); }
        const changed = await tx.piscinaProduto.updateMany({
          where: { id: produto.id, ownerId, saldo: produto.saldo },
          data: { saldo: resultado.novoSaldo },
        });
        if (!changed.count) continue;
        const record = await tx.piscinaMovimentacao.create({
          data: {
            produtoId: produto.id, operationKey, requestHash, tipo: input.tipo,
            quantidade: input.quantidade, valorUnitario: preco, valorTotal: resultado.total,
            saldoAnterior: produto.saldo, saldoPosterior: resultado.novoSaldo,
            cliente: input.cliente, observacao: input.observacao,
          },
          select: { id: true },
        });
        await tx.piscinaAnexo.create({
          data: { movimentacaoId: record.id, nome: attachment.nome, mime: attachment.mime, conteudo: attachment.conteudo, sha256: attachment.sha256 },
        });
        return record;
      }
      throw new AppError(409, 'Estoque alterado por outra operação. Tente novamente.');
    });
    return res.status(201).json({ id: registro.id }); // Nunca serializar conteúdo do anexo.
  } catch (error) {
    if (isUniqueConstraint(error)) {
      const saved = await findExisting();
      if (saved && saved.produto.ownerId === ownerId) {
        ensureSameOperation(saved.requestHash, requestHash);
        return res.status(200).json({ id: saved.id, duplicado: true });
      }
    }
    throw error;
  }
}));

piscinaRoutes.get('/resumo', asyncHandler(async (req, res) => {
  const produtos = await prisma.piscinaProduto.findMany({ where: { ownerId: ownerIdFrom(req), ativo: true } });
  const saldo = produtos.reduce((a, p) => a + Number(p.saldo), 0);
  const valorEstoque = produtos.reduce((a, p) => a + Number(p.saldo) * Number(p.custo), 0);
  const abaixoMinimo = produtos.filter((p) => Number(p.saldo) <= Number(p.estoqueMinimo)).length;
  res.json({ produtos: produtos.length, saldo, valorEstoque, abaixoMinimo });
}));
