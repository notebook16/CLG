import express from "express";
import cors from "cors";
import { router } from "./routes.js";
import { logger } from "./logger.js";

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use((req, res, next) => {
    const startedAt = Date.now();
    logger.info("Incoming request", { method: req.method, path: req.path });
    res.on("finish", () => {
      logger.info("Request completed", {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt
      });
    });
    next();
  });
  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use(router);

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : "Unexpected error";
    logger.error("Unhandled server error", { message });
    res.status(500).json({ error: message });
  });
  return app;
}
