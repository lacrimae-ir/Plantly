import path from "path";
import dotenv from "dotenv";
import express, { Express, Request, Response } from "express";

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
dotenv.config();
import cors from "cors";
import { getLlmConfig } from "./ai/assistant";
import { getDb } from "./db/database";
import { ensureRagIndexed, getRagStatus } from "./rag/vectorStore";
import sensorsRouter from "./routes/sensors";
import quotesRouter from "./routes/quotes";
import chatRouter from "./routes/chat";
import guidesRouter from "./routes/guides";

export function createApp(): Express {
  getDb();
  void ensureRagIndexed().catch((err) => {
    console.warn("[RAG] Background indexing warning:", err);
  });

  const app = express();

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || "*",
    })
  );
  app.use(express.json());

  app.get("/api/health", (_req: Request, res: Response) => {
    const llm = getLlmConfig();
    const rag = getRagStatus();

    res.json({
      status: "ok",
      service: "ksmaiot-plantcare-backend",
      llmConfigured: llm.configured,
      llmModel: llm.model,
      rag,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/sensors", sensorsRouter);
  app.use("/api/quotes", quotesRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/guides", guidesRouter);

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(port, "127.0.0.1", () => {
    console.log(`[Backend] Running on http://127.0.0.1:${port}`);
  });
}
