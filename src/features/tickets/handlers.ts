import type { Bot, Context } from 'grammy';
import { isAdmin } from '../../config/env.ts';
import type { AppConfig } from '../../config/env.ts';
import type { ResidentsRepo } from '../residents/repository.ts';
import type { TicketsRepo } from './repository.ts';
import { TICKET_CATEGORIES, TICKET_STATUS_LABELS } from '../../shared/constants.ts';
import type { TicketCategoryKey, TicketStatus } from '../../shared/constants.ts';
import {
  escapeHtml,
  safeAnswerCallback,
  truncateTelegramHtml,
} from '../../shared/utils.ts';
import { canTransitionTicket } from '../../shared/validation.ts';
import { adminTicketActionsKeyboard, ticketCategoriesKeyboard, ticketPhotoKeyboard } from '../keyboards.ts';
import { formatTicketCard } from './formatter.ts';

export async function startTicketWizard(ctx: Context, residentsRepo: ResidentsRepo): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  await residentsRepo.setSession(userId, 'ticket', 'category', {});
  await ctx.reply('🛠 <b>Нова заявка на ремонт</b>\n\nОберіть категорію проблеми:', {
    parse_mode: 'HTML',
    reply_markup: ticketCategoriesKeyboard(),
  });
}

export async function showMyTickets(ctx: Context, ticketsRepo: TicketsRepo): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  const tickets = await ticketsRepo.listByResident(userId, 8);
  if (tickets.length === 0) {
    await ctx.reply('📋 У вас ще немає заявок на ремонт. Створіть першу через «🛠 Заявка на ремонт».');
    return;
  }
  const text = truncateTelegramHtml(
    `📋 <b>Ваші останні заявки (${tickets.length})</b>\n\n${tickets.map((t) => formatTicketCard(t, true)).join('\n\n')}`,
  );
  await ctx.reply(text, { parse_mode: 'HTML' });
}

async function finalizeTicket(
  ctx: Context,
  deps: { residentsRepo: ResidentsRepo; ticketsRepo: TicketsRepo; config: AppConfig },
  data: Record<string, unknown>,
  photoFileId: string | null,
): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  const category = typeof data.category === 'string' ? data.category : TICKET_CATEGORIES.other;
  const description = typeof data.description === 'string' ? data.description : '';
  const resident = await deps.residentsRepo.getResident(userId);

  const ticket = await deps.ticketsRepo.createTicket({
    telegramId: userId,
    apartment: resident?.apartment ?? null,
    category,
    description,
    photoFileId,
  });
  await deps.residentsRepo.clearSession(userId);

  await ctx.reply(
    `✅ <b>Заявку #${ticket.id} прийнято!</b>\n\n${formatTicketCard(ticket)}\n\nВи отримаєте сповіщення, коли статус зміниться.`,
    { parse_mode: 'HTML' },
  );

  const adminText = truncateTelegramHtml(
    [
      `🚨 <b>Нова заявка на ремонт #${ticket.id}</b>`,
      `👤 Мешканець: <code>${userId}</code>${resident?.phone ? ` (${escapeHtml(resident.phone)})` : ''}`,
      formatTicketCard(ticket),
    ].join('\n'),
  );
  const markup = adminTicketActionsKeyboard(ticket.id, ticket.status);
  for (const adminId of deps.config.adminIds) {
    try {
      if (photoFileId) {
        await ctx.api.sendPhoto(adminId, photoFileId, {
          caption: truncateTelegramHtml(adminText, 1024),
          parse_mode: 'HTML',
          reply_markup: markup,
        });
      } else {
        await ctx.api.sendMessage(adminId, adminText, { parse_mode: 'HTML', reply_markup: markup });
      }
    } catch {
    }
  }
}

