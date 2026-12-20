import type { AnnouncementRow, PollOptionCount, PollRow } from '../../shared/types.ts';

export function createCommunityRepo(db: D1Database) {
  return {
    async listActivePolls(limit = 5): Promise<PollRow[]> {
      const { results } = await db
        .prepare(
          `SELECT * FROM osbb_polls
           WHERE is_active = 1
           ORDER BY id DESC
           LIMIT ?`,
        )
        .bind(limit)
        .all<PollRow>();
      return results;
    },

    async getPoll(pollId: number): Promise<PollRow | null> {
      return db.prepare('SELECT * FROM osbb_polls WHERE id = ?').bind(pollId).first<PollRow>();
    },

    async createPoll(question: string, options: string[], createdBy: number): Promise<PollRow> {
      const inserted = await db
        .prepare(
          `INSERT INTO osbb_polls (question, options_json, is_active, created_by)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(question, JSON.stringify(options), createdBy)
        .run();
      const id = Number(inserted.meta.last_row_id);
      const row = await db.prepare('SELECT * FROM osbb_polls WHERE id = ?').bind(id).first<PollRow>();
      if (!row) throw new Error('Failed to load created poll');
      return row;
    },

    async closePoll(pollId: number): Promise<boolean> {
      const result = await db
        .prepare(
          `UPDATE osbb_polls
           SET is_active = 0, closed_at = datetime('now')
           WHERE id = ? AND is_active = 1`,
        )
        .bind(pollId)
        .run();
      return (result.meta.changes ?? 0) > 0;
    },

    async tryVote(pollId: number, telegramId: number, optionIndex: number): Promise<boolean> {
      const result = await db
        .prepare(
          `INSERT OR IGNORE INTO osbb_poll_votes (poll_id, telegram_id, option_index)
           VALUES (?, ?, ?)`,
        )
        .bind(pollId, telegramId, optionIndex)
        .run();
      return (result.meta.changes ?? 0) > 0;
    },

    async getUserVote(pollId: number, telegramId: number): Promise<number | null> {
      const row = await db
        .prepare('SELECT option_index FROM osbb_poll_votes WHERE poll_id = ? AND telegram_id = ?')
        .bind(pollId, telegramId)
        .first<{ option_index: number }>();
      return row ? row.option_index : null;
    },

    async getPollCounts(pollId: number): Promise<PollOptionCount[]> {
      const { results } = await db
        .prepare(
          `SELECT option_index, COUNT(*) AS votes
           FROM osbb_poll_votes
           WHERE poll_id = ?
           GROUP BY option_index`,
        )
        .bind(pollId)
        .all<PollOptionCount>();
      return results;
    },

    async listAnnouncements(limit = 5): Promise<AnnouncementRow[]> {
      const { results } = await db
        .prepare(
          `SELECT * FROM osbb_announcements
           ORDER BY is_pinned DESC, id DESC
           LIMIT ?`,
        )
        .bind(limit)
        .all<AnnouncementRow>();
      return results;
    },

    async createAnnouncement(input: {
      title: string;
      body: string;
      isPinned: boolean;
      createdBy: number;
    }): Promise<AnnouncementRow> {
      const inserted = await db
        .prepare(
          `INSERT INTO osbb_announcements (title, body, is_pinned, created_by)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(input.title, input.body, input.isPinned ? 1 : 0, input.createdBy)
        .run();
      const id = Number(inserted.meta.last_row_id);
      const row = await db
        .prepare('SELECT * FROM osbb_announcements WHERE id = ?')
        .bind(id)
        .first<AnnouncementRow>();
      if (!row) throw new Error('Failed to load created announcement');
      return row;
    },
  };
}

export type CommunityRepo = ReturnType<typeof createCommunityRepo>;
