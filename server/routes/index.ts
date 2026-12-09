import { Router } from "express";
import { authenticateIfRequired } from "../middlewares/auth.js";
import { authRoutes } from "./auth.routes.js";
import { usuariosRoutes } from "./usuarios.routes.js";
import { migrationRoutes } from "./migration.routes.js";
import { motoristasRoutes } from "./motoristas.routes.js";
import { chapasRoutes } from "./chapas.routes.js";
import { clientesRoutes } from "./clientes.routes.js";
import { fornecedoresRoutes } from "./fornecedores.routes.js";
import { empresaRoutes } from "./empresa.routes.js";
import { cnpjRoutes } from "./cnpj.routes.js";
import { produtosRoutes } from "./produtos.routes.js";
import { locaisRoutes } from "./locais.routes.js";
import { veiculosRoutes } from "./veiculos.routes.js";
import { viagensRoutes } from "./viagens.routes.js";
import { icmsRoutes } from "./icms.routes.js";
import { fechamentosRoutes } from "./fechamentos.routes.js";
import { manifestosRoutes } from "./manifestos.routes.js";
import { logsRoutes } from "./logs.routes.js";
import { abastecimentosRoutes } from "./abastecimentos.routes.js";
import { abastecimentosXmlRoutes } from "./abastecimentos-xml.routes.js";
import { pneusRoutes } from "./pneus.routes.js";
import { estoqueRoutes } from "./estoque.routes.js";
import { ciotsRoutes } from "./ciots.routes.js";
import { cteRoutes } from "./cte.routes.js";
import { pedagiosRoutes } from "./pedagios.routes.js";
import { auditMutations } from "../middlewares/audit-log.js";
import { permissionGate } from "../middlewares/permissions.js";
import { bootstrapRoutes } from "./bootstrap.routes.js";
import { fiscalRoutes } from "./fiscal.routes.js";
import { demandasRoutes } from "./demandas.routes.js";
import { financeiroRoutes } from "./financeiro.routes.js";
import { centrosCustoRoutes } from "./centros-custo.routes.js";
import { manutencaoRoutes } from "./manutencao.routes.js";
import { dashboardRoutes } from "./dashboard.routes.js";
import { biRoutes } from "./bi.routes.js";
import { adminRoutes } from "./admin.routes.js";
import { sefazDfeRoutes } from "./sefaz-dfe.routes.js";
import { piscinaRoutes } from "./piscina.routes.js";
import { agroRoutes } from "./agro.routes.js";
import { requireModuleLicense } from "../middlewares/module-license.js";

export const apiRoutes = Router();
apiRoutes.get("/health", (_req, res) => res.json({ status: "ok" }));
apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/usuarios", usuariosRoutes);
apiRoutes.use(authenticateIfRequired);
apiRoutes.use(permissionGate);
apiRoutes.use(auditMutations);

// Rotas do núcleo da plataforma continuam acessíveis independentemente de uma
// licença operacional específica. A conta ADMIN é ilimitada por definição.
apiRoutes.use("/logs", logsRoutes);
apiRoutes.use("/admin", adminRoutes);

// Cada ambiente possui sua própria licença. Agro já nasce isolado, mesmo antes
// de receber as APIs funcionais de estoque/lavoura nas próximas etapas.
apiRoutes.use("/agro", requireModuleLicense("AGRO"), agroRoutes);
apiRoutes.use("/piscinas", requireModuleLicense("PISCINAS"), piscinaRoutes);

// Todas as APIs legadas abaixo pertencem ao ambiente Transportes.
apiRoutes.use(requireModuleLicense("TRANSPORTES"));
apiRoutes.use("/bootstrap", bootstrapRoutes);
apiRoutes.use("/demandas", demandasRoutes);
apiRoutes.use("/financeiro", financeiroRoutes);
apiRoutes.use("/centros-custo", centrosCustoRoutes);
apiRoutes.use("/manutencao", manutencaoRoutes);
apiRoutes.use("/dashboard", dashboardRoutes);
apiRoutes.use("/bi", biRoutes);
apiRoutes.use("/migration", migrationRoutes);
apiRoutes.use("/motoristas", motoristasRoutes);
apiRoutes.use("/chapas", chapasRoutes);
apiRoutes.use("/clientes", clientesRoutes);
apiRoutes.use("/fornecedores", fornecedoresRoutes);
apiRoutes.use("/empresa", empresaRoutes);
apiRoutes.use("/cnpj", cnpjRoutes);
apiRoutes.use("/produtos", produtosRoutes);
apiRoutes.use("/locais", locaisRoutes);
apiRoutes.use("/veiculos", veiculosRoutes);
apiRoutes.use("/viagens", viagensRoutes);
apiRoutes.use("/icms", icmsRoutes);
apiRoutes.use("/pedagios", pedagiosRoutes);
apiRoutes.use("/fechamentos", fechamentosRoutes);
apiRoutes.use("/manifestos", manifestosRoutes);
apiRoutes.use("/romaneios", manifestosRoutes);
apiRoutes.use("/fiscal", fiscalRoutes);
apiRoutes.use("/sefaz", sefazDfeRoutes);
apiRoutes.use("/abastecimentos", abastecimentosRoutes);
apiRoutes.use("/abastecimentos/xml", abastecimentosXmlRoutes);
apiRoutes.use("/ciots", ciotsRoutes);
apiRoutes.use("/cte", cteRoutes);

apiRoutes.use("/pneus", pneusRoutes);
apiRoutes.use("/estoque", estoqueRoutes);

// Impede que uma rota /api desconhecida chegue ao fallback do frontend em produção.
apiRoutes.use((_req, res) => {
  res.status(404).json({ message: "Rota de API não encontrada." });
});
