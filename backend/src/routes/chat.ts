import { Router, Request, Response } from "express";
import { askPlantAssistant } from "../ai/assistant";

const router = Router();

router.post("/", async (req: Request, res: Response) => {
  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";

  if (!message) {
    res.status(400).json({
      error: "Input tidak valid: silakan masukkan pertanyaan terkait perawatan tanaman.",
    });
    return;
  }

  try {
    const result = await askPlantAssistant(message);
    res.json({
      data: {
        ...result,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("[Chat] Error:", err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses pertanyaan AI.",
    });
  }
});

export default router;
