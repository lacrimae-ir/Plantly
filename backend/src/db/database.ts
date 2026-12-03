import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

export interface SensorReadingRow {
  id: number;
  plant_name: string;
  location: string;
  suhu_c: number;
  suhu_pct: number;
  kelembapan_pct: number;
  oksigen_val: number;
  oksigen_pct: number;
  soil_moisture_pct: number;
  status: string;
  recorded_at: string;
}

export interface WateringScheduleRow {
  id: number;
  plant_name: string;
  interval_days: number;
  last_watered: string;
  next_watering: string;
  notes: string;
}

export interface DocChunkRow {
  id: string;
  source_file: string;
  section: string;
  content: string;
  embedding_json: string;
  updated_at: string;
}

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  if (process.env.PLANTCARE_DB_PATH) {
    return path.resolve(process.env.PLANTCARE_DB_PATH);
  }
  return path.resolve(__dirname, "..", "..", "data", "plantcare.sqlite");
}

function addDaysIso(baseDate: Date, days: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS sensor_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plant_name TEXT NOT NULL,
      location TEXT NOT NULL,
      suhu_c REAL NOT NULL,
      suhu_pct INTEGER NOT NULL,
      kelembapan_pct INTEGER NOT NULL,
      oksigen_val REAL NOT NULL,
      oksigen_pct INTEGER NOT NULL,
      soil_moisture_pct INTEGER NOT NULL,
      status TEXT NOT NULL,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS watering_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plant_name TEXT NOT NULL UNIQUE,
      interval_days INTEGER NOT NULL,
      last_watered TEXT NOT NULL,
      next_watering TEXT NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doc_chunks (
      id TEXT PRIMARY KEY,
      source_file TEXT NOT NULL,
      section TEXT NOT NULL,
      content TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const sensorRows = db
    .prepare("SELECT plant_name FROM sensor_readings")
    .all() as unknown as Array<{ plant_name: string }>;

  if (
    sensorRows.length !== 1 ||
    sensorRows[0].plant_name !== "Bunga Coreopsis"
  ) {
    db.exec("DELETE FROM sensor_readings");
    const now = new Date().toISOString();
    const insertSensor = db.prepare(`
      INSERT INTO sensor_readings (
        plant_name, location, suhu_c, suhu_pct, kelembapan_pct,
        oksigen_val, oksigen_pct, soil_moisture_pct, status, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertSensor.run(
      "Bunga Coreopsis",
      "Ruang Tamu",
      24,
      65,
      65,
      20.8,
      65,
      58,
      "optimal",
      now
    );
  }

  const schedRows = db
    .prepare("SELECT plant_name FROM watering_schedules")
    .all() as unknown as Array<{ plant_name: string }>;

  if (
    schedRows.length !== 1 ||
    schedRows[0].plant_name !== "Bunga Coreopsis"
  ) {
    db.exec("DELETE FROM watering_schedules");
    const today = new Date();
    const insertSched = db.prepare(`
      INSERT INTO watering_schedules (
        plant_name, interval_days, last_watered, next_watering, notes
      ) VALUES (?, ?, ?, ?, ?)
    `);

    insertSched.run(
      "Bunga Coreopsis",
      4,
      addDaysIso(today, -2),
      addDaysIso(today, 2),
      "Siram saat 2-3 cm lapisan atas tanah mulai mengering; jaga cahaya terang tidak langsung."
    );
  }

  dbInstance = db;
  return db;
}

export function getAllSensorReadings(): SensorReadingRow[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM sensor_readings ORDER BY id ASC")
    .all() as unknown as SensorReadingRow[];
}

export function getPrimarySensorReading(): SensorReadingRow {
  const rows = getAllSensorReadings();
  return rows[0];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function refreshAllSensorReadings(): SensorReadingRow[] {
  const db = getDb();
  const rows = getAllSensorReadings();
  const now = new Date().toISOString();

  const updateStmt = db.prepare(`
    UPDATE sensor_readings
    SET suhu_c = ?, suhu_pct = ?, kelembapan_pct = ?,
        oksigen_val = ?, oksigen_pct = ?, soil_moisture_pct = ?,
        status = ?, recorded_at = ?
    WHERE id = ?
  `);

  for (const row of rows) {
    const suhuPct = clamp(55 + Math.floor(Math.random() * 26), 40, 90);
    const suhuC = Math.round(18 + (suhuPct / 100) * 14);
    const humPct = clamp(50 + Math.floor(Math.random() * 30), 38, 90);
    const oxyPct = clamp(58 + Math.floor(Math.random() * 24), 48, 94);
    const oxyVal = Number((19.2 + (oxyPct / 100) * 2.5).toFixed(1));
    const soilPct = clamp(35 + Math.floor(Math.random() * 40), 20, 88);
    const status =
      suhuC >= 20 && suhuC <= 27 && humPct >= 55 && humPct <= 75
        ? "optimal"
        : "perhatian";

    updateStmt.run(
      suhuC,
      suhuPct,
      humPct,
      oxyVal,
      oxyPct,
      soilPct,
      status,
      now,
      row.id
    );
  }

  return getAllSensorReadings();
}
