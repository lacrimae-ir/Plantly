import fs from "fs";
import path from "path";
import { DocChunkRow, getDb } from "../db/database";

export interface RagSearchResult {
  id: string;
  sourceFile: string;
  section: string;
  content: string;
  score: number;
}

interface RawDocChunk {
  id: string;
  sourceFile: string;
  section: string;
  content: string;
}

const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

let extractorPromise: Promise<((text: string, opts: Record<string, unknown>) => Promise<{ data: Float32Array }>) | null> | null = null;
let embeddingBackendMode: "huggingface-minilm" | "lexical-fallback" | "uninitialized" = "uninitialized";
let indexedReady = false;

function getDocsDir(): string {
  return path.resolve(__dirname, "..", "..", "data", "docs");
}

function getCacheDir(): string {
  if (process.env.HF_CACHE_DIR) {
    return path.resolve(process.env.HF_CACHE_DIR);
  }
  return path.resolve(__dirname, "..", "..", ".cache", "huggingface");
}

async function getExtractor() {
  if (extractorPromise) {
    return extractorPromise;
  }

  extractorPromise = (async () => {
    try {
      const cacheDir = getCacheDir();
      fs.mkdirSync(cacheDir, { recursive: true });

      const transformers = await import("@huggingface/transformers");
      transformers.env.cacheDir = cacheDir;

      const pipe = await transformers.pipeline(
        "feature-extraction",
        EMBEDDING_MODEL
      );
      embeddingBackendMode = "huggingface-minilm";
      return pipe as unknown as (
        text: string,
        opts: Record<string, unknown>
      ) => Promise<{ data: Float32Array }>;
    } catch (err) {
      console.warn(
        "[RAG] Gagal memuat model Hugging Face, menggunakan lexical fallback:",
        err instanceof Error ? err.message : err
      );
      embeddingBackendMode = "lexical-fallback";
      return null;
    }
  })();

  return extractorPromise;
}

async function embedText(text: string): Promise<number[] | null> {
  const extractor = await getExtractor();
  if (!extractor) {
    return null;
  }

  const output = await extractor(text, {
    pooling: "mean",
    normalize: true,
  });
  return Array.from(output.data);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function lexicalScore(query: string, chunkText: string): number {
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);

  const qTokens = Array.from(new Set(tokenize(query)));
  if (qTokens.length === 0) return 0;

  const docSet = new Set(tokenize(chunkText));
  let hits = 0;
  for (const token of qTokens) {
    if (docSet.has(token)) {
      hits++;
    }
  }
  return hits / qTokens.length;
}

function loadRawChunks(): RawDocChunk[] {
  const docsDir = getDocsDir();
  if (!fs.existsSync(docsDir)) {
    return [];
  }

  const files = fs
    .readdirSync(docsDir)
    .filter((f) => f.endsWith(".md") || f.endsWith(".txt"))
    .sort();

  const chunks: RawDocChunk[] = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(docsDir, file), "utf-8");
    const lines = raw.split(/\r?\n/);
    let docTitle = file;
    let currentSection = "Ringkasan";
    let buffer: string[] = [];

    const flush = () => {
      const text = buffer.join("\n").trim();
      if (text.length > 20) {
        const slug = currentSection
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        chunks.push({
          id: `${file}::${slug || chunks.length}`,
          sourceFile: file,
          section: `${docTitle} — ${currentSection}`,
          content: text,
        });
      }
      buffer = [];
    };

    for (const line of lines) {
      if (line.startsWith("# ")) {
        docTitle = line.slice(2).trim();
      } else if (line.startsWith("## ")) {
        flush();
        currentSection = line.slice(3).trim();
      } else {
        buffer.push(line);
      }
    }
    flush();
  }

  return chunks;
}

export async function ensureRagIndexed(): Promise<{
  chunkCount: number;
  mode: string;
}> {
  const db = getDb();
  const rawChunks = loadRawChunks();

  const existing = db
    .prepare("SELECT id, content, embedding_json FROM doc_chunks")
    .all() as unknown as Pick<DocChunkRow, "id" | "content" | "embedding_json">[];

  const existingMap = new Map(existing.map((r) => [r.id, r]));

  const needsReindex =
    !indexedReady &&
    (existing.length !== rawChunks.length ||
      rawChunks.some((c) => {
        const prev = existingMap.get(c.id);
        if (!prev || prev.content !== c.content) return true;
        const parsed = JSON.parse(prev.embedding_json) as number[];
        return parsed.length === 0;
      }));

  if (needsReindex) {
    const now = new Date().toISOString();
    db.exec("DELETE FROM doc_chunks");
    const insert = db.prepare(`
      INSERT INTO doc_chunks (id, source_file, section, content, embedding_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const chunk of rawChunks) {
      const vec = await embedText(`${chunk.section}\n${chunk.content}`);
      insert.run(
        chunk.id,
        chunk.sourceFile,
        chunk.section,
        chunk.content,
        JSON.stringify(vec || []),
        now
      );
    }
  } else if (embeddingBackendMode === "uninitialized") {
    // Warm up mode status if chunks already cached in SQLite
    const first = existing[0];
    if (first) {
      const parsed = JSON.parse(first.embedding_json) as number[];
      embeddingBackendMode =
        parsed.length > 0 ? "huggingface-minilm" : "lexical-fallback";
    }
  }

  indexedReady = true;
  const countRow = db
    .prepare("SELECT COUNT(*) as cnt FROM doc_chunks")
    .get() as { cnt: number };

  return {
    chunkCount: countRow.cnt,
    mode:
      embeddingBackendMode === "uninitialized"
        ? "huggingface-minilm"
        : embeddingBackendMode,
  };
}

export async function searchDocs(
  query: string,
  topK = 3
): Promise<RagSearchResult[]> {
  await ensureRagIndexed();
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM doc_chunks")
    .all() as unknown as DocChunkRow[];

  if (rows.length === 0) {
    return [];
  }

  const queryVec = await embedText(query);

  const scored: RagSearchResult[] = rows.map((row) => {
    let score = 0;
    const storedVec = JSON.parse(row.embedding_json) as number[];

    if (queryVec && storedVec.length === queryVec.length && storedVec.length > 0) {
      score = cosineSimilarity(queryVec, storedVec);
    } else {
      score = lexicalScore(query, `${row.section} ${row.content}`);
    }

    return {
      id: row.id,
      sourceFile: row.source_file,
      section: row.section,
      content: row.content,
      score: Number(score.toFixed(4)),
    };
  });

  const minThreshold = queryVec ? 0.43 : 0.2;

  return scored
    .filter((item) => item.score >= minThreshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

export function getRagStatus(): { model: string; mode: string; chunkCount: number } {
  const db = getDb();
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM doc_chunks")
    .get() as { cnt: number };
  return {
    model: EMBEDDING_MODEL,
    mode: embeddingBackendMode,
    chunkCount: row.cnt,
  };
}
