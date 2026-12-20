# SmartHouse ОСББ (`osbb-service-bot`)

Telegram-бот для мешканців та правління ОСББ (демо-комплекс: **ЖК Сонячний Квартал**) на **Cloudflare Workers + D1 + grammY**.

- **Brand:** `SmartHouse ОСББ`
- **Bot username:** `@ihorp_osbb_bot`
- **Author:** `ihorpelykh`
- **Runtime:** Cloudflare Workers (`compatibilityDate: 2026-12-06`) + shared D1 (`salon-booking-db`, `YOUR_D1_DATABASE_ID`)

## Можливості

- **Профіль мешканця (`/start`, `⚙️ Моя квартира`)** — збереження номера квартири та телефону у `osbb_residents`.
- **Заявки на ремонт (`🛠 Заявка на ремонт`)** — покроковий майстер (1 год TTL + `/cancel`), вибір категорії, опис, опціональне фото (`file_id`), сповіщення адміністраторів з кнопками 1-клік зміни статусу (`В роботу`, `Виконано`, `Відхилити`) та історія статусів для мешканців.
- **Показники лічильників (`📊 Показники лічильників`)** — холодна/гаряча вода, електрика, опалення; перевірка невідʼємних чисел і попереднього значення, розрахунок споживання (дельта), історія та експорт за поточний місяць у formula-safe CSV для адміністраторів.
- **Голосування (`🗳 Голосування`)** — один голос на мешканця (`UNIQUE(poll_id, telegram_id)`), прогрес-бари з відсотками, створення (`/new_poll`) та закриття голосувань адміном.
- **Оголошення (`📢 Оголошення`)** — закріплені й останні оголошення, публікація та батч-розсилка зареєстрованим мешканцям (`/announce`).
- **Щомісячні нагадування (cron `0 9 20-25 * *`)** — атомарна дедуплікація через `osbb_reminder_logs`.

## Налаштування та команди

```bash
npm install --no-audit --no-fund
cp .dev.vars.example .dev.vars
# Заповніть BOT_TOKEN та WEBHOOK_SECRET у .dev.vars

npm run typecheck
npm test
npm run db:migrate:local
npm run dev
```

## Деплой (production)

```bash
npm run db:migrate:remote
cf secret put BOT_TOKEN
cf secret put WEBHOOK_SECRET
npm run deploy
```

Після деплою встановіть webhook на `https://<worker-url>/webhook` із заголовком `secret_token`, що дорівнює `WEBHOOK_SECRET`.

### BotFather команди
```
start - Запустити SmartHouse ОСББ
menu - Відкрити головне меню
cancel - Скасувати поточну дію
new_poll - Створити голосування (адмін)
announce - Опублікувати оголошення (адмін)
```
