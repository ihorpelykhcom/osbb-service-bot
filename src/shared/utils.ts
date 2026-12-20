import { TELEGRAM_MAX_MESSAGE_LENGTH } from './constants.ts';

export async function constantTimeEqual(expected: string, actual: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const a = encoder.encode(expected);
  const b = encoder.encode(actual);
  const maxLen = Math.max(a.length, b.length, 1);
  const aHash = new Uint8Array(await crypto.subtle.digest('SHA-256', a));
  const bHash = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  let diff = a.length ^ b.length;
  for (let i = 0; i < aHash.length; i += 1) {
    diff |= aHash[i]! ^ bHash[i]!;
  }
  void maxLen;
  return diff === 0;
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function escapeAndTruncate(plainText: string, maxPlainLength = 3500): string {
  if (maxPlainLength <= 0) return '';
  if (plainText.length <= maxPlainLength) {
    return escapeHtml(plainText);
  }
  const sliceLen = Math.max(0, maxPlainLength - 1);
  return `${escapeHtml(plainText.slice(0, sliceLen))}…`;
}

/**
 * Guarantees a rendered HTML Telegram message does not exceed 4096 chars
 * without splitting an HTML entity or leaving an unclosed simple tag.
 */
export function truncateTelegramHtml(html: string, limit = TELEGRAM_MAX_MESSAGE_LENGTH): string {
  if (html.length <= limit) return html;
  let cut = Math.max(0, limit - 1);
  // Avoid cutting inside an HTML entity like &amp; or &lt;
  const lastAmp = html.lastIndexOf('&', cut);
  const lastSemi = html.lastIndexOf(';', cut);
  if (lastAmp > lastSemi && cut - lastAmp < 10) {
    cut = lastAmp;
  }
  // Avoid cutting inside an HTML tag like <b> or </a>
  const lastLt = html.lastIndexOf('<', cut);
  const lastGt = html.lastIndexOf('>', cut);
  if (lastLt > lastGt) {
    cut = lastLt;
  }
  return `${html.slice(0, cut)}…`;
}

/**
 * Formula-safe CSV cell escaping (guards against spreadsheet formula injection).
 */
export function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

export function buildCsv(headers: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function getCurrentPeriod(timeZone: string, date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? String(date.getUTCFullYear());
  const month = parts.find((p) => p.type === 'month')?.value ?? String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatShortDate(iso: string): string {
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return iso;
  const dd = String(parsed.getUTCDate()).padStart(2, '0');
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export async function safeAnswerCallback(
  ctx: { callbackQuery?: unknown; answerCallbackQuery?: (opts?: { text?: string; show_alert?: boolean }) => Promise<unknown> },
  opts?: { text?: string; show_alert?: boolean },
): Promise<void> {
  if (!ctx.callbackQuery || !ctx.answerCallbackQuery) return;
  try {
    await ctx.answerCallbackQuery(opts);
  } catch {
    // Ignore expired or duplicate callback query answers.
  }
}
