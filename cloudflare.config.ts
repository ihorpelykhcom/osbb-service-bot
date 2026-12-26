import { bindings, defineConfig, triggers } from 'cf/config';

const botId = process.env.BOT_ID ?? 'osbb-service-bot';
const publicUrl = process.env.PUBLIC_URL ?? 'https://bot.example.com';
const botDomain = process.env.BOT_DOMAIN;
const adminIds = process.env.ADMIN_IDS ?? '8331424769';

export default defineConfig({
  worker: {
    name: 'osbb-service-bot',
    entrypoint: './src/worker-api.ts',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true,
    compatibilityDate: '2026-12-06',
    ...(botDomain ? { domains: [botDomain] } : {}),
    observability: {
      enabled: true,
      traces: { enabled: true, headSamplingRate: 0.1 },
      logs: { enabled: true, invocationLogs: true },
    },
    triggers: [triggers.scheduled({ schedule: '0 9 20-25 * *' })],
    env: {
      BACKEND_API_URL: bindings.text(process.env.BACKEND_API_URL ?? 'https://demo.api.ihorcore.com'),
      INTERNAL_API_SECRET: bindings.secret(),
      BOT_ID: bindings.text(botId),
      PUBLIC_URL: bindings.text(publicUrl),
      BOT_TOKEN: bindings.secret(),
      WEBHOOK_SECRET: bindings.secret(),
      COMPLEX_NAME: bindings.text('ЖК Сонячний Квартал'),
      ADMIN_IDS: bindings.text(adminIds),
      TIME_ZONE: bindings.text('Europe/Kyiv'),
    },
  },
});
