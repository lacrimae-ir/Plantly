import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getDb, SensorReadingRow, WateringScheduleRow } from "../db/database";

const server = new McpServer({
  name: "plantcare-mcp-server",
  version: "1.0.0",
});

server.tool(
  "get_plant_sensors",
  "Membaca data sensor kondisi tanaman terbaru (suhu, kelembapan udara, oksigen, dan kelembapan tanah) dari database SQLite.",
  {
    plant_name: z
      .string()
      .optional()
      .describe(
        "Nama tanaman opsional untuk filter (misal: Bunga Coreopsis). Kosongkan untuk membaca data tanaman."
      ),
  },
  async ({ plant_name }) => {
    const db = getDb();
    let rows: SensorReadingRow[];

    if (plant_name && plant_name.trim()) {
      const pattern = `%${plant_name.trim()}%`;
      rows = db
        .prepare(
          "SELECT * FROM sensor_readings WHERE LOWER(plant_name) LIKE LOWER(?) ORDER BY id ASC"
        )
        .all(pattern) as unknown as SensorReadingRow[];
    } else {
      rows = db
        .prepare("SELECT * FROM sensor_readings ORDER BY id ASC")
        .all() as unknown as SensorReadingRow[];
    }

    if (rows.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              found: false,
              message: plant_name
                ? `Data sensor untuk tanaman '${plant_name}' tidak ditemukan di database.`
                : "Belum ada data sensor tanaman di database.",
              data: [],
            }),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            found: true,
            source: "SQLite (sensor_readings)",
            count: rows.length,
            data: rows,
          }),
        },
      ],
    };
  }
);

server.tool(
  "get_watering_schedule",
  "Membaca jadwal penyiraman tanaman (terakhir disiram, jadwal berikutnya, interval, dan catatan) dari database SQLite.",
  {
    plant_name: z
      .string()
      .optional()
      .describe("Nama tanaman opsional untuk memfilter jadwal penyiraman."),
  },
  async ({ plant_name }) => {
    const db = getDb();
    let rows: WateringScheduleRow[];

    if (plant_name && plant_name.trim()) {
      const pattern = `%${plant_name.trim()}%`;
      rows = db
        .prepare(
          "SELECT * FROM watering_schedules WHERE LOWER(plant_name) LIKE LOWER(?) ORDER BY id ASC"
        )
        .all(pattern) as unknown as WateringScheduleRow[];
    } else {
      rows = db
        .prepare("SELECT * FROM watering_schedules ORDER BY id ASC")
        .all() as unknown as WateringScheduleRow[];
    }

    if (rows.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              found: false,
              message: plant_name
                ? `Jadwal penyiraman untuk tanaman '${plant_name}' tidak ditemukan di database.`
                : "Jadwal penyiraman masih kosong.",
              data: [],
            }),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            found: true,
            source: "SQLite (watering_schedules)",
            count: rows.length,
            data: rows,
          }),
        },
      ],
    };
  }
);

server.tool(
  "record_watering",
  "Mencatat penyiraman tanaman hari ini ke database SQLite dan memperbarui jadwal penyiraman berikutnya.",
  {
    plant_name: z
      .string()
      .min(1)
      .describe("Nama tanaman yang baru saja disiram (misal: Bunga Coreopsis)."),
  },
  async ({ plant_name }) => {
    const db = getDb();
    const pattern = `%${plant_name.trim()}%`;
    const schedule = db
      .prepare(
        "SELECT * FROM watering_schedules WHERE LOWER(plant_name) LIKE LOWER(?) LIMIT 1"
      )
      .get(pattern) as WateringScheduleRow | undefined;

    if (!schedule) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              updated: false,
              message: `Tanaman '${plant_name}' tidak terdaftar di database jadwal penyiraman.`,
            }),
          },
        ],
      };
    }

    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const nextDate = new Date(today);
    nextDate.setDate(nextDate.getDate() + schedule.interval_days);
    const nextIso = nextDate.toISOString().slice(0, 10);

    db.prepare(
      "UPDATE watering_schedules SET last_watered = ?, next_watering = ? WHERE id = ?"
    ).run(todayIso, nextIso, schedule.id);

    db.prepare(
      "UPDATE sensor_readings SET soil_moisture_pct = 72, recorded_at = ? WHERE LOWER(plant_name) = LOWER(?)"
    ).run(new Date().toISOString(), schedule.plant_name);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            updated: true,
            plant_name: schedule.plant_name,
            last_watered: todayIso,
            next_watering: nextIso,
            soil_moisture_pct: 72,
          }),
        },
      ],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[MCP Server] Fatal error:", err);
  process.exit(1);
});
