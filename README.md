# ⚡ SiteMonitor

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)

**SiteMonitor** — це зручний веб-додаток для моніторингу доступності сайтів (uptime) у реальному часі. Створений для відстеження статусу серверів та веб-ресурсів із функцією сповіщення.

![Інтерфейс SiteMonitor](./client/public/image.png)

## ✨ Основні можливості

* **Реал-тайм моніторинг:** Регулярна перевірка доступності (ping) заданих URL.
* **Зручний дашборд:** Відображення статусу, аптайму (%) та історії перевірок у вигляді інтерактивного графіка.
* **Управління:** Додавання, редагування та видалення сайтів для моніторингу (CRUD).
* **Сповіщення:** Інтеграція з Telegram-ботом для миттєвих повідомлень про падіння та відновлення ресурсів.
* **Сучасний UI:** Чуйний дизайн (Responsive Web Design), побудований на React та Tailwind CSS з іконками Phosphor Icons.

## 🛠 Технологічний стек

* **Frontend:** React, TypeScript, Vite, Tailwind CSS
* **Backend:** NestJS, TypeScript, Mongoose
* **Database:** MongoDB Atlas
* **Deployment:** Vercel (Client), Render (API)

## 🚀 Встановлення та запуск (Локально)

**1. Клонування репозиторію**

```bash
git clone https://github.com/ТВІЙ-ЮЗЕРНЕЙМ/site-activity-monitor.git
cd site-activity-monitor
```

**2. Запуск MongoDB (локально через Docker)**

```bash
docker compose up -d
```

**3. Запуск Backend (NestJS)**

```bash
npm install
# Скопіюйте .env.example у .env та задайте DB_URL=mongodb://localhost:27017/site-monitor (або рядок підключення MongoDB Atlas)
npm run start:dev
```

Бекенд запуститься на порту `4000`.

**4. Запуск Frontend (React/Vite)**

```bash
cd client
npm install
npm run dev
```

Фронтенд запуститься на локальному порту (зазвичай `5173`). Усі запити `/api` проксіюватимуться на бекенд.

## 🌍 Деплоймент

Проєкт налаштований для деплою:

* **Клієнтська частина:** на Vercel (використовує `vercel.json` для правильної маршрутизації API-запитів).
* **Серверна частина:** на Render.com (з використанням змінних оточення для порту та підключення до бази).

## ⏱ Як працює моніторинг і сповіщення

* **Планування:** для кожного активного сайту `SchedulerService` створює власний таймер (`setInterval`) з інтервалом, який задав користувач. Статичні `@Cron`/`@Interval` з `@nestjs/schedule` не підходять, бо інтервал динамічний. Таймери зберігаються в `Map` і перезапускаються при зміні/видаленні монітора; при старті сервера активні монітори підтягуються з MongoDB.
* **Перевірка:** HTTP GET через `axios` з тайм-аутом 10 с; код `< 400` = `up`, інакше `down`. Якщо попередня перевірка ще не завершилась, нова для цього сайту пропускається.
* **Без спаму в Telegram:** сповіщення надсилаються лише при **зміні** статусу (`up → down` і `down → up`), а не при кожній перевірці. Довга аварія = одне повідомлення про падіння і одне про відновлення.
* **Telegram:** задайте `TELEGRAM_TOKEN` у `.env` (див. `.env.example`). Без токена бот вимкнений.
* **Обмеження:** таймери живуть у пам'яті одного процесу. Для кількох реплік потрібна черга (наприклад, BullMQ + Redis), щоб перевірки не дублювались.
