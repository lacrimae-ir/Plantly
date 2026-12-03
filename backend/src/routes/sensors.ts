import { Router, Request, Response } from "express";
import {
  getAllSensorReadings,
  getPrimarySensorReading,
  refreshAllSensorReadings,
  SensorReadingRow,
} from "../db/database";
import { SensorMetric } from "../types/plant";

const router = Router();

function toSensorMetrics(row: SensorReadingRow): SensorMetric[] {
  return [
    {
      key: "suhu",
      label: "Suhu",
      percentage: row.suhu_pct,
      displayValue: `${row.suhu_c}°C`,
      idealRange: "20°C – 27°C",
      status: row.suhu_c >= 20 && row.suhu_c <= 27 ? "optimal" : "perhatian",
    },
    {
      key: "kelembapan",
      label: "Kelembapan",
      percentage: row.kelembapan_pct,
      displayValue: `${row.kelembapan_pct}% RH`,
      idealRange: "55% – 75% RH",
      status:
        row.kelembapan_pct >= 55 && row.kelembapan_pct <= 75
          ? "optimal"
          : "perhatian",
    },
    {
      key: "oksigen",
      label: "Oksigen",
      percentage: row.oksigen_pct,
      displayValue: `${row.oksigen_val}%`,
      idealRange: "19.5% – 22%",
      status: row.oksigen_val >= 19.5 ? "optimal" : "perhatian",
    },
  ];
}

router.get("/", (_req: Request, res: Response) => {
  const primary = getPrimarySensorReading();
  const allPlants = getAllSensorReadings();

  res.json({
    data: toSensorMetrics(primary),
    plantName: primary.plant_name,
    plants: allPlants,
    updatedAt: primary.recorded_at,
  });
});

router.post("/refresh", (_req: Request, res: Response) => {
  const allPlants = refreshAllSensorReadings();
  const primary = allPlants[0];

  res.json({
    data: toSensorMetrics(primary),
    plantName: primary.plant_name,
    plants: allPlants,
    updatedAt: primary.recorded_at,
  });
});

export default router;
