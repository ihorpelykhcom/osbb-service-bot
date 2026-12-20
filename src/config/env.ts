export interface Env {
  DB: D1Database;
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  COMPLEX_NAME?: string;
  ADMIN_IDS?: string;
  TIME_ZONE?: string;
}

export interface AppConfig {
  db: D1Database;
  botToken: string;
  webhookSecret: string;
  complexName: string;
  adminIds: ReadonlySet<number>;
  timeZone: string;
}

function parseAdminIds(raw: string | undefined): Set<number> {
  const result = new Set<number>();
  if (!raw) return result;
  for (const part of raw.split(',')) {
    const id = Number(part.trim());
    if (Number.isInteger(id) && id > 0) {
      result.add(id);
    }
  }
  return result;
}

export function loadConfig(env: Env): AppConfig {
  if (!env.DB) {
    throw new Error('Missing D1 binding: DB');
  }
  const botToken = env.BOT_TOKEN?.trim();
  if (!botToken) {
    throw new Error('Missing secret: BOT_TOKEN');
  }
  const webhookSecret = env.WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    throw new Error('Missing secret: WEBHOOK_SECRET');
  }
  return {
    db: env.DB,
    botToken,
    webhookSecret,
    complexName: env.COMPLEX_NAME?.trim() || 'ЖК Сонячний Квартал',
    adminIds: parseAdminIds(env.ADMIN_IDS),
    timeZone: env.TIME_ZONE?.trim() || 'Europe/Kyiv',
  };
}

export function isAdmin(config: AppConfig, telegramId: number | undefined): boolean {
  return typeof telegramId === 'number' && config.adminIds.has(telegramId);
}