export async function handleTicketSessionText(
  ctx: Context,
  residentsRepo: ResidentsRepo,
  step: string,
  data: Record<string, unknown>,
  text: string,
): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || step !== 'description') return false;
  const cleaned = text.trim();
  if (cleaned.length < 5) {
    await ctx.reply('Опишіть проблему трохи детальніше (щонайменше 5 символів).');
    return true;
  }
  await residentsRepo.setSession(userId, 'ticket', 'photo', {
    ...data,
    description: cleaned.slice(0, 1500),
  });
  await ctx.reply('📸 Додайте фото проблеми (необовʼязково) або натисніть «Пропустити фото».', {
    reply_markup: ticketPhotoKeyboard(),
  });
  return true;
}

export function registerTicketHandlers(
  bot: Bot,
  deps: { residentsRepo: ResidentsRepo; ticketsRepo: TicketsRepo; config: AppConfig },
): void {
  bot.callbackQuery(/^ticket:cat:([a-z_]+)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const key = ctx.match[1] as TicketCategoryKey;
    const category = TICKET_CATEGORIES[key];
    if (!category || !ctx.from?.id) return;
    await deps.residentsRepo.setSession(ctx.from.id, 'ticket', 'description', { category });
    await ctx.reply(`Категорія: <b>${escapeHtml(category)}</b>.\n\nОпишіть, що трапилось (поверх, підʼїзд, деталі):`, {
      parse_mode: 'HTML',
    });
  });

  bot.callbackQuery('ticket:skip_photo', async (ctx) => {
    await safeAnswerCallback(ctx);
    if (!ctx.from?.id) return;
    const session = await deps.residentsRepo.getSession(ctx.from.id);
    if (!session || session.flow !== 'ticket' || session.step !== 'photo') return;
    await finalizeTicket(ctx, deps, JSON.parse(session.data_json) as Record<string, unknown>, null);
  });

  bot.on('message:photo', async (ctx) => {
    if (ctx.chat?.type !== 'private' || !ctx.from?.id) return;
    const session = await deps.residentsRepo.getSession(ctx.from.id);
    if (!session || session.flow !== 'ticket' || session.step !== 'photo') return;
    const photos = ctx.message.photo;
    const fileId = photos[photos.length - 1]?.file_id ?? null;
    await finalizeTicket(ctx, deps, JSON.parse(session.data_json) as Record<string, unknown>, fileId);
  });

  bot.callbackQuery(/^tk:st:(\d+):(in_progress|done|rejected)$/, async (ctx) => {
    if (!isAdmin(deps.config, ctx.from?.id)) {
      await safeAnswerCallback(ctx, { text: 'Доступно лише адміністраторам ОСББ.', show_alert: true });
      return;
    }
    const ticketId = Number(ctx.match[1]);
    const nextStatus = ctx.match[2] as TicketStatus;
    const existing = await deps.ticketsRepo.getTicket(ticketId);
    if (!existing) {
      await safeAnswerCallback(ctx, { text: 'Заявку не знайдено.' });
      return;
    }
    if (!canTransitionTicket(existing.status, nextStatus)) {
      await safeAnswerCallback(ctx, { text: 'Неможливо змінити статус з поточного стану.', show_alert: true });
      return;
    }
    const updated = await deps.ticketsRepo.updateStatus(ticketId, nextStatus, ctx.from.id);
    await safeAnswerCallback(ctx, { text: `Статус: ${TICKET_STATUS_LABELS[nextStatus]}` });
    if (!updated) return;

    const newMarkup = adminTicketActionsKeyboard(updated.id, updated.status);
    await ctx.editMessageReplyMarkup({ reply_markup: newMarkup }).catch(() => {});

    await ctx.api
      .sendMessage(
        updated.telegram_id,
        truncateTelegramHtml(
          `🔔 <b>Оновлення заявки #${updated.id}</b>\n\nНовий статус: <b>${TICKET_STATUS_LABELS[updated.status]}</b>\n📂 ${escapeHtml(updated.category)}`,
        ),
        { parse_mode: 'HTML' },
      )
      .catch(() => {});
  });
}
