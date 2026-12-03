"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { FlowerModel3D } from "@/components/FlowerModel3D";
import {
  EvidenceItem,
  fetchGuides,
  fetchHealth,
  fetchRandomQuote,
  fetchSensors,
  HealthInfo,
  PlantGuide,
  PlantQuote,
  resolveBackendUrl,
  sendChatMessage,
  SensorMetric,
} from "@/lib/api";

type TabKey = "home" | "chatbot" | "guide";

interface ChatMessage {
  id: string;
  sender: "bot" | "user";
  text: string;
  evidence?: EvidenceItem[];
}

const DEFAULT_SENSORS: SensorMetric[] = [
  {
    key: "suhu",
    label: "Suhu",
    percentage: 65,
    displayValue: "24°C",
    idealRange: "20°C – 27°C",
    status: "optimal",
  },
  {
    key: "kelembapan",
    label: "Kelembapan",
    percentage: 65,
    displayValue: "65% RH",
    idealRange: "55% – 75% RH",
    status: "optimal",
  },
  {
    key: "oksigen",
    label: "Oksigen",
    percentage: 65,
    displayValue: "20.8%",
    idealRange: "19.5% – 22%",
    status: "optimal",
  },
];

const QUICK_PROMPTS = [
  "Cek sensor Bunga Coreopsis dan apakah perlu disiram?",
  "Kenapa daun tanaman menguning?",
  "Data sensor tanaman Anggrek Hitam?",
  "Siapa pemenang Piala Dunia 2022?",
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabKey>("home");
  const [backendUrl, setBackendUrl] = useState("http://127.0.0.1:4000");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [sensors, setSensors] = useState<SensorMetric[]>(DEFAULT_SENSORS);
  const [quote, setQuote] = useState<PlantQuote | null>(null);
  const [guides, setGuides] = useState<PlantGuide[]>([]);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "bot",
      text: "Halo! Saya Asisten PlantCare (RAG + MCP). Tanyakan panduan perawatan tanaman dari dokumen atau cek data sensor & jadwal penyiraman langsung dari database.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const loadInitial = useCallback(async (url: string) => {
    setError(null);
    try {
      const [healthRes, sensorRes, quoteRes, guideRes] = await Promise.all([
        fetchHealth(url),
        fetchSensors(url),
        fetchRandomQuote(url),
        fetchGuides(url),
      ]);
      setHealth(healthRes);
      setSensors(sensorRes.data);
      setQuote(quoteRes);
      setGuides(guideRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke backend API."
      );
    }
  }, []);

  useEffect(() => {
    async function init() {
      const url = await resolveBackendUrl();
      setBackendUrl(url);
      await loadInitial(url);
    }
    void init();
  }, [loadInitial]);

  async function handleGenerateQuote() {
    setLoadingQuote(true);
    setError(null);
    try {
      const nextQuote = await fetchRandomQuote(backendUrl, quote?.id);
      setQuote(nextQuote);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui quotes."
      );
    } finally {
      setLoadingQuote(false);
    }
  }

  async function submitChat(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sendingChat) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setSendingChat(true);

    try {
      const res = await sendChatMessage(backendUrl, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: "bot",
          text: res.reply,
          evidence: res.evidence,
        },
      ]);

      if (res.toolsUsed.includes("record_watering")) {
        const latestSensors = await fetchSensors(backendUrl);
        setSensors(latestSensors.data);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "bot",
          text:
            err instanceof Error
              ? `Maaf, gagal memproses permintaan: ${err.message}`
              : "Maaf, terjadi gangguan koneksi ke backend.",
        },
      ]);
    } finally {
      setSendingChat(false);
    }
  }

  function handleChatForm(e: FormEvent) {
    e.preventDefault();
    void submitChat(chatInput);
  }

  return (
    <div className="app-shell">
      <div className="window-drag-strip" />
      <div className="window-hover-controls">
        <button
          type="button"
          className="win-ctrl"
          aria-label="Close window"
          onClick={() => {
            if (window.electronAPI?.closeWindow) {
              window.electronAPI.closeWindow();
            } else {
              window.close();
            }
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      <aside className="sidebar" aria-label="Navigasi Utama">
        <nav className="nav-list">
          <div className="nav-item-wrap">
            {activeTab === "home" && <span className="nav-indicator" />}
            <button
              type="button"
              className={`nav-btn ${activeTab === "home" ? "active" : ""}`}
              onClick={() => setActiveTab("home")}
            >
              Home
            </button>
          </div>

          <div className="nav-item-wrap">
            {activeTab === "chatbot" && <span className="nav-indicator" />}
            <button
              type="button"
              className={`nav-btn ${activeTab === "chatbot" ? "active" : ""}`}
              onClick={() => setActiveTab("chatbot")}
            >
              Chatbot
            </button>
          </div>

          <div className="nav-item-wrap">
            {activeTab === "guide" && <span className="nav-indicator" />}
            <button
              type="button"
              className={`nav-btn ${activeTab === "guide" ? "active" : ""}`}
              onClick={() => setActiveTab("guide")}
            >
              Guide
            </button>
          </div>
        </nav>
      </aside>

      <main className="main-area">
        {error && <div className="error-note">{error}</div>}

        {activeTab === "home" && (
          <>
            <section className="hero-card">
              <div className="hero-stage">
                <FlowerModel3D />
              </div>
            </section>

            <section className="sensors-section" aria-label="Indikator Sensor">
              {sensors.map((sensor) => (
                <div key={sensor.key} className="sensor-row">
                  <span className="sensor-label">{sensor.label}</span>

                  <div className="sensor-bar-col">
                    <span className="sensor-pct">{sensor.percentage}%</span>
                    <div
                      className="sensor-track"
                      role="progressbar"
                      aria-valuenow={sensor.percentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={sensor.label}
                    >
                      <div
                        className="sensor-fill"
                        style={{ width: `${sensor.percentage}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>

            <section
              className="quotes-card"
              aria-label="Quotes Pemeliharaan Tanaman"
            >
              <div className="quotes-header">
                <span className="quotes-tag">
                  Quotes Pemeliharaan Tanaman
                  {quote ? ` • ${quote.category}` : ""}
                </span>

                <button
                  type="button"
                  className="quotes-btn"
                  onClick={handleGenerateQuote}
                  disabled={loadingQuote}
                >
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                  </svg>
                  {loadingQuote ? "..." : "Refresh"}
                </button>
              </div>

              <p className="quotes-text">
                &ldquo;
                {quote?.quote ||
                  "Menyiram tanaman bukan soal seberapa sering, melainkan seberapa tepat memahami kelembapan tanahnya."}
                &rdquo;
              </p>

              <p className="quotes-tip">
                Tips:{" "}
                {quote?.tip ||
                  "Sentuh lapisan tanah sedalam 2–3 cm sebelum menyiram; siram hanya jika mulai terasa kering."}
              </p>
            </section>
          </>
        )}

        {activeTab === "chatbot" && (
          <>
            <header className="page-header">
              <h1 className="page-title">Chatbot Perawatan Tanaman</h1>
              <p className="page-subtitle">
                RAG Dokumen + MCP Sensor SQLite
              </p>
              <div className="chat-status-bar">
                <span
                  className={`status-tag ${
                    health?.llmConfigured ? "" : "warn"
                  }`}
                >
                  {health?.llmConfigured
                    ? `LLM Aktif: ${health.llmModel}`
                    : "GROQ_API_KEY belum diisi di backend/.env"}
                </span>
                <span className="status-tag">
                  RAG: {health?.rag?.chunkCount ?? 0} chunks
                </span>
                <span className="status-tag">MCP: SQLite</span>
              </div>
            </header>

            <section className="chat-panel">
              <div className="chat-chips">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="chat-chip"
                    onClick={() => void submitChat(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="chat-messages">
                {messages.map((msg) => (
                  <div key={msg.id} className={`chat-bubble ${msg.sender}`}>
                    <div>{msg.text}</div>

                    {msg.evidence && msg.evidence.length > 0 && (
                      <div className="evidence-box">
                        {msg.evidence.map((ev, idx) => (
                          <details
                            key={`${msg.id}-ev-${idx}`}
                            className="evidence-item"
                          >
                            <summary>
                              [{ev.sourceType}] {ev.tool} — {ev.summary}
                            </summary>
                            <div className="evidence-raw">{ev.rawPreview}</div>
                          </details>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form className="chat-form" onSubmit={handleChatForm}>
                <input
                  className="chat-input"
                  type="text"
                  placeholder="Tulis pertanyaan tentang tanaman atau sensor..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                />
                <button
                  className="chat-send"
                  type="submit"
                  disabled={sendingChat}
                >
                  {sendingChat ? "..." : "Kirim"}
                </button>
              </form>
            </section>
          </>
        )}

        {activeTab === "guide" && (
          <>
            <header className="page-header">
              <h1 className="page-title">Panduan Pemeliharaan Tanaman</h1>
              <p className="page-subtitle">
                Acuan parameter suhu, kelembapan, dan sirkulasi oksigen
              </p>
            </header>

            <section className="guides-grid">
              {guides.map((guide) => (
                <article key={guide.id} className="guide-card">
                  <div className="guide-top">
                    <h2 className="guide-title">{guide.title}</h2>
                    <span className="guide-metric">{guide.metric}</span>
                  </div>
                  <p className="guide-summary">{guide.summary}</p>
                  <ul className="guide-steps">
                    {guide.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
