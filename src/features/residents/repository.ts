import { SESSION_TTL_MS } from '../../shared/constants.ts';
import type { ResidentRow, SessionFlow, SessionRow } from '../../shared/types.ts';

export function createResidentsRepo(db: D1Database) {
  return {
    async tryRecordUpdate(updateId: number): Promise<boolean> {
      const result = await db
        .prepare('INSERT OR IGNORE INTO osbb_processed_updates (update_id) VALUES (?)')
        .bind(updateId)
        .run();
      return (result.meta.changes ?? 0) > 0;
    },

    async upsertResident(input: {
      telegramId: number;
      username?: string | null;
      firstName?: string | null;
    }): Promise<void> {
      await db
        .prepare(
          `INSERT INTO osbb_residents (telegram_id, username, first_name)
           VALUES (?, ?, ?)
           ON CONFLICT(telegram_id) DO UPDATE SET
             username = excluded.username,
             first_name = excluded.first_name,
             updated_at = datetime('now')`,
        )
        .bind(input.telegramId, input.username ?? null, input.firstName ?? null)
        .run();
    },

    async updateProfile(telegramId: number, apartment: string, phone: string): Promise<void> {
      await db
        .prepare(
          `UPDATE osbb_residents
           SET apartment = ?, phone = ?, updated_at = datetime('now')
           WHERE telegram_id = ?`,
        )
        .bind(apartment, phone, telegramId)
        .run();
    },

    async getResident(telegramId: number): Promise<ResidentRow | null> {
      return db
        .prepare('SELECT * FROM osbb_residents WHERE telegram_id = ?')
        .bind(telegramId)
        .first<ResidentRow>();
    },

    async listResidentIds(limit = 500): Promise<number[]> {
      const { results } = await db
        .prepare('SELECT telegram_id FROM osbb_residents ORDER BY created_at ASC LIMIT ?')
        .bind(limit)
        .all<{ telegram_id: number }>();
      return results.map((r) => r.telegram_id);
    },

    async getSession(telegramId: number): Promise<SessionRow | null> {
      const row = await db
        .prepare('SELECT * FROM osbb_sessions WHERE telegram_id = ?')
        .bind(telegramId)
        .first<SessionRow>();
      if (!row) return null;
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await db.prepare('DELETE FROM osbb_sessions WHERE telegram_id = ?').bind(telegramId).run();
        return null;
      }
      return row;
    },

    async setSession(
      telegramId: number,
      flow: SessionFlow,
      step: string,
      data: Record<string, unknown>,
    ): Promise<void> {
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      await db
        .prepare(
          `INSERT INTO osbb_sessions (telegram_id, flow, step, data_json, expires_at, updated_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(telegram_id) DO UPDATE SET
             flow = excluded.flow,
             step = excluded.step,
             data_json = excluded.data_json,
             expires_at = excluded.expires_at,
             updated_at = datetime('now')`,
        )
        .bind(telegramId, flow, step, JSON.stringify(data), expiresAt)
        .run();
    },

    async clearSession(telegramId: number): Promise<void> {
      await db.prepare('DELETE FROM osbb_sessions WHERE telegram_id = ?').bind(telegramId).run();
    },

    async tryClaimReminder(telegramId: number, period: string): Promise<boolean> {
      const result = await db
        .prepare('INSERT OR IGNORE INTO osbb_reminder_logs (telegram_id, period) VALUES (?, ?)')
        .bind(telegramId, period)
        .run();
      return (result.meta.changes ?? 0) > 0;
    },
  };
}

export type ResidentsRepo = ReturnType<typeof createResidentsRepo>;
