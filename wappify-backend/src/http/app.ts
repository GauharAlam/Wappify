import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { prisma } from "@wappify/db";
import { useOfflineAssistant, useSimulator } from "../config";
import { log } from "../log";
import { internalRoutes } from "./internal";
import { webhookRoutes } from "./webhooks";

export function createApp(wake: { inbound(): void; campaigns(): void }) {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      whatsapp: useSimulator ? "simulator" : "twilio",
      assistant: useOfflineAssistant ? "offline" : "openrouter",
    });
  });
  app.get("/health/ready", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ready" });
    } catch (error) {
      log.error("health", "Database check failed", error);
      res.status(503).json({ status: "not_ready" });
    }
  });

  app.use("/api/webhooks", webhookRoutes(wake.inbound));
  app.use("/internal", internalRoutes(wake));

  app.use((_req, res) => void res.status(404).json({ error: "Not found" }));
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    log.error("http", "Unhandled error", error);
    res.status(500).json({ error: "Something went wrong." });
  });
  return app;
}
