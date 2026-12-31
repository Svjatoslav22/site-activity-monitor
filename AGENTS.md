# AGENTS.md — Site Activity Monitor

Інструкції для AI-агентів, які працюють із цим репозиторієм. Читай перед будь-якими змінами.

## 1. Що це

Сервіс моніторингу доступності сайтів: користувач додає URL, бекенд періодично його пінгує,
зберігає історію перевірок, рахує uptime і шле алерти в Telegram. Є AI-асистент (OpenRouter).

## 2. Стек

| Шар       | Технології                                                                 |
|-----------|----------------------------------------------------------------------------|
| Backend   | NestJS 11, TypeScript 5, Express, `@nestjs/config`, `@nestjs/schedule`     |
| БД        | MongoDB + Mongoose 9 (`@nestjs/mongoose`)                                  |
| Auth      | JWT (`@nestjs/jwt`, `passport-jwt`), паролі — `bcryptjs`                   |
| Інтеграції| `axios` (HTTP-перевірки), `node-telegram-bot-api`, OpenRouter (AI)         |
| Frontend  | `client/`: React 19, Vite 8, Tailwind CSS 4, `lucide-react`, TypeScript 6  |
| Тести     | Jest 30 + ts-jest (`*.spec.ts` у `src/`), e2e — `test/jest-e2e.json`       |
| Деплой    | Backend — Render (`site-activity-monitor.onrender.com`), Frontend — Vercel |

## 3. Структура

```
src/
  main.ts            # bootstrap: CORS, глобальний префікс /api, порт PORT ?? 4000
  app.module.ts      # підключення модулів, MongooseModule.forRoot(DB_URL)
  auth/              # register/login, JwtStrategy, JwtAuthGuard, @CurrentUser()
  users/             # профіль (/api/profile), схема User
  monitors/          # CRUD моніторів, history/stats/check/pause
  checks/            # виконання HTTP-перевірки, схема Check, статистика
  scheduler/         # setInterval на кожен активний монітор, алерти up/down
  telegram/          # бот, прив'язка чату, тестове повідомлення
  ai/                # POST /api/ai/generate → OpenRouter
client/src/          # SPA: App.tsx (основна логіка + apiFetch), components/*
```

## 4. Команди

```bash
# backend (корінь)
npm run start:dev      # dev із watch
npm run build          # nest build → dist/
npm run lint           # eslint --fix
npm test               # unit-тести
npm run test:e2e

# frontend
cd client && npm run dev     # Vite, проксі /api → http://localhost:4000
cd client && npm run build   # tsc -b && vite build
```

Перед завершенням задачі: `npm run lint`, `npm test`, `npm run build` (і `client` build, якщо змінювався фронт).

## 5. Патерни API

- **Префікс:** усі маршрути під `/api` (задано в `main.ts`). У контролерах префікс **не дублювати**:
  `@Controller('monitors')`, а не `@Controller('api/monitors')`.
- **Структура модуля:** `*.module.ts` + `*.controller.ts` (тонкий) + `*.service.ts` (логіка) +
  `dto/` + `schemas/`. Бізнес-логіку й запити до БД — тільки в сервісах.
- **Авторизація:** захищені контролери — `@UseGuards(JwtAuthGuard)` на рівні класу.
  Поточного користувача отримуй через `@CurrentUser() user: { userId: string }`.
  Токен — `Authorization: Bearer <token>`. Payload JWT: `{ sub, email }`.
- **Ізоляція даних:** будь-який доступ до монітора — з фільтром `{ _id: id, userId }`.
  Для вкладених ресурсів (`/:id/history`, `/:id/stats`, `/:id/check`) спочатку
  `monitorsService.findOne(id, userId)`, інакше `NotFoundException`.
- **Помилки:** використовуй вбудовані винятки Nest (`BadRequestException`,
  `UnauthorizedException`, `NotFoundException`). Повідомлення для користувача — українською.
- **Відповіді:** повертай документ/об'єкт напряму (без обгорток `{ data }`).
  Auth повертає `{ access_token, user: { id, email, name, ... } }`. Ніколи не повертай `password`.
- **Поточні ендпоінти:**
  - `POST /auth/register`, `POST /auth/login`
  - `GET|PATCH /profile`
  - `GET|POST /monitors`, `GET|PATCH|DELETE /monitors/:id`,
    `GET /monitors/:id/history`, `GET /monitors/:id/stats`,
    `POST /monitors/:id/check`, `PATCH /monitors/:id/pause`
  - `GET /telegram/status`, `POST /telegram/test|connect|disconnect`
  - `POST /ai/generate`
- **Зміна контракту:** якщо змінюєш шлях/форму відповіді — онови виклики в `client/src`
  (`App.tsx`, `components/*`) у тому ж PR. Поле `uptimePercent` у stats — аліас для сумісності, не видаляти.
