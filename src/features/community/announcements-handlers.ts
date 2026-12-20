import type { Bot, Context } from 'grammy';
import { isAdmin } from '../../config/env.ts';
import type { AppConfig } from '../../config/env.ts';
import type { CommunityRepo } from './repository.ts';
import type { ResidentsRepo } from '../residents/repository.ts';
import { broadcastAnnouncement } from '../meters/reminders.ts';
import {
  escapeAndTruncate,
  escapeHtml,
  formatShortDate,
  truncateTelegramHtml,
} from '../../shared/utils.ts';

export async function showAnnouncements(ctx: Context, communityRepo: CommunityRepo): Promise<void> {
  const items = await communityRepo.listAnnouncements(5);
  if (items.length === 0) {
    await ctx.reply('📢 Наразі нових оголошень немає.');
    return;
  }
  const blocks = items.map((item) => {
    const badge = item.is_pinned ? '📌 ' : '📢 ';
    return [
      `${badge}<b>${escapeHtml(item.title)}</b>`,
      escapeAndTruncate(item.body, 700),
      `<i>${formatShortDate(item.created_at)}</i>`,
    ].join('\n');
  });
  await ctx.reply(truncateTelegramHtml(blocks.join('\n\n──────────\n\n')), { parse_mode: 'HTML' });
}

export async function handleAdminAnnouncementSessionText(
  ctx: Context,
  deps: { residentsRepo: ResidentsRepo; communityRepo: CommunityRepo },
  step: string,
  text: string,
): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || step !== 'payload') return false;

  const lines = text.split('\n');
  const title = (lines[0] ?? '').trim();
  const body = lines.slice(1).join('\n').trim();
  if (title.length < 3 || body.length < 5) {
    await ctx.reply('Надішліть заголовок у 1-му рядку та текст оголошення з 2-го рядка.');
    return true;
  }

  const created = await deps.communityRepo.createAnnouncement({
    title: title.slice(0, 120),
    body: body.slice(0, 2000),
    isPinned: false,
    createdBy: userId,
  });
  await deps.residentsRepo.clearSession(userId);

  const htmlMessage = [
    `📢 <b>${escapeHtml(created.title)}</b>`,
    '',
    escapeAndTruncate(created.body, 3000),
  ].join('\n');
  const summary = await broadcastAnnouncement({
    api: ctx.api,
    residentsRepo: deps.residentsRepo,
    htmlMessage,
  });

  await ctx.reply(
    [
      '✅ <b>Оголошення опубліковано та розіслано!</b>',
      `👥 Охоплено мешканців: ${summary.total}`,
      `📨 Доставлено: ${summary.sent}`,
      summary.failed > 0 ? `⚠️ Не доставлено: ${summary.failed}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    { parse_mode: 'HTML' },
  );
  return true;
}

export function registerAnnouncementHandlers(
  bot: Bot,
  deps: { residentsRepo: ResidentsRepo; config: AppConfig },
): void {
  bot.command('announce', async (ctx) => {
    if (!isAdmin(deps.config, ctx.from?.id)) {
      await ctx.reply('Команда доступна лише адміністраторам ОСББ.');
      return;
    }
    await deps.residentsRepo.setSession(ctx.from!.id, 'admin_announcement', 'payload', {});
    await ctx.reply(
      '📢 Надішліть нове оголошення:\n1-й рядок — заголовок\nЗ 2-го рядка — текст.\n\nДля скасування: /cancel',
    );
  });
}
