import { Router, Request, Response } from "express";
import { PlantQuote } from "../types/plant";

const router = Router();

const QUOTES: PlantQuote[] = [
  {
    id: "q-1",
    quote:
      "Menyiram tanaman bukan soal seberapa sering, melainkan seberapa tepat memahami kelembapan tanahnya.",
    tip: "Sentuh lapisan tanah sedalam 2–3 cm sebelum menyiram; siram hanya jika mulai terasa kering.",
    category: "Penyiraman",
  },
  {
    id: "q-2",
    quote:
      "Daun yang sehat adalah cerminan dari akar yang bernapas lega dan suhu ruang yang bersahabat.",
    tip: "Pastikan pot memiliki lubang drainase agar oksigen tetap mencapai area akar.",
    category: "Oksigen & Akar",
  },
  {
    id: "q-3",
    quote:
      "Cahaya lembut di pagi hari memberi energi tanpa membakar helai daun yang paling muda.",
    tip: "Tempatkan tanaman indoor dekat jendela timur atau gunakan tirai tipis untuk cahaya tidak langsung.",
    category: "Pencahayaan",
  },
  {
    id: "q-4",
    quote:
      "Merawat tanaman mengajarkan kesabaran: pertumbuhan sejati terjadi perlahan di balik ketenangan.",
    tip: "Bersihkan debu pada daun setiap dua minggu sekali agar fotosintesis berjalan maksimal.",
    category: "Perawatan Daun",
  },
  {
    id: "q-5",
    quote:
      "Kelembapan udara yang seimbang menjaga ujung daun tetap hijau segar tanpa kering kecokelatan.",
    tip: "Kelompokkan beberapa tanaman berdekatan atau gunakan pebble tray untuk menjaga kelembapan mikro.",
    category: "Kelembapan",
  },
  {
    id: "q-6",
    quote:
      "Suhu yang stabil membuat tanaman tidak stres dan siap menumbuhkan tunas-tunas baru.",
    tip: "Jauhkan tanaman dari hembusan langsung AC atau jendela yang terlalu panas di siang hari.",
    category: "Suhu Ruang",
  },
  {
    id: "q-7",
    quote:
      "Sedikit nutrisi yang teratur jauh lebih baik daripada pupuk berlebihan yang membakar akar.",
    tip: "Berikan pupuk cair dosis setengah setiap 3–4 minggu saat musim pertumbuhan aktif.",
    category: "Nutrisi",
  },
  {
    id: "q-8",
    quote:
      "Putar pot seperempat putaran tiap minggu agar batang tumbuh tegak dan daun mendapat cahaya merata.",
    tip: "Rotasi rutin mencegah tanaman tumbuh miring hanya ke satu arah cahaya.",
    category: "Pertumbuhan",
  },
  {
    id: "q-9",
    quote:
      "Memangkas daun kering bukan kehilangan, melainkan memberi ruang bagi energi baru untuk tumbuh.",
    tip: "Gunakan gunting bersih dan steril saat memangkas daun yang menguning atau layu.",
    category: "Pemangkasan",
  },
  {
    id: "q-10",
    quote:
      "Sirkulasi udara yang baik adalah perisai alami terbaik untuk mencegah jamur dan hama daun.",
    tip: "Buka ventilasi ruangan secara berkala agar aliran oksigen di sekitar tanaman tetap segar.",
    category: "Sirkulasi Udara",
  },
];

router.get("/", (_req: Request, res: Response) => {
  res.json({ data: QUOTES });
});

router.get("/random", (req: Request, res: Response) => {
  const excludeId = typeof req.query.excludeId === "string" ? req.query.excludeId : "";
  const pool = QUOTES.filter((q) => q.id !== excludeId);
  const candidates = pool.length > 0 ? pool : QUOTES;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  res.json({ data: chosen });
});

export default router;
