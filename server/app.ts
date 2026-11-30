import cors, { type CorsOptions } from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { apiRoutes } from "./routes/index.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { sanitizeInputs } from "./middlewares/sanitize.js";
import { notFound } from "./middlewares/not-found.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { createRateLimiter } from "./middlewares/rate-limit.js";
import { createMutationConcurrencyGate } from "./middlewares/concurrency-gate.js";
import { createApiOverloadGate } from "./middlewares/api-overload-gate.js";
import { prismaRequestContext } from "./lib/prisma.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(requestLogger);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

  const allowedOrigins = new Set(
    env.CLIENT_ORIGIN.split(",").map((value) => value.trim()).filter(Boolean),
  );

  // Hosts adicionais podem ser configurados em CLIENT_ORIGIN.
  // Em produção na Cloudflare, requests same-origin são aceitos automaticamente abaixo.

  const baseCorsOptions: CorsOptions = {
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  };

  // A API e o frontend usam o mesmo domínio (/api). Em produção,
  // porém, o navegador pode chegar pela URL principal, por um alias de deploy
  // ou pelo domínio customizado. A validação antiga considerava somente uma
  // lista fixa e transformava um Origin legítimo em erro 500.
  //
  // Aqui aceitamos:
  //   1) origens configuradas em CLIENT_ORIGIN;
  //   2) a mesma origem/host da requisição;
  //   3) o domínio principal radasa.com.br e www.radasa.com.br.
  // Origens desconhecidas simplesmente não recebem headers CORS; não geramos
  // exceção 500 no middleware.
  app.use(
    cors((req, callback) => {
      const rawOrigin = String(req.headers.origin ?? "").trim();
      if (!rawOrigin) {
        callback(null, { ...baseCorsOptions, origin: true });
        return;
      }

      const origin = rawOrigin.replace(/\/$/, "");
      let allowed = false;

      try {
        const parsedOrigin = new URL(origin);
        // Origin tem formato de origem (sem path, usuário ou credenciais).
        if (parsedOrigin.origin !== origin || parsedOrigin.username || parsedOrigin.password) {
          throw new Error("Origin inválida");
        }
        const secure = parsedOrigin.protocol === "https:";
        const localhost = ["localhost", "127.0.0.1"].includes(parsedOrigin.hostname.toLowerCase());
        const protocolAllowed = secure || (env.NODE_ENV !== "production" && localhost);
        // Host (não X-Forwarded-Host) vem da URL roteada pelo servidor.
        const requestHost = String(req.headers.host ?? "").trim().toLowerCase();
        const sameHost = Boolean(requestHost) && parsedOrigin.host.toLowerCase() === requestHost;
        const configured = allowedOrigins.has(parsedOrigin.origin);
        const customDomain = ["radasa.com.br", "www.radasa.com.br"].includes(parsedOrigin.hostname.toLowerCase());
        allowed = protocolAllowed && (configured || sameHost || (secure && customDomain));
      } catch {
        allowed = false;
      }

      if (!allowed) {
        console.warn(`[cors] Origem recusada: ${origin}`);
      }

      callback(null, { ...baseCorsOptions, origin: allowed });
    }),
  );

  // Limite interno para falhar de forma previsível em uploads JSON grandes.
  app.use(express.json({ limit: "8mb" }));
  app.use(express.urlencoded({ extended: false, limit: "8mb" }));
  app.use(sanitizeInputs);
  app.use("/api", (_req, res, next) => {
    // Cadastros e listagens precisam refletir imediatamente as gravações no Neon.
    // Evita cache do navegador/CDN sobre respostas dinâmicas da API.
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });
  // Limites vêm antes do Prisma para requests rejeitadas nem criarem pool local.
  app.use("/api", createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method) || (req.method === "POST" && req.path === "/auth/login"),
    message: { message: "Muitas gravações em pouco tempo. Aguarde alguns segundos e tente novamente." },
  }));
  app.use("/api", createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: "draft-7", legacyHeaders: false  , skip: (req) => req.path === "/auth/login" || req.path === "/auth/me" }));
  // RADASA_NFE_RESILIENCIA_V2: limite local com fila finita por isolate (nao substitui pooling do banco).

  app.use("/api", createApiOverloadGate({

    maxActive: 8,

    maxQueue: 24,

    maxWaitMs: 8_000,

    // Auth tem prioridade; login continua com limite proprio.

    skip: (req) => /^\/auth(?:\/|$)/.test(req.path) || req.method === "OPTIONS" || req.path === "/health",

  }));

  app.use("/api", createMutationConcurrencyGate({

    maxActive: 1,

    maxQueue: 8,

    maxWaitMs: 12_000,

    // Limita somente importacao de notas; outras rotas mantem gate anterior.

    skip: (req) => !/^\/(?:manifestos|romaneios)\/[^/]+\/notas-fiscais\/importar\/?$/.test(req.path),

  }));

  app.use("/api", createMutationConcurrencyGate({
    maxActive: 8,
    maxQueue: 40,
    maxWaitMs: 8_000,
    // Login só faz autenticação e não deve aguardar importações/gravações pesadas.
    skip: (req) => req.path === "/auth/login" || req.originalUrl.split("?")[0] === "/api/auth/login",
  }));
  // Prisma/pg não deve compartilhar sockets entre requests no runtime edge.
  app.use("/api", prismaRequestContext);
  app.use("/api", apiRoutes);
  return app;
}

export function registerErrors(app: express.Express) {
  app.use(notFound);
  app.use(errorHandler);
}