- **Валідація:** глобального `ValidationPipe` немає, DTO частково порожні. Нову валідацію
  роби явно в сервісі або додай `class-validator` окремою, узгодженою зміною.

## 6. Патерни БД (Mongoose)

- Схеми — класи з `@Schema({ timestamps: true })` + `@Prop(...)`, експорт
  `XSchema = SchemaFactory.createForClass(X)` і `XDocument`.
- Реєстрація моделі — `MongooseModule.forFeature([{ name: X.name, schema: XSchema }])`
  у модулі; інжект — `@InjectModel(X.name) private xModel: Model<XDocument>`.
- Колекції:
  - `User` — `email` unique, `password` з `select: false` (для логіну явно `.select('+password')`).
  - `Monitor` — `userId` (index), `name`, `url`, `interval` (хв, default 5), `isActive`,
    `lastStatus` (`'up' | 'down' | 'unknown'`), `lastCheckedAt`.
  - `Check` — `monitorId` (ObjectId → Monitor), `status`, `responseTime`, `statusCode`, `error`;
    складений індекс `{ monitorId: 1, createdAt: -1 }`.
- **Канонічні схеми:** `src/monitors/schemas/monitor.schema.ts` і `src/checks/schemas/check.schema.ts`.
- Для агрегацій по `monitorId` приводь рядок до `Types.ObjectId` (див. `ChecksService.getStats`).
- Після змін монітора (create/update/pause/remove) синхронізуй `SchedulerService`
  (`startMonitor` / `stopMonitor`) — інакше таймери розійдуться з БД.
- Історія: `find().sort({ createdAt: -1 }).limit(50)`. Не тягни необмежені вибірки.
- Нові поля — з `default`, щоб не ламати існуючі документи. Міграційних інструментів немає:
  перейменування/видалення полів — тільки після погодження.

## 7. Frontend

- Запити — через `apiFetch` в `App.tsx` (додає Bearer-токен, на 401 чистить сесію).
- Токен у `localStorage` під ключем `site-monitor-auth`. Не плодити нові ключі.
- Відносні шляхи `/api/...`: локально — Vite proxy, на проді — rewrite у `client/vercel.json`.
- Стилі — Tailwind-класи; іконки — `lucide-react`. UI-тексти — українською.

## 8. 🚫 Заборони: чутливі файли

**Не читати, не виводити в чат/логи, не змінювати і не комітити без явного дозволу користувача:**

- `.env`, `client/.env`, будь-які `.env.*` (крім `.env.example`) — містять `DB_URL`,
  `DB_USERNAME/DB_PASSWORD`, `JWT_SECRET`, `TELEGRAM_TOKEN`, `OPENROUTER_API_KEY` тощо.
- `.gitignore` — не прибирати з нього `.env*`, `dist/`, `node_modules/`.
- `client/vercel.json` — production-rewrite на Render; зміна ламає прод.
- `package-lock.json`, `client/package-lock.json` — лише через `npm install`, не редагувати вручну.
- `src/auth/**` (JwtStrategy, guard, хешування) і `src/main.ts` (CORS, префікс) — тільки
  після погодження; зміни в безпеці описувати окремо.
- `dist/`, `client/dist/`, `node_modules/` — згенероване, не редагувати.

**Також заборонено:**

- Хардкодити секрети, токени, URL БД у коді, тестах, прикладах чи комітах. Тільки `ConfigService`/`process.env`.
- Додавати fallback-секрети (на кшталт `'changeme'`): `JWT_SECRET` обов'язковий при старті.
- Класти серверні ключі у змінні `VITE_*` — вони потрапляють у браузерний бандл.
- Послаблювати фільтр `userId` у запитах або знімати `JwtAuthGuard` з приватних маршрутів.
- Повертати `password` чи хеш у відповідях API.
- Виконувати деструктивні операції з БД (`dropDatabase`, `deleteMany({})`) або `git push --force`.

**Якщо потрібна нова змінна оточення:** додай її з порожнім/фейковим значенням у `.env.example`
і попроси користувача внести реальне значення в `.env` самостійно.

## 9. Стиль коду

- Prettier (`.prettierrc`) + ESLint; одинарні лапки, крапка з комою.
- Імена файлів: `kebab-case.type.ts` (`create-monitor.dto.ts`, `jwt-auth.guard.ts`).
- Мінімізуй `any`; для нових DTO/відповідей — явні типи.
- Коментарі й повідомлення користувачу — українською; ідентифікатори — англійською.
- Нова логіка в сервісі → unit-тест у сусідньому `*.spec.ts` (моки моделей через `getModelToken`).
- Зміни — маленькими кроками, без масового рефакторингу «заодно».
