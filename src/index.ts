import { Bot, webhookCallback } from 'grammy';
import { loadConfig } from './config/env.ts';
import type { AppConfig, Env } from './config/env.ts';
import { createCommunityRepo } from './features/community/repository.ts';
import { createMetersRepo } from './features/meters/repository.ts';
import { createResidentsRepo } from './features/residents/repository.ts';
import { createTicketsRepo } from './features/tickets/repository.ts';
import { registerHandlers } from './app/register.ts';
import { runMonthlyMeterReminders } from './features/meters/reminders.ts';
import { constantTimeEqual, safeAnswerCallback } from './shared/utils.ts';

type BotInfo = Bot['botInfo'];

let cachedBotInfo: BotInfo | null = null;
let cachedBotToken: string | null = null;

function createBot(config: AppConfig, botInfo: BotInfo | null): Bot {
  const bot = new Bot(config.botToken, botInfo ? { botInfo } : undefined);
  const residentsRepo = createResidentsRepo(config.db);
  const ticketsRepo = createTicketsRepo(config.db);
  const metersRepo = createMetersRepo(config.db);
  const communityRepo = createCommunityRepo(config.db);

  registerHandlers(bot, { config, residentsRepo, ticketsRepo, metersRepo, communityRepo });

  bot.catch(async (error) => {
    console.error(JSON.stringify({ event: 'telegram_update_failed', error: String(error.error) }));
    if (error.ctx) {
      await safeAnswerCallback(error.ctx, { text: 'Сталася помилка. Спробуйте ще раз.' });
      await error.ctx.reply('Сталася тимчасова помилка. Спробуйте /start.').catch(() => {});
    }
  });

  return bot;
}

async function healthResponse(env: { DB?: D1Database; BOT_ID?: string }): Promise<Response> {
  let db: 'ok' | 'error' = 'ok';
  try {
    if (!env.DB) throw new Error('missing_db');
    await env.DB.prepare('SELECT 1').first();
  } catch {
    db = 'error';
  }
  return new Response(
    JSON.stringify({
      ok: db === 'ok',
      botId: env.BOT_ID ?? null,
      db,
      timestamp: new Date().toISOString(),
    }),
    {
      status: db === 'ok' ? 200 : 503,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    },
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' && pathname === '/health') return healthResponse(env);
    if (request.method === 'GET' && pathname === '/') {
      return new Response('SmartHouse OSBB bot is running');
    }
    if (request.method !== 'POST' || (pathname !== '/webhook' && pathname !== '/telegram')) {
      return new Response('Not found', { status: 404 });
    }

    let config: AppConfig;
    try {
      config = loadConfig(env);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ event: 'worker_configuration_error', error: message }));
      return new Response('Worker is not configured', { status: 503 });
    }

    const supplied = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
    if (!(await constantTimeEqual(config.webhookSecret, supplied))) {
      return new Response('Unauthorized', { status: 401 });
    }

    let rawBody: string;
    try {
      rawBody = await request.text();
    } catch {
      return new Response('Bad request', { status: 400 });
    }

    try {
      const parsed = JSON.parse(rawBody) as { update_id?: unknown };
      if (typeof parsed.update_id === 'number' && Number.isInteger(parsed.update_id)) {
        const residentsRepo = createResidentsRepo(config.db);
        const isNew = await residentsRepo.tryRecordUpdate(parsed.update_id);
        if (!isNew) return new Response('OK', { status: 200 });
      }
    } catch {
    }

    try {
      const botInfo = cachedBotToken === config.botToken ? cachedBotInfo : null;
      const bot = createBot(config, botInfo);
      if (!botInfo) {
        await bot.init();
        cachedBotInfo = bot.botInfo;
        cachedBotToken = config.botToken;
      }
      const forwardedRequest = new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body: rawBody,
      });
      return await webhookCallback(bot, 'cloudflare-mod')(forwardedRequest);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ event: 'webhook_processing_error', error: message }));
      return new Response('Temporary error', { status: 500 });
    }
  },

  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    let config: AppConfig;
    try {
      config = loadConfig(env);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ event: 'cron_configuration_error', error: message }));
      return;
    }

    const bot = new Bot(config.botToken);
    const residentsRepo = createResidentsRepo(config.db);
    const metersRepo = createMetersRepo(config.db);
    await runMonthlyMeterReminders({ api: bot.api, config, residentsRepo, metersRepo });
  },
};
