export interface SensorMetric {
  key: "suhu" | "kelembapan" | "oksigen";
  label: string;
  percentage: number;
  displayValue: string;
  idealRange: string;
  status: "optimal" | "perhatian";
}

export interface PlantQuote {
  id: string;
  quote: string;
  tip: string;
  category: string;
}

export interface PlantGuide {
  id: string;
  title: string;
  metric: string;
  summary: string;
  steps: string[];
}

export interface EvidenceItem {
  tool: string;
  sourceType: "RAG" | "MCP";
  summary: string;
  rawPreview: string;
}

export interface ChatResponseData {
  reply: string;
  model: string;
  mode: "llm-rag-mcp" | "config-required";
  toolsUsed: string[];
  evidence: EvidenceItem[];
  timestamp: string;
}

export interface HealthInfo {
  status: string;
  llmConfigured: boolean;
  llmModel: string;
  rag?: {
    model: string;
    mode: string;
    chunkCount: number;
  };
}

const DEFAULT_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000";

export async function resolveBackendUrl(): Promise<string> {
  if (typeof window !== "undefined" && window.electronAPI) {
    try {
      const info = await window.electronAPI.getAppInfo();
      if (info?.backendUrl) {
        return info.backendUrl;
      }
    } catch {
      // Fallback to default URL when IPC is unavailable
    }
  }
  return DEFAULT_API_URL;
}

export async function fetchHealth(baseUrl: string): Promise<HealthInfo> {
  const res = await fetch(`${baseUrl}/api/health`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json();
}

export async function fetchSensors(baseUrl: string): Promise<{
  data: SensorMetric[];
  plantName?: string;
  updatedAt: string;
}> {
  const res = await fetch(`${baseUrl}/api/sensors`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Gagal memuat data sensor (${res.status})`);
  }
  return res.json();
}

export async function refreshSensors(baseUrl: string): Promise<{
  data: SensorMetric[];
  plantName?: string;
  updatedAt: string;
}> {
  const res = await fetch(`${baseUrl}/api/sensors/refresh`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(`Gagal memperbarui sensor (${res.status})`);
  }
  return res.json();
}

export async function fetchRandomQuote(
  baseUrl: string,
  excludeId?: string
): Promise<PlantQuote> {
  const query = excludeId
    ? `?excludeId=${encodeURIComponent(excludeId)}`
    : "";
  const res = await fetch(`${baseUrl}/api/quotes/random${query}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat quotes (${res.status})`);
  }
  const json = (await res.json()) as { data: PlantQuote };
  return json.data;
}

export async function sendChatMessage(
  baseUrl: string,
  message: string
): Promise<ChatResponseData> {
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Gagal mengirim pesan (${res.status})`);
  }
  const json = (await res.json()) as { data: ChatResponseData };
  return json.data;
}

export async function fetchGuides(baseUrl: string): Promise<PlantGuide[]> {
  const res = await fetch(`${baseUrl}/api/guides`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Gagal memuat panduan (${res.status})`);
  }
  const json = (await res.json()) as { data: PlantGuide[] };
  return json.data;
}
