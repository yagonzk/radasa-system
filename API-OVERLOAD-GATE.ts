import type { NextFunction, Request, RequestHandler, Response } from "express";

type LimitOptions = {
  maxActive: number;
  maxQueue: number;
  maxWaitMs: number;
  skip?: (req: Request) => boolean;
};

type Waiting = {
  req: Request;
  res: Response;
  next: NextFunction;
  cancelled: boolean;
  started: boolean;
  timer?: ReturnType<typeof setTimeout>;
};

/**
 * Admissao local por isolate. Nunca guarda pedidos ilimitados na memoria.
 * A autenticacao pode passar fora desta fila. A protecao global entre
 * isolados deve ser complementada por pooling/Cloudflare/Neon.
 */
export function createApiOverloadGate(options: LimitOptions): RequestHandler {
  const maxActive = Math.max(1, Math.floor(options.maxActive));
  const maxQueue = Math.max(0, Math.floor(options.maxQueue));
  const maxWaitMs = Math.max(250, Math.floor(options.maxWaitMs));
  const queue: Waiting[] = [];
  let active = 0;

  function reject(res: Response) {
    if (res.headersSent || res.destroyed) return;
    res.setHeader("Retry-After", "2");
    res.status(503).json({
      message: "O sistema está processando muitas operações. Aguarde alguns segundos; seus dados já gravados serão preservados.",
      requestId: res.locals.requestId,
    });
  }

  function drain() {
    while (active < maxActive && queue.length) {
      const nextEntry = queue.shift()!;
      if (nextEntry.cancelled || nextEntry.res.destroyed || nextEntry.res.headersSent) continue;
      start(nextEntry);
    }
  }

  function start(entry: Waiting) {
    if (entry.cancelled || entry.started) return;
    entry.started = true;
    if (entry.timer) clearTimeout(entry.timer);
    active += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      active -= 1;
      drain();
    };
    entry.res.once("finish", release);
    entry.res.once("close", release);
    entry.next();
  }

  return (req, res, next) => {
    if (options.skip?.(req)) return next();
    const entry: Waiting = { req, res, next, cancelled: false, started: false };
    if (active < maxActive) return start(entry);
    if (queue.length >= maxQueue) return reject(res);
    entry.timer = setTimeout(() => {
      if (entry.started || entry.cancelled) return;
      entry.cancelled = true;
      reject(res);
    }, maxWaitMs);
    res.once("close", () => {
      if (entry.started) return;
      entry.cancelled = true;
      if (entry.timer) clearTimeout(entry.timer);
    });
    queue.push(entry);
  };
}
