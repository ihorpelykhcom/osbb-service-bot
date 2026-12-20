import { TICKET_STATUS_LABELS } from '../../shared/constants.ts';
import type { StatusHistoryEntry, TicketRow } from '../../shared/types.ts';
import { escapeAndTruncate, escapeHtml, formatShortDate } from '../../shared/utils.ts';

export function formatTicketCard(ticket: TicketRow, includeHistory = false): string {
  const statusLabel = TICKET_STATUS_LABELS[ticket.status] ?? ticket.status;
  const lines = [
    `<b>Заявка #${ticket.id}</b> — ${statusLabel}`,
    `📂 Категорія: ${escapeHtml(ticket.category)}`,
    `🏠 Квартира: ${ticket.apartment ? escapeHtml(ticket.apartment) : 'не вказано'}`,
    `📝 ${escapeAndTruncate(ticket.description, 1000)}`,
    `🕒 Створено: ${formatShortDate(ticket.created_at)}`,
  ];
  if (includeHistory) {
    try {
      const history = JSON.parse(ticket.status_history_json) as StatusHistoryEntry[];
      if (Array.isArray(history) && history.length > 0) {
        const trail = history
          .map((item) => `${TICKET_STATUS_LABELS[item.status] ?? item.status} (${formatShortDate(item.at)})`)
          .join(' → ');
        lines.push(`🔄 Історія: ${trail}`);
      }
    } catch {
      // Ignore malformed history JSON.
    }
  }
  return lines.join('\n');
}
