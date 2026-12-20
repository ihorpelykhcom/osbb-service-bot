import type { TicketStatus } from '../../shared/constants.ts';
import type { StatusHistoryEntry, TicketRow } from '../../shared/types.ts';

export function createTicketsRepo(db: D1Database) {
  return {
    async createTicket(input: {
      telegramId: number;
      apartment: string | null;
      category: string;
      description: string;
      photoFileId: string | null;
    }): Promise<TicketRow> {
      const initialHistory: StatusHistoryEntry[] = [
        { status: 'new', at: new Date().toISOString(), by: input.telegramId },
      ];
      const inserted = await db
        .prepare(
          `INSERT INTO osbb_tickets
             (telegram_id, apartment, category, description, photo_file_id, status, status_history_json)
           VALUES (?, ?, ?, ?, ?, 'new', ?)`,
        )
        .bind(
          input.telegramId,
          input.apartment,
          input.category,
          input.description,
          input.photoFileId,
          JSON.stringify(initialHistory),
        )
        .run();
      const id = Number(inserted.meta.last_row_id);
      const row = await db.prepare('SELECT * FROM osbb_tickets WHERE id = ?').bind(id).first<TicketRow>();
      if (!row) {
        throw new Error('Failed to load created ticket');
      }
      return row;
    },

    async getTicket(id: number): Promise<TicketRow | null> {
      return db.prepare('SELECT * FROM osbb_tickets WHERE id = ?').bind(id).first<TicketRow>();
    },

    async listByResident(telegramId: number, limit = 10): Promise<TicketRow[]> {
      const { results } = await db
        .prepare(
          `SELECT * FROM osbb_tickets
           WHERE telegram_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(telegramId, limit)
        .all<TicketRow>();
      return results;
    },

    async updateStatus(id: number, nextStatus: TicketStatus, actorId: number): Promise<TicketRow | null> {
      const existing = await db.prepare('SELECT * FROM osbb_tickets WHERE id = ?').bind(id).first<TicketRow>();
      if (!existing) return null;

      let history: StatusHistoryEntry[] = [];
      try {
        history = JSON.parse(existing.status_history_json) as StatusHistoryEntry[];
        if (!Array.isArray(history)) history = [];
      } catch {
        history = [];
      }
      history.push({ status: nextStatus, at: new Date().toISOString(), by: actorId });

      await db
        .prepare(
          `UPDATE osbb_tickets
           SET status = ?, status_history_json = ?, updated_at = datetime('now')
           WHERE id = ?`,
        )
        .bind(nextStatus, JSON.stringify(history), id)
        .run();

      return db.prepare('SELECT * FROM osbb_tickets WHERE id = ?').bind(id).first<TicketRow>();
    },
  };
}

export type TicketsRepo = ReturnType<typeof createTicketsRepo>;
