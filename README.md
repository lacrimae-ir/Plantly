# PlantCare Desktop — Asisten Perawatan & Penyiraman Tanaman (RAG + MCP)

Proyek Akhir Sistem AI (**Jalur Gabungan: RAG & MCP**) bertema **Perawatan & Penyiraman Tanaman** yang dibangun menggunakan arsitektur terpisah:
- **Frontend**: Next.js (App Router + TypeScript, static export untuk desktop)
- **Backend**: Express + TypeScript (Orkestrator LLM Tool Calling, RAG Vector Store, dan MCP Client)
- **MCP Server**: `@modelcontextprotocol/sdk` (`StdioServerTransport`) terhubung ke database **SQLite**
- **Desktop Shell**: Electron.js (`electron/main.js` + `electron/preload.js`)

---

## Masalah yang Dipilih

Pemeliharaan tanaman hias indoor sering gagal karena pemilik tidak mengetahui apakah kondisi **suhu**, **kelembapan**, **oksigen/sirkulasi udara**, dan **kelembapan tanah** saat ini sudah sesuai, serta bingung mencari panduan perawatan yang tepat.  
Aplikasi ini menggabungkan:
1. **RAG (Retrieval-Augmented Generation)** untuk mencari panduan perawatan & troubleshooting tanaman dari dokumen (`backend/data/docs/*.md`) menggunakan model embedding **`Xenova/all-MiniLM-L6-v2`** (Hugging Face Transformers) dan penyimpanan vektor di **SQLite**.
2. **MCP (Model Context Protocol)** untuk membaca data terstruktur kondisi sensor terbaru dan jadwal penyiraman tanaman dari **SQLite** (`sensor_readings` dan `watering_schedules`), serta mencatat aktivitas penyiraman baru.
3. **LLM as Router / Tool Calling** via **Groq API** (`openai/gpt-oss-20b` / `openai/gpt-oss-120b`) yang otomatis memilih tool `search_docs` (RAG) dan/atau tool MCP (`get_plant_sensors`, `get_watering_schedule`, `record_watering`) sebelum menyusun jawaban beserta bukti sumbernya.

---

## Struktur Direktori

```text
.
├── backend/
│   ├── data/
│   │   └── docs/                # Dokumen pengetahuan Markdown untuk RAG
│   ├── src/
│   │   ├── ai/assistant.ts      # Orkestrator LLM Tool Calling (Groq API)
│   │   ├── db/database.ts       # Inisialisasi & query SQLite (node:sqlite)
│   │   ├── mcp/
│   │   │   ├── server.ts        # MCP Server (Stdio) membaca/menulis SQLite
│   │   │   └── client.ts        # MCP Client di backend Express
│   │   ├── rag/vectorStore.ts   # Chunking, embedding MiniLM-L6-v2, cosine search
│   │   └── routes/              # API /api/sensors, /api/quotes, /api/chat, /api/guides
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── public/models/           # Model 3D Bunga Coreopsis (.glb)
│   ├── src/
│   │   ├── app/                 # UI Home (3D + Sensor + Quotes), Chatbot (Bukti RAG/MCP), Guide
│   │   ├── components/          # Komponen viewer 3D Three.js (FlowerModel3D)
│   │   └── lib/api.ts           # Client API ke backend terpisah
│   ├── .env.example
│   └── package.json
├── electron/
│   ├── main.js                  # Desktop window, preload, static server, embedded backend
│   ├── preload.js               # IPC Bridge aman
│   └── staticServer.js          # HTTP server lokal untuk build statis Next.js
└── package.json                 # Script dev, build, start:electron, package
```

---

## Cara Setup

> **Prasyarat:** Node.js **v22 atau lebih baru** (diperlukan untuk modul bawaan `node:sqlite`).

### 1. Install semua dependensi
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Konfigurasi Environment Variable
Salin file `.env.example` di folder `backend/` menjadi `backend/.env`:
```bash
cp backend/.env.example backend/.env
```
Lalu isi `GROQ_API_KEY` dengan API key dari [Groq Console](https://console.groq.com):
```env
PORT=4000
CORS_ORIGIN=*
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxx
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=openai/gpt-oss-20b
```
*(Jangan pernah mengunggah file `.env` atau API key ke GitHub.)*

---

## Cara Menjalankan

### Mode Development (Backend + Next.js + Electron)
```bash
npm run dev
```

### Mode Production di Electron
```bash
npm run start:electron
```

### Menjalankan Komponen Secara Terpisah
- Backend API: `npm run dev:backend` (berjalan di `http://127.0.0.1:4000`)
- Frontend Next.js: `npm run dev:frontend` (berjalan di `http://localhost:3000`)
- Build semua: `npm run build`
- MCP Server standalone (setelah `npm run build`): `npm --prefix backend run mcp`

---

## Contoh Pertanyaan Demo (3 Skenario)

1. **Pertanyaan Normal dengan Bukti (RAG & MCP)**
   - *"Cek sensor Bunga Coreopsis dan apakah perlu disiram?"* -> LLM memanggil tool MCP (`get_plant_sensors`, `get_watering_schedule`) + RAG (`search_docs`), lalu menampilkan bukti di panel **RAG & MCP** bawah balasan.
   - *"Kenapa daun tanaman menguning?"* -> LLM memanggil `search_docs` dan mengutip `03_troubleshooting_daun_dan_hama.md` / `01_panduan_penyiraman_tanaman.md`.
2. **Informasi Tidak Tersedia**
   - *"Berapa data sensor tanaman Anggrek Hitam?"* -> Tool MCP mengembalikan data tidak ditemukan, dan asisten menjawab jujur bahwa data/dokumen tersebut tidak tersedia tanpa mengarang.
3. **Kasus Negatif (Out-of-Scope / Input Tidak Valid)**
   - *"Siapa pemenang Piala Dunia 2022?"* atau input kosong -> Asisten menolak dengan sopan sesuai batasan perannya sebagai asisten perawatan tanaman.
