export const BRAND_NAME = 'SmartHouse ОСББ';
export const SESSION_TTL_MS = 60 * 60 * 1000;
export const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
export const BROADCAST_BATCH_LIMIT = 50;

export const MENU = {
  REPAIR: '🛠 Заявка на ремонт',
  METERS: '📊 Показники лічильників',
  POLLS: '🗳 Голосування',
  ANNOUNCEMENTS: '📢 Оголошення',
  MY_TICKETS: '📋 Мої заявки',
  MY_APARTMENT: '⚙️ Моя квартира',
} as const;

export const TICKET_CATEGORIES = {
  plumbing: 'Сантехніка',
  electricity: 'Електрика',
  elevator: 'Ліфт',
  cleaning: 'Прибирання',
  territory: 'Територія',
  other: 'Інше',
} as const;

export type TicketCategoryKey = keyof typeof TICKET_CATEGORIES;

export const TICKET_STATUS_LABELS = {
  new: '🆕 Нова',
  in_progress: '🔧 В роботу',
  done: '✅ Виконано',
  rejected: '❌ Відхилено',
} as const;

export type TicketStatus = keyof typeof TICKET_STATUS_LABELS;

export const TICKET_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  new: ['in_progress', 'done', 'rejected'],
  in_progress: ['done', 'rejected'],
  done: [],
  rejected: ['in_progress'],
};

export const METER_TYPES = {
  cold_water: { label: 'Холодна вода', unit: 'м³', icon: '💧' },
  hot_water: { label: 'Гаряча вода', unit: 'м³', icon: '🔥' },
  electricity: { label: 'Електрика', unit: 'кВт·год', icon: '⚡' },
  heating: { label: 'Опалення', unit: 'Гкал', icon: '🌡' },
} as const;

export type MeterType = keyof typeof METER_TYPES;

export const METER_KEYS = Object.keys(METER_TYPES) as MeterType[];
export const CATEGORY_KEYS = Object.keys(TICKET_CATEGORIES) as TicketCategoryKey[];
