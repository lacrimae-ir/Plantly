import { callMcpTool, listMcpTools } from "../mcp/client";
import { searchDocs } from "../rag/vectorStore";

export interface EvidenceItem {
  tool: string;
  sourceType: "RAG" | "MCP";
  summary: string;
  rawPreview: string;
}

export interface AssistantResponse {
  reply: string;
  model: string;
  mode: "llm-rag-mcp" | "config-required";
  toolsUsed: string[];
  evidence: EvidenceItem[];
}

interface ChatCompletionMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

const DEFAULT_LLM_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_LLM_MODEL = "openai/gpt-oss-20b";

const SYSTEM_PROMPT = `Kamu adalah Asisten Perawatan & Penyiraman Tanaman Pintar (PlantCare AIoT).
Peranmu adalah menjawab pertanyaan pengguna tentang pemeliharaan tanaman indoor, kondisi sensor (suhu, kelembapan, oksigen, kelembapan tanah), dan jadwal penyiraman tanaman.

Kamu memiliki akses ke DUA jenis tool:
1. RAG Tool:
   - "search_docs": Mencari panduan dan SOP perawatan tanaman dari dokumen pengetahuan internal.
2. MCP Tools (terhubung ke database SQLite sensor & jadwal):
   - "get_plant_sensors": Membaca pembacaan sensor terbaru (suhu, kelembapan, oksigen, kelembapan tanah).
   - "get_watering_schedule": Membaca jadwal penyiraman tanaman.
   - "record_watering": Mencatat jika pengguna meminta mencatat bahwa tanaman baru disiram.

Aturan WAJIB:
1. Untuk pertanyaan tentang panduan/cara perawatan/troubleshooting daun/hama/cahaya/pupuk, panggil "search_docs".
2. Untuk pertanyaan tentang kondisi terbaru, suhu, kelembapan, oksigen, atau jadwal siram tanaman tertentu, panggil tool MCP yang sesuai. Jika pertanyaan menggabungkan kondisi saat ini dan saran tindakan, panggil KEDUANYA.
3. Jawab dengan bahasa Indonesia yang jelas, ramah, dan ringkas. Selalu sebutkan bukti sumber dokumen (nama file & bagian) jika memakai RAG, atau sebutkan data sensor/jadwal aktual jika memakai MCP.
4. KASUS INFORMASI TIDAK TERSEDIA: Jika hasil "search_docs" kosong atau tidak relevan, atau tool MCP mengembalikan found=false (misalnya tanaman tidak ada di database), JANGAN mengarang jawaban atau berhalusinasi. Katakan secara jujur bahwa informasi atau data tersebut tidak tersedia di basis pengetahuan maupun database sensor saat ini.
5. KASUS DI LUAR TOPIK (OUT-OF-SCOPE): Jika pertanyaan tidak berkaitan dengan tanaman, pemeliharaan tanaman, atau sensor AIoT tanaman (misalnya politik, resep masakan, matematika umum, coding, atau input tidak valid), tolak dengan sopan dan jelaskan bahwa asisten ini hanya melayani topik pemeliharaan tanaman dan data sensor PlantCare.`;

export function getLlmConfig() {
  const apiKey = (
    process.env.GROQ_API_KEY ||
    process.env.LLM_API_KEY ||
    ""
  ).trim();
  const baseUrl = (
    process.env.LLM_BASE_URL || DEFAULT_LLM_BASE_URL
  ).replace(/\/+$/, "");
  const model = (process.env.LLM_MODEL || DEFAULT_LLM_MODEL).trim();

  return {
    apiKey,
    baseUrl,
    model,
    configured: apiKey.length > 0,
  };
}

export async function askPlantAssistant(
  userMessage: string
): Promise<AssistantResponse> {
  const config = getLlmConfig();

  if (!config.configured) {
    return {
      reply:
        "LLM API key belum dikonfigurasi. Silakan salin `backend/.env.example` menjadi `backend/.env` dan isi `GROQ_API_KEY` (dapatkan di console.groq.com), lalu restart aplikasi.",
      model: config.model,
      mode: "config-required",
      toolsUsed: [],
      evidence: [],
    };
  }

  const mcpTools = await listMcpTools();

  const openAiTools = [
    {
      type: "function",
      function: {
        name: "search_docs",
        description:
          "Mencari panduan, SOP, dan tips perawatan tanaman dari basis pengetahuan dokumen (RAG Vector Search).",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Kata kunci atau pertanyaan untuk dicari di dokumen.",
            },
          },
          required: ["query"],
        },
      },
    },
    ...mcpTools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    })),
  ];

  const messages: ChatCompletionMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userMessage },
  ];

  const toolsUsed: string[] = [];
  const evidence: EvidenceItem[] = [];

  for (let step = 0; step < 4; step++) {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        tools: openAiTools,
        tool_choice: "auto",
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(
        `LLM API error (${response.status}): ${errText.slice(0, 300)}`
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: ChatCompletionMessage;
      }>;
    };

    const assistantMsg = payload.choices?.[0]?.message;
    if (!assistantMsg) {
      throw new Error("Respons LLM tidak memiliki pilihan pesan.");
    }

    messages.push(assistantMsg);

    const toolCalls = assistantMsg.tool_calls;
    if (!toolCalls || toolCalls.length === 0) {
      return {
        reply: assistantMsg.content || "Maaf, tidak ada jawaban yang dihasilkan.",
        model: config.model,
        mode: "llm-rag-mcp",
        toolsUsed: Array.from(new Set(toolsUsed)),
        evidence,
      };
    }

    for (const tc of toolCalls) {
      const fnName = tc.function.name;
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = JSON.parse(tc.function.arguments || "{}") as Record<
          string,
          unknown
        >;
      } catch {
        parsedArgs = {};
      }

      toolsUsed.push(fnName);

      if (fnName === "search_docs") {
        const query =
          typeof parsedArgs.query === "string"
            ? parsedArgs.query
            : userMessage;
        const docs = await searchDocs(query, 3);
        const resultText =
          docs.length > 0
            ? JSON.stringify({ found: true, matches: docs })
            : JSON.stringify({
                found: false,
                message:
                  "Tidak ada dokumen yang cukup relevan ditemukan di basis pengetahuan.",
                matches: [],
              });

        evidence.push({
          tool: "search_docs",
          sourceType: "RAG",
          summary:
            docs.length > 0
              ? `${docs.length} bagian ditemukan (${docs
                  .map((d) => `${d.sourceFile} [${d.score}]`)
                  .join(", ")})`
              : "Tidak ada dokumen relevan ditemukan",
          rawPreview:
            docs.length > 0
              ? docs
                  .map((d) => `[${d.sourceFile} | ${d.section}]\n${d.content}`)
                  .join("\n---\n")
              : "Hasil pencarian vektor kosong (di bawah ambang relevansi).",
        });

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: resultText,
        });
      } else {
        const mcpResult = await callMcpTool(fnName, parsedArgs);

        evidence.push({
          tool: fnName,
          sourceType: "MCP",
          summary: `Tool MCP '${fnName}' dipanggil`,
          rawPreview: mcpResult,
        });

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: mcpResult,
        });
      }
    }
  }

  return {
    reply:
      "Maaf, proses penelusuran tool melebihi batas langkah. Silakan coba tanyakan lebih spesifik.",
    model: config.model,
    mode: "llm-rag-mcp",
    toolsUsed: Array.from(new Set(toolsUsed)),
    evidence,
  };
}
