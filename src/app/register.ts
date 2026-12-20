import type { Bot } from 'grammy';
import { isAdmin } from '../config/env.ts';
import type { AppConfig } from '../config/env.ts';
import type { CommunityRepo } from '../features/community/repository.ts';
import type { MetersRepo } from '../features/meters/repository.ts';
import type { ResidentsRepo } from '../features/residents/repository.ts';
import type { TicketsRepo } from '../features/tickets/repository.ts';
import { BRAND_NAME, MENU } from '../shared/constants.ts';
import { escapeHtml, safeAnswerCallback } from '../shared/utils.ts';
import {
  handleAdminAnnouncementSessionText,
  registerAnnouncementHandlers,
  showAnnouncements,
} from '../features/community/announcements-handlers.ts';
import { mainMenuKeyboard, onboardingKeyboard } from '../features/keyboards.ts';
import { handleMeterSessionText, registerMeterHandlers, showMetersMenu } from '../features/meters/handlers.ts';
import { handleAdminPollSessionText, registerPollHandlers, showPolls } from '../features/community/polls-handlers.ts';
import { handleProfileSessionText, registerProfileHandlers, showProfile } from '../features/residents/handlers.ts';
import {
  handleTicketSessionText,
  registerTicketHandlers,
  showMyTickets,
  startTicketWizard,
} from '../features/tickets/handlers.ts';

export interface HandlerDeps {
  config: AppConfig;
  residentsRepo: ResidentsRepo;
  ticketsRepo: TicketsRepo;
  metersRepo: MetersRepo;
  communityRepo: CommunityRepo;
}

export function registerHandlers(bot: Bot, deps: HandlerDeps): void {
  bot.use(async (ctx, next) => {
    if (ctx.chat && ctx.chat.type !== 'private') return;
    await next();
  });

  bot.command('start', async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await deps.residentsRepo.upsertResident({
      telegramId: user.id,
      username: user.username,
      firstName: user.first_name,
    });
    await deps.residentsRepo.clearSession(user.id);
    const resident = await deps.residentsRepo.getResident(user.id);
    const adminHint = isAdmin(deps.config, user.id)
      ? '\n\n👑 <i>Команди адміна:</i> /new_poll, /announce'
      : '';

    const welcome = [
      `🏢 Вітаємо у <b>${BRAND_NAME}</b> — <b>${escapeHtml(deps.config.complexName)}</b>!`,
      '',
      'Тут ви можете:',
      '• швидко подати заявку на ремонт (з фото)',
      '• передавати показники лічильників та бачити споживання',
      '• голосувати в опитуваннях мешканців',
      '• читати важливі оголошення правління ОСББ',
      resident?.apartment
        ? `\n🏠 Ваша квартира: <b>${escapeHtml(resident.apartment)}</b>`
        : '\nВкажіть номер квартири та телефон для швидкої роботи сервісу:',
      adminHint,
    ].join('\n');

    await ctx.reply(welcome, {
      parse_mode: 'HTML',
      reply_markup: resident?.apartment ? mainMenuKeyboard() : onboardingKeyboard(),
    });
  });

  bot.command('menu', async (ctx) => {
    if (ctx.from?.id) await deps.residentsRepo.clearSession(ctx.from.id);
    await ctx.reply('Оберіть потрібний розділ у меню нижче:', { reply_markup: mainMenuKeyboard() });
  });

  bot.command('cancel', async (ctx) => {
    if (ctx.from?.id) await deps.residentsRepo.clearSession(ctx.from.id);
    await ctx.reply('Дію скасовано. Повертаємось до головного меню.', { reply_markup: mainMenuKeyboard() });
  });

  bot.callbackQuery('menu:open', async (ctx) => {
    await safeAnswerCallback(ctx);
    await ctx.reply('Оберіть потрібний розділ у меню нижче:', { reply_markup: mainMenuKeyboard() });
  });

  bot.callbackQuery('wizard:cancel', async (ctx) => {
    await safeAnswerCallback(ctx, { text: 'Скасовано' });
    if (ctx.from?.id) await deps.residentsRepo.clearSession(ctx.from.id);
    await ctx.reply('Дію скасовано.', { reply_markup: mainMenuKeyboard() });
  });

  bot.hears(MENU.REPAIR, (ctx) => startTicketWizard(ctx, deps.residentsRepo));
  bot.hears(MENU.METERS, (ctx) => showMetersMenu(ctx, deps.config));
  bot.hears(MENU.POLLS, (ctx) => showPolls(ctx, deps));
  bot.hears(MENU.ANNOUNCEMENTS, (ctx) => showAnnouncements(ctx, deps.communityRepo));
  bot.hears(MENU.MY_TICKETS, (ctx) => showMyTickets(ctx, deps.ticketsRepo));
  bot.hears(MENU.MY_APARTMENT, (ctx) => showProfile(ctx, deps.residentsRepo));

  registerProfileHandlers(bot, deps.residentsRepo);
  registerTicketHandlers(bot, deps);
  registerMeterHandlers(bot, deps);
  registerPollHandlers(bot, deps);
  registerAnnouncementHandlers(bot, deps);

  bot.on('message:text', async (ctx) => {
    const userId = ctx.from?.id;
    const text = ctx.message.text.trim();
    if (!userId || text.startsWith('/')) return;

    const session = await deps.residentsRepo.getSession(userId);
    if (!session) {
      await ctx.reply('Скористайтесь кнопками меню нижче або надішліть /menu.', {
        reply_markup: mainMenuKeyboard(),
      });
      return;
    }

    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(session.data_json) as Record<string, unknown>;
    } catch {
      data = {};
    }

    let handled = false;
    if (session.flow === 'profile') {
      handled = await handleProfileSessionText(ctx, deps.residentsRepo, session.step, data, text);
    } else if (session.flow === 'ticket') {
      handled = await handleTicketSessionText(ctx, deps.residentsRepo, session.step, data, text);
    } else if (session.flow === 'meter') {
      handled = await handleMeterSessionText(ctx, deps, session.step, data, text);
    } else if (session.flow === 'admin_poll') {
      handled = await handleAdminPollSessionText(ctx, deps, session.step, text);
    } else if (session.flow === 'admin_announcement') {
      handled = await handleAdminAnnouncementSessionText(ctx, deps, session.step, text);
    }

    if (!handled) {
      await deps.residentsRepo.clearSession(userId);
      await ctx.reply('Сесію скинуто. Оберіть дію в меню.', { reply_markup: mainMenuKeyboard() });
    }
  });
}
