import type { Bot, Context } from 'grammy';
import type { ResidentsRepo } from './repository.ts';
import { escapeHtml, safeAnswerCallback } from '../../shared/utils.ts';
import { normalizeApartment, normalizePhone } from '../../shared/validation.ts';
import { mainMenuKeyboard } from '../keyboards.ts';

export async function showProfile(ctx: Context, residentsRepo: ResidentsRepo): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  const resident = await residentsRepo.getResident(userId);
  const apt = resident?.apartment ? escapeHtml(resident.apartment) : 'не вказано';
  const phone = resident?.phone ? escapeHtml(resident.phone) : 'не вказано';

  await ctx.reply(
    [
      '⚙️ <b>Моя квартира</b>',
      '',
      `🏠 Квартира: <b>${apt}</b>`,
      `📞 Телефон: <b>${phone}</b>`,
      '',
      'Щоб оновити дані, натисніть кнопку нижче.',
    ].join('\n'),
    {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [[{ text: '✏️ Змінити квартиру та телефон', callback_data: 'profile:start' }]],
      },
    },
  );
}

export async function startProfileWizard(ctx: Context, residentsRepo: ResidentsRepo): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  await residentsRepo.setSession(userId, 'profile', 'apartment', {});
  await ctx.reply(
    '🏠 Введіть номер вашої квартири (наприклад: <code>42</code> або <code>12А</code>).\nДля скасування: /cancel',
    { parse_mode: 'HTML' },
  );
}

export async function handleProfileSessionText(
  ctx: Context,
  residentsRepo: ResidentsRepo,
  step: string,
  data: Record<string, unknown>,
  text: string,
): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  if (step === 'apartment') {
    const apartment = normalizeApartment(text);
    if (!apartment) {
      await ctx.reply('Некоректний номер квартири. Введіть, наприклад: 42 або 12А.');
      return true;
    }
    await residentsRepo.setSession(userId, 'profile', 'phone', { apartment });
    await ctx.reply(
      `Квартира <b>${escapeHtml(apartment)}</b> збережена.\n\nТепер введіть ваш номер телефону (наприклад: <code>+380501234567</code> або <code>0501234567</code>):`,
      { parse_mode: 'HTML' },
    );
    return true;
  }

  if (step === 'phone') {
    const phone = normalizePhone(text);
    if (!phone) {
      await ctx.reply('Некоректний номер телефону. Приклад: +380501234567 або 0501234567.');
      return true;
    }
    const apartment = typeof data.apartment === 'string' ? data.apartment : '';
    await residentsRepo.updateProfile(userId, apartment, phone);
    await residentsRepo.clearSession(userId);
    await ctx.reply(
      [
        '✅ <b>Профіль оновлено!</b>',
        `🏠 Квартира: <b>${escapeHtml(apartment)}</b>`,
        `📞 Телефон: <b>${escapeHtml(phone)}</b>`,
      ].join('\n'),
      { parse_mode: 'HTML', reply_markup: mainMenuKeyboard() },
    );
    return true;
  }

  return false;
}

export function registerProfileHandlers(bot: Bot, residentsRepo: ResidentsRepo): void {
  bot.callbackQuery('profile:start', async (ctx) => {
    await safeAnswerCallback(ctx);
    await startProfileWizard(ctx, residentsRepo);
  });
}
