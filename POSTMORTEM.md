# Postmortem: ЛР0 (Baseline) — что сделано и что осталось

**Дата:** 2026-11-05
**Статус:** инфраструктура готова, замеры сняты пользователем, ожидается агрегация и финализация.

## Коротко

ЛР0 доведена до состояния **«готов к замерам»**. Код, инфраструктура и документация зафиксированы в двух коммитах (`179aee7`, `3a1f96a`). Замеры сняты. Осталось: агрегировать, заполнить цифры в отчёты, проверить гипотезы, поставить тег.

---

## Что сделано

### 1. Код (зафиксирован в `179aee7`)

| Компонент | Что изменено | Зачем |
|---|---|---|
| `scripts/seed.js` | Идемпотентен (`TRUNCATE … RESTART IDENTITY CASCADE`), параметризуем (`process.argv[2]`, дефолт 50 000) | Одинаковые данные перед каждым прогоном (п.3.5.3) |
| `scripts/k6/s1-read.js` | Поле `getPopularProducts` → `popularProducts(amountToGet: …)`; `constant-vus` executor; `-e LEVEL=low/medium/high` | Убраны ошибки GraphQL-валидации (37% → 0%) |
| `scripts/k6/s2-write.js` | `navigator` как объект `NavigatorInput`, полный `ActionLogInput` (`date`, `location`, `IP`) | Соответствие `schema.graphql.js` |
| `scripts/k6/s3-mixed.js` | То же + 80/20 split | — |
| `scripts/k6/warmup.js` | Новый файл: 10 VU, 60 с, лёгкие запросы | Прогрев пула pg и JIT Node |
| `db_actions/action-logs.js` | Fix «Cannot convert object to primitive value» (строка 47): `navigator != ''` → `typeof navigator === 'object'` | Падение `createLog` при валидном запросе |
| `db_actions/inject-logs.js` | Убрана запись в несуществующую колонку `location` | Падение `logInject` |
| `Dockerfile` | ENV с `NPM_CONFIG_FETCH_*`, цикл retry `for i in 1..5` | Обход ECONNRESET до npm registry из build-контейнера |
| `package.json` | `pg` зафиксирован на **8.7.1** (последняя совместимая с Node 14) | `pg@8.23+` требует `util/types`, которого нет в Node 14 |
| `.npmrc` | `fetch-retries=5`, таймауты | То же |
| `.gitignore` | + `results/` | Не коммитить сырые JSON |

### 2. Документация (зафиксирована в `3a1f96a`)

| Файл | Назначение |
|---|---|
| `HYPOTHESES.md` | **5 гипотез H1–H5**, сформулированных **до** замеров (обязательное требование методички) |
| `docs/architecture.md` | UML в Mermaid: Component, Deployment, Sequence диаграммы; виден цикл `user.js ↔ updateSubscriptions.js` |
| `TRADEOFFS.md` | Каркас таблицы компромиссов для ЛР0–ЛР8 (6 столбцов по методичке) |
| `baseline-results.md` | Каркас отчёта со всеми таблицами (цифры — `TBD`) |
| `README.md` | Обновлён под новый workflow: одна команда замера |
| `SPECIFICATION.md` | Глава «высокая ошибка k6» помечена **РЕШЕНО** через исправление запросов, а не поднятие порога |

### 3. Инфраструктура замеров

| Файл | Назначение |
|---|---|
| `scripts/run-baseline.ps1` | Весь замер одной командой: seed → warmup → 27 прогонов (3 сценария × 3 уровня × 3 повтора) + фоновый `docker stats` каждые 2 с в `results/monitoring.csv` |
| `scripts/aggregate.js` | Читает все `results/*.json`, считает медианы по 3 прогонам, выдаёт `aggregated.json` + готовую `table.md` |

---

## Ключевые находки в процессе

1. **37% ошибок k6 — это не пороги, это валидация.** Старые скрипты слали несуществующее поле `getPopularProducts` и `navigator` строкой. После приведения к схеме все 6 мутаций вручную проходят без `body.errors`.

2. **ECONNRESET до npm registry из Docker build-контейнера.** TLS handshake обрывался на одном пакете `@apollo/protobufjs`. Решено ENV-ретраями + циклом в Dockerfile.

3. **`pg@8.23.1` несовместим с Node 14.** После первой успешной сборки API падал с `Cannot find module 'util/types'`. Откатились на `pg@8.7.1`.

4. **Nodemon в контейнере не видит изменений на хосте.** Для правок кода нужна пересборка, а не `docker compose restart`.

5. **Таблица `inject_logs` не имеет колонки `location`** — схема в `db_design.sql` расходилась с кодом. Код подправлен.

6. **Пул pg = 20 соединений** при лимите Postgres в 512 MB — потенциальное узкое место на S2 high. Это гипотеза H3, будет проверена цифрами.

---

## Что осталось доделать

### Шаг 1. Агрегировать замеры

```bash
node scripts/aggregate.js
```

Прочитает `results/s*-run*.json`, посчитает медианы и сохранит:
- `results/aggregated.json` — полные данные
- `results/table.md` — готовая markdown-таблица

### Шаг 2. Заполнить цифры в `baseline-results.md`

Источники:
- **Таблица 5.1 (латентность/RPS/ошибки)** — из `results/table.md`
- **Таблица 5.2 (ресурсы)** — посчитать медианы по `results/monitoring.csv` для каждого `(scenario, level)` по временным меткам
- **5.3 (время запуска)** — замерить вручную: `docker compose up -d` → первый `200 OK` от `/graphql`
- **Раздел 6 (проверка гипотез)** — для каждой H1–H5 пометить «совпала/нет» и сослаться на цифру

### Шаг 3. Заполнить находки в разделе 7 `baseline-results.md`

Например: «OOM на S2 high при пуле 20» — если случился. Любые отклонения от ожиданий фиксируем, лимиты не трогаем.

### Шаг 4. Обновить `TRADEOFFS.md`

Строку ЛР0 заполнить ссылками на цифры из `baseline-results.md`. Это эталон «×1» для ЛР1–ЛР8.

### Шаг 5. Финальный коммит и тег

```bash
git add -A
git commit -m "docs: baseline-results с цифрами замеров, проверка гипотез"
git tag -a lab0-baseline -m "ЛР0 Baseline - Dirty Monolith (Postgres), measured 2026-11"
```

### Шаг 6. Verification (из плана)

- `git status` чисто
- `git tag -n lab0-baseline` показывает аннотацию
- `docker compose up -d` + `seed.js` дважды — без ошибок, счётчики те же (идемпотентность)
- Все мутации S2/S3 проходят без `body.errors`
- 27 JSON + `monitoring.csv` в `results/`
- Отчёт отвечает на 6 полей шаблона

---

## Что было сделано сверх плана

- Зафиксированы находки про npm registry, Node 14/`pg`, `inject_logs.location`, поведение nodemon — в будущих ЛР сэкономит время.
- `HYPOTHESES.md` содержит ссылки на конкретные строки кода (`user.js:20-110`, `db.js:11`), а не «абстрактные предположения» — так проверка гипотез будет честной.

---

## Что могло бы пойти не так при замерах

- **OOM Postgres на S2 high** (пул 20 × 512 MB) — это находка, фиксируем в разделе 7.
- **k6 выдаёт `http_req_failed > 0`** — надо смотреть `body.errors`, это реальная ошибка API, а не подгонка порога.
- **Нестабильные медианы** между прогонами — возможен шум соседних процессов на хосте; методичка требует 3 прогона именно поэтому.
