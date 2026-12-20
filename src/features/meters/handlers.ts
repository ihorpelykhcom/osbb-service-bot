import { InputFile } from 'grammy';
import type { Bot, Context } from 'grammy';
import { isAdmin } from '../../config/env.ts';
import type { AppConfig } from '../../config/env.ts';
import type { MetersRepo } from './repository.ts';
import type { ResidentsRepo } from '../residents/repository.ts';
import { METER_TYPES } from '../../shared/constants.ts';
import type { MeterType } from '../../shared/constants.ts';
import {
  buildCsv,
  escapeHtml,
  getCurrentPeriod,
  safeAnswerCallback,
  truncateTelegramHtml,
} from '../../shared/utils.ts';
import { formatDelta, validateMeterReading } from '../../shared/validation.ts';
import { metersMenuKeyboard } from '../keyboards.ts';

export async function showMetersMenu(ctx: Context, config: AppConfig): Promise<void> {
  const period = getCurrentPeriod(config.timeZone);
  await ctx.reply(
    [
      '📊 <b>Показники лічильників</b>',
      `Період: <b>${escapeHtml(period)}</b>`,
      '',
      'Оберіть лічильник для передачі показників:',
    ].join('\n'),
    {
      parse_mode: 'HTML',
      reply_markup: metersMenuKeyboard(isAdmin(config, ctx.from?.id)),
    },
  );
}

export async function handleMeterSessionText(
  ctx: Context,
  deps: { residentsRepo: ResidentsRepo; metersRepo: MetersRepo; config: AppConfig },
  step: string,
  data: Record<string, unknown>,
  text: string,
): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || step !== 'value') return false;
  const meterType = data.meterType as MeterType;
  const info = METER_TYPES[meterType];
  if (!info) return false;

  const period = getCurrentPeriod(deps.config.timeZone);
  const previous = await deps.metersRepo.getPreviousReading(userId, meterType, period);
  const previousValue = previous ? previous.reading_value : null;
  const validation = validateMeterReading(text, previousValue);

  if (!validation.ok || validation.value === undefined) {
    const msg = validation.warning ?? validation.error ?? 'Некоректне значення.';
    await ctx.reply(`⚠️ ${msg}`);
    return true;
  }

  const resident = await deps.residentsRepo.getResident(userId);
  await deps.metersRepo.upsertReading({
    telegramId: userId,
    apartment: resident?.apartment ?? null,
    meterType,
    period,
    value: validation.value,
    previousValue,
    delta: validation.delta ?? null,
  });
  await deps.residentsRepo.clearSession(userId);

  const deltaLabel = formatDelta(validation.delta ?? null, info.unit);
  await ctx.reply(
    [
      `✅ <b>Показники збережено!</b>`,
      `${info.icon} ${info.label}: <b>${validation.value} ${info.unit}</b>`,
      `📅 Період: <b>${escapeHtml(period)}</b>`,
      previousValue !== null ? `↩️ Попередній: ${previousValue} ${info.unit}` : '',
      `📈 Споживання: <b>${escapeHtml(deltaLabel)}</b>`,
    ]
      .filter(Boolean)
      .join('\n'),
    { parse_mode: 'HTML' },
  );
  return true;
}

export function registerMeterHandlers(
  bot: Bot,
  deps: { residentsRepo: ResidentsRepo; metersRepo: MetersRepo; config: AppConfig },
): void {
  bot.callbackQuery(/^meter:pick:(cold_water|hot_water|electricity|heating)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const userId = ctx.from?.id;
    if (!userId) return;
    const meterType = ctx.match[1] as MeterType;
    const info = METER_TYPES[meterType];
    const period = getCurrentPeriod(deps.config.timeZone);
    const prev = await deps.metersRepo.getPreviousReading(userId, meterType, period);

    await deps.residentsRepo.setSession(userId, 'meter', 'value', { meterType });
    const prevLine = prev
      ? `\nПопередній показник (${prev.period}): <b>${prev.reading_value} ${info.unit}</b>`
      : '\nПопередніх показників ще немає.';

    await ctx.reply(
      `${info.icon} <b>${info.label}</b> (${info.unit})${prevLine}\n\nВведіть поточний показник (число):`,
      { parse_mode: 'HTML' },
    );
  });

  bot.callbackQuery('meter:history', async (ctx) => {
    await safeAnswerCallback(ctx);
    const userId = ctx.from?.id;
    if (!userId) return;
    const rows = await deps.metersRepo.listResidentHistory(userId, 12);
    if (rows.length === 0) {
      await ctx.reply('Історія показників поки порожня.');
      return;
    }
    const lines = rows.map((row) => {
      const info = METER_TYPES[row.meter_type];
      return `• <b>${row.period}</b> | ${info.icon} ${info.label}: <b>${row.reading_value} ${info.unit}</b> (${escapeHtml(formatDelta(row.delta, info.unit))})`;
    });
    await ctx.reply(truncateTelegramHtml(`🕘 <b>Історія показників</b>\n\n${lines.join('\n')}`), {
      parse_mode: 'HTML',
    });
  });

  bot.callbackQuery('meter:export', async (ctx) => {
    if (!isAdmin(deps.config, ctx.from?.id)) {
      await safeAnswerCallback(ctx, { text: 'Доступно лише адміністраторам ОСББ.', show_alert: true });
      return;
    }
    await safeAnswerCallback(ctx, { text: 'Формую CSV…' });
    const period = getCurrentPeriod(deps.config.timeZone);
    const rows = await deps.metersRepo.listByPeriod(period, 1000);
    if (rows.length === 0) {
      await ctx.reply(`За період ${period} показників ще немає.`);
      return;
    }
    const csv = buildCsv(
      ['period', 'apartment', 'telegram_id', 'meter_type', 'value', 'previous_value', 'delta', 'updated_at'],
      rows.map((r) => [
        r.period,
        r.apartment ?? '',
        r.telegram_id,
        METER_TYPES[r.meter_type]?.label ?? r.meter_type,
        r.reading_value,
        r.previous_value ?? '',
        r.delta ?? '',
        r.updated_at,
      ]),
    );
    const file = new InputFile(new TextEncoder().encode(csv), `osbb-meters-${period}.csv`);
    await ctx.replyWithDocument(file, {
      caption: `📥 Експорт показників лічильників за ${period} (${rows.length} записів)`,
    });
  });
}
