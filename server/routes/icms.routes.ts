import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { requestParam } from "../utils/request-param.js";
import { normalizeBarcode, validDate, paymentChange } from "../../shared/icms.js";

import { isReceiptPdf } from "../../shared/icms-comprovante.js";

export const icmsRoutes = Router();
const metadata = { id:true, codigoBarras:true, contribuinte:true, destinatario:true, referencia:true, periodo:true, vencimento:true, codigoReceita:true, documentos:true, valorCentavos:true, arquivoNome:true, comprovanteNome:true, comprovanteEm:true, pago:true, pagoEm:true, pagoPor:true, createdAt:true, updatedAt:true } as const;
const fields = z.object({
  codigoBarras: z.string().max(100).transform(normalizeBarcode).refine(v => !!v, "Código de barras inválido"),
  contribuinte: z.string().trim().min(1).max(300),
  destinatario: z.string().trim().max(300), referencia: z.string().trim().max(100),
  periodo: z.string().trim().max(7).refine(v => !v || /^(0[1-9]|1[0-2])\/\d{4}$/.test(v)),
  vencimento: z.string().refine(validDate, "Vencimento inválido"),
  codigoReceita: z.string().trim().max(20), documentos: z.string().trim().max(10000),
  valorCentavos: z.number().int().positive().max(2147483647),
  arquivoNome: z.string().trim().min(1).max(255).refine(v => /\.pdf$/i.test(v)),
  pdfUrl: z.string().max(7_000_000).regex(/^data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}$/),
}).strict();
const query = z.object({q:z.string().max(200).optional(),status:z.enum(["todos","pago","nao_pago"]).default("todos"),page:z.coerce.number().int().min(1).max(100000).default(1),pageSize:z.coerce.number().int().min(1).max(100).default(25)});

icmsRoutes.use((req, _res, next) => {
  if (!req.user) return next(new AppError(401, "Autenticação obrigatória."));
  if (req.user.role === "VISUALIZACAO" && !["GET", "HEAD"].includes(req.method)) return next(new AppError(403,"Seu perfil não pode alterar pagamentos."));
  next();
});

icmsRoutes.get("/", asyncHandler(async (req,res) => {
  const {q,status,page,pageSize} = query.parse(req.query);
  const search = q?.trim();
  const where: Prisma.IcmsGuiaWhereInput = {
    ...(status === "todos" ? {} : { pago: status === "pago" }),
    ...(search ? { OR: ["contribuinte","destinatario","referencia","documentos","codigoBarras","arquivoNome"].map(key => ({[key]:{contains:search,mode:"insensitive" as const}})) } : {}),
  };
  const [items,groups] = await prisma.$transaction([
    prisma.icmsGuia.findMany({where,select:metadata,orderBy:[{vencimento:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize}),
    prisma.icmsGuia.groupBy({by:["pago"],where,_count:{_all:true},_sum:{valorCentavos:true}}),
  ]);
  const paid = groups.find(g=>g.pago); const pending=groups.find(g=>!g.pago);
  const pagoCentavos = paid?._sum.valorCentavos ?? 0, pendenteCentavos = pending?._sum.valorCentavos ?? 0;
  const total = (paid?._count._all ?? 0)+(pending?._count._all ?? 0);
  res.json({items,total,page,pageSize,pagoCentavos,pendenteCentavos,totalCentavos:pagoCentavos+pendenteCentavos});
}));

icmsRoutes.post("/", asyncHandler(async(req,res)=>{
  const {vencimento,pdfUrl,...data}=fields.parse(req.body);
  const bytes=Buffer.from(pdfUrl.slice("data:application/pdf;base64,".length),"base64");
  if(bytes.length>5*1024*1024 || bytes.subarray(0,5).toString()!=="%PDF-") throw new AppError(400,"Envie um PDF válido de até 5 MB.");
  const result=await prisma.icmsGuia.create({data:{...data,vencimento:new Date(vencimento+"T00:00:00Z"),pdfUrl},select:metadata});
  res.status(201).json(result);
}));

icmsRoutes.get("/:id/pdf", asyncHandler(async(req,res)=>{
  const guia=await prisma.icmsGuia.findUnique({where:{id:requestParam(req.params.id)},select:{pdfUrl:true,arquivoNome:true}});
  if(!guia) throw new AppError(404,"Guia não encontrada.");
  res.setHeader("Cache-Control","no-store");
  res.json(guia);
}));

icmsRoutes.patch("/:id/pagamento", asyncHandler(async(req,res)=>{
  const {pago}=z.object({pago:z.boolean()}).strict().parse(req.body);
  const id=requestParam(req.params.id);
  // Atualiza somente quando o estado muda; repetir a mesma baixa não altera autor/data.
  await prisma.icmsGuia.updateMany({where:{id,pago:!pago},data:paymentChange(pago,req.user!.id)});
  const result=await prisma.icmsGuia.findUnique({where:{id},select:metadata});
  if(!result) throw new AppError(404,"Guia não encontrada.");
  res.json(result);
}));

// O comprovante é independente da guia original e da situação de pagamento.
icmsRoutes.put("/:id/comprovante", asyncHandler(async(req,res)=>{
  const {arquivoNome,pdfUrl}=z.object({arquivoNome:fields.shape.arquivoNome,pdfUrl:fields.shape.pdfUrl}).strict().parse(req.body);
  const bytes=Buffer.from(pdfUrl.slice("data:application/pdf;base64,".length),"base64");
  if(!isReceiptPdf(arquivoNome,bytes)) throw new AppError(400,"Envie um comprovante PDF de até 5 MB.");
  const id=requestParam(req.params.id);
  const result=await prisma.icmsGuia.updateMany({where:{id},data:{comprovanteNome:arquivoNome,comprovantePdfUrl:pdfUrl,comprovanteEm:new Date()}});
  if(!result.count) throw new AppError(404,"Guia não encontrada.");
  const guia=await prisma.icmsGuia.findUnique({where:{id},select:metadata});
  if(!guia) throw new AppError(404,"Guia não encontrada.");
  res.json(guia);
}));

icmsRoutes.get("/:id/comprovante", asyncHandler(async(req,res)=>{
  const guia=await prisma.icmsGuia.findUnique({where:{id:requestParam(req.params.id)},select:{comprovanteNome:true,comprovantePdfUrl:true}});
  if(!guia?.comprovantePdfUrl || !guia.comprovanteNome) throw new AppError(404,"Comprovante não encontrado.");
  res.setHeader("Cache-Control","no-store");
  res.json({arquivoNome:guia.comprovanteNome,pdfUrl:guia.comprovantePdfUrl});
}));
