# OSBB Service Bot

Residential complex (HOA/OSBB) service Telegram bot for repair requests, utility meter readings, resident polls, and announcements on Cloudflare Workers + D1.

## Features

- Resident apartment profile onboarding and quick access menu
- Repair requests with category, description, optional photo, and 1-click admin status updates
- Utility meter readings with validation, consumption delta vs previous month, and CSV export
- Resident polls with live percentage bars and single-vote enforcement
- Pinned announcements and admin broadcast with delivery count summary
- Monthly cron meter reminders (20th–25th) with atomic deduplication

## Tech Stack

- **Runtime:** Cloudflare Workers (`compatibilityDate: 2026-12-06`)
- **Language:** Strict TypeScript (`<= 200` lines per source module)
- **Bot Framework:** [grammY](https://grammy.dev/)
- **Database:** Cloudflare D1 (parameterized SQL)
- **Tests:** Node.js native test runner (`node --test`)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`)
- **Scheduled Trigger:** `0 9 20-25 * *`

## Architecture

```text
src/
├── app
│   └── register.ts
├── config
│   └── env.ts
├── features
│   ├── community
│   │   ├── announcements-handlers.ts
│   │   ├── polls-handlers.ts
│   │   └── repository.ts
│   ├── meters
│   │   ├── handlers.ts
│   │   ├── reminders.ts
│   │   └── repository.ts
│   ├── residents
│   │   ├── handlers.ts
│   │   └── repository.ts
│   ├── tickets
│   │   ├── formatter.ts
│   │   ├── handlers.ts
│   │   └── repository.ts
│   └── keyboards.ts
├── shared
│   ├── constants.ts
│   ├── types.ts
│   ├── utils.ts
│   └── validation.ts
└── index.ts
```

## Environment Variables & Secrets

Copy `.dev.vars.example` to `.dev.vars` for local development. **Never commit `.dev.vars` or real tokens.**

| Name | Type | Description |
|---|---|---|
| `BOT_TOKEN` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `WEBHOOK_SECRET` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `BOT_ID` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `PUBLIC_URL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `COMPLEX_NAME` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `ADMIN_IDS` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `TIME_ZONE` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |

## Quick Start

**Prerequisites:** Node.js >= 22.18 and a Cloudflare account.

```bash
npm install
cp .dev.vars.example .dev.vars
# Fill in your secrets in .dev.vars
npm run typecheck
npm test
npm run dev
```

## Database Migrations

Migrations are stored in `migrations/`:

- `migrations/8000_osbb_service.sql`

Replace `YOUR_D1_DATABASE_ID` in `cloudflare.config.ts` and `package.json` (or configure the `DB` binding in the Cloudflare Dashboard), then run:

```bash
npm run db:migrate:local
npm run db:migrate:remote
```

## Deployment & Webhook

Deploy via Cloudflare Workers (Dashboard GitHub integration or CLI):

```bash
npx cf deploy --secrets-file .dev.vars
```

Register your Telegram webhook using **your own** deployed Worker URL:

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<YOUR_WORKER_DOMAIN>/webhook","secret_token":"<WEBHOOK_SECRET>"}'
```

Health check endpoint:

```text
GET https://<YOUR_WORKER_DOMAIN>/health
```

Returns `200 OK` with `{"ok": true, "botId": "...", "db": "ok", "timestamp": "..."}` (or `503` if D1 is unreachable).

## Testing

Unit tests (`tests/osbb.test.ts`):

```bash
npm test
```

## License

[MIT](./LICENSE)
