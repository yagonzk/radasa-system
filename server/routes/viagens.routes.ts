import { Router } from "express";
import { crudRoutes } from "./crud.routes.js";
import { viagensController } from "../controllers/viagens.controller.js";
import { viagemBody } from "../validators/schemas.js";
import { interpretarManifestoViagem } from "../services/viagens-manifesto.service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { viagensService } from "../services/viagens.service.js";
import { z } from "zod";

export const viagensRoutes = Router();

viagensRoutes.post("/ler-manifesto", async (req, res, next) => {
  try {
    const texto = String(req.body?.texto ?? "");
    if (!texto.trim()) {
      res.status(400).json({ message: "Não foi possível extrair o texto do manifesto." });
      return;
    }
    const manifesto = await interpretarManifestoViagem(texto);
    res.json(manifesto);
  } catch (error) {
    next(error);
  }
});

viagensRoutes.post("/custos/importar-por-data", asyncHandler(viagensController.importarCustosPorData));
viagensRoutes.post("/extrato/preview", asyncHandler(viagensController.previewExtratoTruckPag));
viagensRoutes.post("/extrato/importar", asyncHandler(viagensController.importarExtratoTruckPag));
viagensRoutes.get("/:id/despesas-extrato", asyncHandler(viagensController.despesasExtrato));

viagensRoutes.get("/:id/rentabilidade", asyncHandler(viagensController.rentabilidade));

viagensRoutes.patch("/:id/situacao", asyncHandler(async (req, res) => {
  const body = z.object({ situacaoAcerto: z.enum(["EM_ABERTO", "CONCLUIDO"]), editVersion: z.number().int().min(1) }).parse(req.body);
  const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  res.json(await viagensService.alterarSituacao(id, body.situacaoAcerto, body.editVersion));
}));

viagensRoutes.use(crudRoutes(viagensController, viagemBody));
