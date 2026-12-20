import { InlineKeyboard, Keyboard } from 'grammy';
import {
  CATEGORY_KEYS,
  MENU,
  METER_KEYS,
  METER_TYPES,
  TICKET_CATEGORIES,
} from '../shared/constants.ts';
import type { TicketStatus } from '../shared/constants.ts';

export function mainMenuKeyboard(): Keyboard {
  return new Keyboard()
    .text(MENU.REPAIR)
    .text(MENU.METERS)
    .row()
    .text(MENU.POLLS)
    .text(MENU.ANNOUNCEMENTS)
    .row()
    .text(MENU.MY_TICKETS)
    .text(MENU.MY_APARTMENT)
    .resized();
}

export function onboardingKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('🏠 Вказати квартиру та телефон', 'profile:start')
    .row()
    .text('➡️ Перейти до меню', 'menu:open');
}

export function ticketCategoriesKeyboard(): InlineKeyboard {
  const kb = new InlineKeyboard();
  CATEGORY_KEYS.forEach((key, index) => {
    kb.text(TICKET_CATEGORIES[key], `ticket:cat:${key}`);
    if (index % 2 === 1) kb.row();
  });
  return kb.row().text('✖️ Скасувати', 'wizard:cancel');
}

export function ticketPhotoKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('⏭ Пропустити фото', 'ticket:skip_photo')
    .row()
    .text('✖️ Скасувати', 'wizard:cancel');
}

export function adminTicketActionsKeyboard(ticketId: number, currentStatus: TicketStatus): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (currentStatus === 'new') {
    kb.text('🔧 В роботу', `tk:st:${ticketId}:in_progress`)
      .text('✅ Виконано', `tk:st:${ticketId}:done`)
      .row()
      .text('❌ Відхилити', `tk:st:${ticketId}:rejected`);
  } else if (currentStatus === 'in_progress') {
    kb.text('✅ Виконано', `tk:st:${ticketId}:done`)
      .text('❌ Відхилити', `tk:st:${ticketId}:rejected`);
  } else if (currentStatus === 'rejected') {
    kb.text('🔧 В роботу', `tk:st:${ticketId}:in_progress`);
  }
  return kb;
}

export function metersMenuKeyboard(isAdminUser: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  METER_KEYS.forEach((key, index) => {
    const info = METER_TYPES[key];
    kb.text(`${info.icon} ${info.label}`, `meter:pick:${key}`);
    if (index % 2 === 1) kb.row();
  });
  kb.row().text('🕘 Моя історія показників', 'meter:history');
  if (isAdminUser) {
    kb.row().text('📥 Експорт CSV (поточний місяць)', 'meter:export');
  }
  return kb;
}

export function pollVoteKeyboard(pollId: number, options: readonly string[], isAdminUser: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  options.forEach((option, index) => {
    const label = option.length > 48 ? `${option.slice(0, 47)}…` : option;
    kb.text(label, `poll:vote:${pollId}:${index}`).row();
  });
  kb.text('📊 Показати результати', `poll:results:${pollId}`);
  if (isAdminUser) {
    kb.row().text('🔒 Закрити голосування', `poll:close:${pollId}`);
  }
  return kb;
}

export function pollResultsKeyboard(pollId: number, isActive: boolean, isAdminUser: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  kb.text('🔄 Оновити результати', `poll:results:${pollId}`);
  if (isActive && isAdminUser) {
    kb.row().text('🔒 Закрити голосування', `poll:close:${pollId}`);
  }
  return kb;
}
