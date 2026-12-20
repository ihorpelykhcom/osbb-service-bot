import { bindings, defineConfig, triggers } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'osbb-service-bot',
    entrypoint: './src/index.ts',
    compatibilityDate: '2026-12-06',
    observability: {
      enabled: true,
      traces: { enabled: true, headSamplingRate: 0.1 },
      logs: { enabled: true, invocationLogs: true },
    },
    triggers: [triggers.scheduled({ schedule: '0 9 20-25 * *' })],
    env: {
      DB: bindings.d1({ name: 'salon-booking-db', id: 'YOUR_D1_DATABASE_ID' }),
      BOT_ID: bindings.text('your-bot-id'),
      PUBLIC_URL: bindings.text('https://bot.example.com'),
      BOT_TOKEN: bindings.secret(),
      WEBHOOK_SECRET: bindings.secret(),
      COMPLEX_NAME: bindings.text('ЖК Сонячний Квартал'),
      ADMIN_IDS: bindings.text('YOUR_TELEGRAM_USER_ID'),
      TIME_ZONE: bindings.text('Europe/Kyiv'),
    },
  },
});
