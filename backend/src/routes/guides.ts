import { Router, Request, Response } from "express";
import { PlantGuide } from "../types/plant";

const router = Router();

const GUIDES: PlantGuide[] = [
  {
    id: "g-suhu",
    title: "Menjaga Suhu Ideal Tanaman",
    metric: "Target: 20°C – 27°C",
    summary:
      "Suhu yang stabil menjaga metabolisme dan penyerapan nutrisi tanaman tetap seimbang.",
    steps: [
      "Jauhkan tanaman dari aliran udara langsung AC atau pemanas.",
      "Hindari perubahan suhu ekstrem antara siang dan malam.",
      "Gunakan tirai tipis jika posisi dekat jendela barat yang terik.",
    ],
  },
  {
    id: "g-kelembapan",
    title: "Mengatur Kelembapan Udara & Tanah",
    metric: "Target: 55% – 75% RH",
    summary:
      "Kelembapan cukup mencegah tepi daun mengering dan membantu bukaan stomata bekerja optimal.",
    steps: [
      "Cek kelembapan tanah sedalam 2–3 cm sebelum menyiram.",
      "Gunakan pebble tray atau humidifier di ruangan ber-AC.",
      "Lap daun secara lembut dengan kain lembap setiap dua minggu.",
    ],
  },
  {
    id: "g-oksigen",
    title: "Sirkulasi Udara & Oksigen Akar",
    metric: "Target: Media Porous & Ventilasi Baik",
    summary:
      "Akar membutuhkan oksigen untuk menyerap air dan mineral tanpa membusuk.",
    steps: [
      "Gunakan campuran media tanam porous (sekam bakar, perlite, cocopeat).",
      "Pastikan pot memiliki lubang drainase yang tidak tersumbat.",
      "Buka ventilasi atau jendela secara berkala untuk udara segar.",
    ],
  },
];

router.get("/", (_req: Request, res: Response) => {
  res.json({ data: GUIDES });
});

export default router;
