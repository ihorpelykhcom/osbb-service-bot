import type { MeterType } from '../../shared/constants.ts';
import type { MeterReadingRow } from '../../shared/types.ts';

export function createMetersRepo(db: D1Database) {
  return {
    async getPreviousReading(
      telegramId: number,
      meterType: MeterType,
      beforePeriod: string,
    ): Promise<MeterReadingRow | null> {
      return db
        .prepare(
          `SELECT * FROM osbb_meter_readings
           WHERE telegram_id = ? AND meter_type = ? AND period < ?
           ORDER BY period DESC
           LIMIT 1`,
        )
        .bind(telegramId, meterType, beforePeriod)
        .first<MeterReadingRow>();
    },

    async upsertReading(input: {
      telegramId: number;
      apartment: string | null;
      meterType: MeterType;
      period: string;
      value: number;
      previousValue: number | null;
      delta: number | null;
    }): Promise<void> {
      await db
        .prepare(
          `INSERT INTO osbb_meter_readings
             (telegram_id, apartment, meter_type, period, reading_value, previous_value, delta)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(telegram_id, meter_type, period) DO UPDATE SET
             apartment = excluded.apartment,
             reading_value = excluded.reading_value,
             previous_value = excluded.previous_value,
             delta = excluded.delta,
             updated_at = datetime('now')`,
        )
        .bind(
          input.telegramId,
          input.apartment,
          input.meterType,
          input.period,
          input.value,
          input.previousValue,
          input.delta,
        )
        .run();
    },

    async listResidentHistory(telegramId: number, limit = 12): Promise<MeterReadingRow[]> {
      const { results } = await db
        .prepare(
          `SELECT * FROM osbb_meter_readings
           WHERE telegram_id = ?
           ORDER BY period DESC, meter_type ASC
           LIMIT ?`,
        )
        .bind(telegramId, limit)
        .all<MeterReadingRow>();
      return results;
    },

    async listByPeriod(period: string, limit = 1000): Promise<MeterReadingRow[]> {
      const { results } = await db
        .prepare(
          `SELECT * FROM osbb_meter_readings
           WHERE period = ?
           ORDER BY apartment ASC, meter_type ASC
           LIMIT ?`,
        )
        .bind(period, limit)
        .all<MeterReadingRow>();
      return results;
    },

    async listResidentsWithoutReadings(period: string, limit = 100): Promise<number[]> {
      const { results } = await db
        .prepare(
          `SELECT r.telegram_id
           FROM osbb_residents r
           WHERE NOT EXISTS (
             SELECT 1 FROM osbb_meter_readings m
             WHERE m.telegram_id = r.telegram_id AND m.period = ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM osbb_reminder_logs l
             WHERE l.telegram_id = r.telegram_id AND l.period = ?
           )
           ORDER BY r.created_at ASC
           LIMIT ?`,
        )
        .bind(period, period, limit)
        .all<{ telegram_id: number }>();
      return results.map((r) => r.telegram_id);
    },
  };
}

export type MetersRepo = ReturnType<typeof createMetersRepo>;
