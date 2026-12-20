import type { Api } from 'grammy';
import type { AppConfig } from '../../config/env.ts';
import type { MetersRepo } from './repository.ts';
import type { ResidentsRepo } from '../residents/repository.ts';
import { BRAND_NAME, BROADCAST_BATCH_LIMIT } from '../../shared/constants.ts';
import { escapeHtml, getCurrentPeriod, truncateTelegramHtml } from '../../shared/utils.ts';

export async function runMonthlyMeterReminders(deps: {
  api: Api;
  config: AppConfig;
  residentsRepo: ResidentsRepo;
  metersRepo: MetersRepo;
}): Promise<{ period: string; sent: number; failed: number; skipped: number }> {
  const period = getCurrentPeriod(deps.config.timeZone);
  const candidates = await deps.metersRepo.listResidentsWithoutReadings(period, BROADCAST_BATCH_LIMIT);

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  const text = truncateTelegramHtml(
    [
      `⏰ <b>Нагадування від ${BRAND_NAME}</b>`,
      '',
      `Період прийому показників лічильників: <b>${escapeHtml(period)}</b> (20–25 число).`,
      'Ви ще не передали показники цього місяця.',
      '',
      'Натисніть «📊 Показники лічильників» у меню бота, щоб внести дані.',
    ].join('\n'),
  );

  for (const telegramId of candidates) {
    const claimed = await deps.residentsRepo.tryClaimReminder(telegramId, period);
    if (!claimed) {
      skipped += 1;
      continue;
    }
    try {
      await deps.api.sendMessage(telegramId, text, { parse_mode: 'HTML' });
      sent += 1;
    } catch {
      failed += 1;
    }
  }

  console.log(JSON.stringify({ event: 'meter_reminders_completed', period, sent, failed, skipped }));
  return { period, sent, failed, skipped };
}

export async function broadcastAnnouncement(deps: {
  api: Api;
  residentsRepo: ResidentsRepo;
  htmlMessage: string;
  limit?: number;
}): Promise<{ total: number; sent: number; failed: number }> {
  const cap = Math.min(deps.limit ?? BROADCAST_BATCH_LIMIT, BROADCAST_BATCH_LIMIT);
  const residentIds = await deps.residentsRepo.listResidentIds(cap);
  const safeMessage = truncateTelegramHtml(deps.htmlMessage);

  let sent = 0;
  let failed = 0;
  for (const telegramId of residentIds) {
    try {
      await deps.api.sendMessage(telegramId, safeMessage, { parse_mode: 'HTML' });
      sent += 1;
    } catch {
      failed += 1;
    }
  }

  return { total: residentIds.length, sent, failed };
}
