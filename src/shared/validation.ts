import { TICKET_TRANSITIONS } from './constants.ts';
import type { TicketStatus } from './constants.ts';
import type { MeterValidationResult } from './types.ts';

export function normalizeApartment(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned || cleaned.length > 16) return null;
  if (!/^[0-9]+[0-9a-zA-Zа-яА-ЯіІїЇєЄґҐ\-\/]*$/.test(cleaned)) return null;
  return cleaned;
}

export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  const onlyDigits = digits.replace(/\+/g, '');
  if (onlyDigits.length < 9 || onlyDigits.length > 15) return null;
  if (digits.startsWith('+')) return digits;
  if (onlyDigits.startsWith('0') && onlyDigits.length === 10) return `+38${onlyDigits}`;
  return `+${onlyDigits}`;
}

export function parseMeterReading(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > 9_999_999) return null;
  return Math.round(value * 1000) / 1000;
}

export function validateMeterReading(raw: string, previousValue: number | null): MeterValidationResult {
  const value = parseMeterReading(raw);
  if (value === null) {
    return {
      ok: false,
      error: 'Введіть коректне невідʼємне число (наприклад: 124.5 або 380).',
    };
  }
  if (previousValue !== null && value < previousValue) {
    return {
      ok: false,
      value,
      warning: `Новий показник (${value}) менший за попередній (${previousValue}). Перевірте цифри та введіть ще раз або зверніться до правління ОСББ.`,
      error: `Показник не може бути меншим за попередній (${previousValue}).`,
    };
  }
  const delta = previousValue === null ? null : Math.round((value - previousValue) * 1000) / 1000;
  return { ok: true, value, delta };
}

export function canTransitionTicket(from: TicketStatus, to: TicketStatus): boolean {
  return TICKET_TRANSITIONS[from].includes(to);
}

export function renderProgressBar(votes: number, totalVotes: number, width = 10): { bar: string; percent: number } {
  const safeWidth = Math.max(1, Math.min(20, Math.floor(width)));
  if (totalVotes <= 0 || votes <= 0) {
    return { bar: '░'.repeat(safeWidth), percent: 0 };
  }
  const ratio = Math.min(1, votes / totalVotes);
  const percent = Math.round(ratio * 100);
  const filled = Math.round(ratio * safeWidth);
  return {
    bar: `${'█'.repeat(filled)}${'░'.repeat(safeWidth - filled)}`,
    percent,
  };
}

export function parsePollInput(raw: string): { question: string; options: string[] } | null {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const question = lines[0]!;
  const options = lines
    .slice(1)
    .join(',')
    .split(',')
    .map((opt) => opt.trim())
    .filter(Boolean);
  if (question.length < 5 || question.length > 250) return null;
  if (options.length < 2 || options.length > 8) return null;
  if (options.some((opt) => opt.length > 80)) return null;
  return { question, options };
}

export function formatDelta(delta: number | null, unit: string): string {
  if (delta === null) return 'перший запис';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta} ${unit}`;
}
