# Гипотезы ЛР0 (Baseline) — до замеров

Дата фиксации: **2026-11-05** (до первого прогона k6).

Каждая гипотеза сформулирована от конкретного кода, а не «от интуиции». После замеров каждая будет помечена как ✅ «совпала» или ❌ «не совпала» в `baseline-results.md`.

---

## H1. `user(name)` медленнее `products` на S1

**Основание (код).** `getUser` в `db_actions/user.js:20-110` выполняет **6 последовательных SQL-запросов** в одном резолвере:
1. `SELECT * FROM users WHERE name = $1` — поиск пользователя;
2. `SELECT ... FROM subscription s JOIN products p ... WHERE s.user_id = $1` — подписки с JOIN'ами;
3. `SELECT ... FROM reset_binding_requests WHERE owner_id = $1` — заявки на сброс;
4. `SELECT ... FROM users_used_promocodes ... JOIN products_promocodes` — промокоды;
5. `SELECT ... FROM users_used_keys ... JOIN products_keys` — ключи;
6. (внутри `buildFullUser`, `user.js:1128`) — дополнительный запрос.

При этом `products` — это плоский `SELECT` по справочнику (3 строки), без джойнов уровня пользователя. Классический N+1.

**Прогноз.** p50 для `user` минимум в 3–5 раз выше, чем p50 для `products` при одинаковом числу VU.

---

## H2. S2 (запись) медленнее S1 (чтение)

**Основание (код).**
- Пул соединений PostgreSQL ограничен `max: 20` (`db_actions/db.js:11`). Запись — это INSERT/UPDATE, которые держат соединение и занимают слоты пула.
- Каждая из мутаций `createLog`/`makeResetRequest`/`logCrash` — это `INSERT` + (в `createLog` и `makeResetRequest`) **предварительная** запись в `action_logs` через `logAction()` (`db_actions/action-logs.js:27` — два INSERT'а на один вызов).
- В S1 — только `SELECT`, у которых PostgreSQL эффективно кеширует страницы (3 продукта — вообще в shared_buffers).

**Прогноз.** p95 S2 будет в 1.5–2 раза выше p95 S1 при сопоставимой доле насыщения.

---

## H3. На `high` уровне S2 первым упрётся PostgreSQL (CPU), а не Node.js

**Основание.**
- Оба контейнера ограничены `cpus: '1.0'` и `memory: 512M` (`docker-compose.yml:20-25, 47-52`).
- У S2 пул Node — 20 соединений → PostgreSQL держит до 20 backend-процессов, каждый из которых на INSERT делает WAL-write, fsync и обновление индексов. На 1 CPU это быстро упирается в scheduler.
- Node при 1 CPU и I/O-bound нагрузке чаще недогружен: event-loop ждёт ответа БД.

**Прогноз.** На `high` S2: `docker stats` покажет у `zeer_postgres` CPU ≈ 95–100%, у `zeer_api` — заметно ниже (50–80%).

---

## H4. p99 ≫ p95 у S1 из-за тяжёлого `user(name)`

**Основание.** В S1 треть запросов — `user(name)` со своими 5–6 последовательными SQL. Распределение латентности будет **бимодальным**: 2/3 запросов — «лёгкие» `products`/`popularProducts`, 1/3 — «тяжёлый» `user`. Хвост распределения будет расти от «тяжёлой» моды.

**Прогноз.** Отношение p99/p50 у S1 > 5, при этом у S2 (где все мутации примерно одинаковой тяжести) отношение будет меньше (≈2–3).

---

## H5. Error rate < 1% после исправления k6-запросов

**Основание.**
- До исправления k6 S1 слал несуществующее поле `getPopularProducts` — GraphQL валидация отклоняла запрос ещё до резолвера.
- S2/S3 слали `navigator` строкой вместо `NavigatorInput` и не заполняли обязательные `date`, `location`, `IP` в `ActionLogInput` (`schema.graphql.js:52-58`) — отсюда 37% ошибок в прошлых прогонах.
- После приведения запросов к схеме `NavigatorInput { userAgent, platform, appVersion, appName }` и полного `ActionLogInput` ошибок валидации быть не должно.

**Прогноз.** `http_req_failed` < 1% на всех уровнях и сценариях. Любые оставшиеся ошибки — уже настоящие (таймауты пула, OOM), а не проблемы валидации, и это будет отдельной находкой.

---

## Как будет проверяться

- **H1, H2, H4** — по p50/p95/p99 из JSON-выгрузок k6 (медиана по 3 прогонам).
- **H3** — по `docker stats` каждые 2 с в `results/monitoring.csv`.
- **H5** — по метрике `http_req_failed` в сводке k6.


