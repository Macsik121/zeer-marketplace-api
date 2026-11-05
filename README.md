# Baseline Testing Guide (ЛР0)

Этот документ описывает процесс подготовки и выполнения baseline-замеров для ЛР0.

## Предварительные требования

- Docker и Docker Compose
- k6 (инструмент нагрузочного тестирования)
- PowerShell (для автоматического сценария замеров)

### Установка k6

```bash
# Windows (через Chocolatey)
choco install k6

# Или скачайте с https://grafana.com/docs/k6/latest/set-up/install-k6/
```

## Быстрый старт (полный замер одной командой)

```powershell
# 1. Запуск PostgreSQL и API
docker compose up -d

# 2. Полный цикл: seed → warmup → 27 прогонов k6 → мониторинг ресурсов
powershell -ExecutionPolicy Bypass -File scripts/run-baseline.ps1

# 3. Агрегация результатов в таблицу
node scripts/aggregate.js
```

Результаты попадают в `results/`:
- `<scenario>-<level>-run<N>.json` — сырые данные k6
- `monitoring.csv` — `docker stats` каждые 2 с (CPU, память обоих контейнеров)
- `aggregated.json`, `table.md` — агрегированная таблица (медианы по 3 прогонам)

## Подробное описание шагов

### Шаг 1: Запуск окружения

```bash
docker compose up -d
docker compose ps
docker compose logs -f api
```

**Важно:** при первом запуске Docker создаёт volumes и инициализирует БД скриптом `db_design.sql`.

### Шаг 2: Генерация тестовых данных

```bash
# Внутри контейнера (идемпотентно: TRUNCATE + RESTART IDENTITY, можно запускать повторно)
docker exec zeer_api node /app/scripts/seed.js

# С параметром (например, 100000 пользователей):
docker exec zeer_api node /app/scripts/seed.js 100000
```

Ожидаемый результат после seed-скрипта (при дефолтном размере 50000):
- 50 001 пользователей (50 000 сгенерированных + 1 admin)
- ~16 667 подписок (каждый 3-й пользователь)
- 300 ключей (по 100 на продукт)
- 60 промокодов (по 20 на продукт)
- 5 000 записей логов
- 3 продукта, 1 admin, 3 FAQ

### Шаг 3: Прогрев (warmup)

Прогрев нужен, чтобы:
- Прогреть пул соединений PostgreSQL
- Наполнить кеши (shared_buffers, page cache)
- Компилировать JIT-пути в Node.js

```bash
k6 run scripts/k6/warmup.js
```

Параметры: 10 VU, 60 s, лёгкие read-запросы. **Результаты прогрева отбрасываются** — в таблицу baseline они не входят.

### Шаг 4: Нагрузочное тестирование (вручную, без run-baseline.ps1)

Каждый сценарий запускается с уровнем нагрузки `low|medium|high` (по умолчанию `medium`):

```bash
# S1: 100% чтение (low=10 VU, medium=50, high=100)
k6 run -e LEVEL=medium --out json=results/s1-read-medium-run1.json scripts/k6/s1-read.js

# S2: 100% запись (low=5 VU, medium=20, high=50)
k6 run -e LEVEL=medium --out json=results/s2-write-medium-run1.json scripts/k6/s2-write.js

# S3: смешанный 80/20 (low=20 VU, medium=80, high=150)
k6 run -e LEVEL=medium --out json=results/s3-mixed-medium-run1.json scripts/k6/s3-mixed.js
```

**Перед каждым (scenario, level):**
```bash
docker exec zeer_api node /app/scripts/seed.js   # ресид для одинаковых данных
```

**Интерпретация VU и RPS:** в каждом сценарии внутри итерации `sleep(1)` (или `sleep(2)` для S2). Это значит:
- 100 VU ≈ 100 RPS для S1/S3
- 50 VU ≈ 25 RPS для S2

### Шаг 5: Мониторинг ресурсов

В отдельном терминале во время замеров:

```bash
# Раз в 2 с в CSV
while ($true) {
    $ts = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    docker stats --no-stream --format "$ts,{{.Name}},{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}}" | Out-File -Append results/monitoring.csv
    Start-Sleep -Seconds 2
}
```

Или автоматически — уже встроено в `scripts/run-baseline.ps1`.

### Шаг 6: Агрегация результатов

```bash
node scripts/aggregate.js
```

Прочитает все `results/s*-run*.json`, посчитает медианы по 3 прогонам и сохранит:
- `results/aggregated.json` — полный JSON
- `results/table.md` — готовая markdown-таблица для `baseline-results.md`

## Управление окружением

### Остановка контейнеров

```bash
docker compose down          # данные сохраняются
docker compose down -v       # полный сброс с удалением volumes
docker compose restart
```

### Пересборка контейнеров

```bash
docker compose build api     # без --no-cache: переиспользует слои
docker compose up -d --build # пересобрать и сразу перезапустить
```

### Просмотр логов

```bash
docker compose logs -f           # все
docker compose logs -f api       # только API
docker compose logs -f postgres  # только PostgreSQL
```

## Troubleshooting

### Ошибка "Cannot find module 'util/types'"

**Причина:** `pg@8.23+` требует Node 15+, а образ на Node 14.

**Решение:** в `package.json` зафиксирован `pg@8.7.1`. Пересобери:
```bash
docker compose build api
docker compose up -d
```

### ECONNRESET до registry.npmjs.org при сборке

**Причина:** TLS handshake из Docker build-контейнера обрывается (особенность сети Windows Docker Desktop).

**Решение:** в `Dockerfile` уже добавлены `NPM_CONFIG_FETCH_*` ретраи и цикл `for i in 1..5`. Если не помогает — попробуй:
1. Перезапустить Docker Desktop
2. Запустить сборку позже (сетевой шум временный)
3. Использовать зеркало: `RUN npm config set registry https://registry.npmmirror.com` (раскомментировать в `Dockerfile`)

### Ошибка аутентификации PostgreSQL (scram-sha-256)

Используй `docker exec` внутри контейнера, а не локальный `node`:
```bash
docker exec zeer_api node /app/scripts/seed.js
```

### Ошибка подключения к БД

```bash
docker compose ps postgres
docker compose logs postgres

# Прямая проверка из контейнера API
docker exec zeer_api node -e "require('dotenv').config(); const {Pool}=require('pg'); new Pool({connectionString: process.env.DATABASE_URL}).query('SELECT 1').then(()=>console.log('OK')).catch(console.error)"
```

### Граф QL возвращает `errors` в ответе

Проверь, что запрос соответствует схеме (`schema.graphql.js`):
- `navigator` — **объект** `NavigatorInput { userAgent, platform, appVersion, appName }`, не строка
- `ActionLogInput` — требует `date, name, location, IP, action` (все `String!`/`Date!`)
- `popularProducts(amountToGet: Int)` — не `getPopularProducts`

### Полный сброс окружения

```bash
docker compose down -v
docker compose build --no-cache
docker compose up -d
docker exec zeer_api node /app/scripts/seed.js
```
