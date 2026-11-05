# Baseline Testing Guide (ЛР0)

Этот документ описывает процесс подготовки и выполнения baseline-замеров для ЛР0.

## Предварительные требования

- Docker и Docker Compose
- k6 (инструмент нагрузочного тестирования)
- Node.js 14+ (для локальной разработки)

### Установка k6

```bash
# Windows (через Chocolatey)
choco install k6

# Или скачайте с https://grafana.com/docs/k6/latest/set-up/install-k6/
```

## Быстрый старт (полный запуск)

```bash
# 1. Запуск PostgreSQL и API
docker-compose up -d

# 2. Проверка статуса контейнеров
docker-compose ps

# 3. Генерация тестовых данных (внутри контейнера)
docker exec zeer_api node scripts/seed.js

# 4. Проверка работы GraphQL API
# Открой в браузере: http://localhost:3000/graphql
# Примеры запросов см. в файле graphql-queries.md
```

Ожидаемый результат после seed-скрипта:
- 50,000 пользователей
- ~16,666 подписок
- 300 ключей (по 100 на продукт)
- 60 промокодов (по 20 на продукт)
- 5,000 записей логов

## Подробное описание шагов

### Шаг 1: Запуск окружения

```bash
# Запуск PostgreSQL и API
docker-compose up -d

# Проверка статуса
docker-compose ps

# Просмотр логов
docker-compose logs -f api
```

**Важно:** При первом запуске Docker создаёт volumes и инициализирует БД скриптом `db_design.sql`.

### Шаг 2: Генерация тестовых данных

**Правильный способ (внутри контейнера):**
```bash
docker exec zeer_api node scripts/seed.js
```

**Почему так:**
- Seed-скрипт запускается внутри контейнера, где есть прямой доступ к PostgreSQL
- Избегаем проблем с аутентификацией PostgreSQL 15 (scram-sha-256)
- Не требует установки зависимостей локально

### Шаг 3: Проверка данных через GraphQL

```bash
# Открой GraphQL Playground в браузере
# http://localhost:3000/graphql
```

**Примеры запросов см. в файле `graphql-queries.md`**

### Шаг 4: Нагрузочное тестирование

**Важно:** k6 должен быть установлен на хост-машине (не в контейнере).

```bash
# Проверь, что API отвечает
curl http://localhost:3000/graphql -X POST -H "Content-Type: application/json" -d '{"query":"{ getProducts { id title }}"}'
```

#### Сценарий S1: 100% чтение

```bash
k6 run scripts/k6/s1-read.js
```

Ожидаемые метрики:
- p50 latency < 500ms
- p95 latency < 1000ms
- p99 latency < 2000ms
- Error rate < 5%

#### Сценарий S2: 100% запись

```bash
k6 run scripts/k6/s2-write.js
```

Ожидаемые метрики:
- p50 latency < 500ms
- p95 latency < 1500ms
- p99 latency < 3000ms
- Error rate < 10%

#### Сценарий S3: смешанный (80% чтение / 20% запись)

```bash
k6 run scripts/k6/s3-mixed.js
```

### Шаг 5: Сбор метрик

#### Docker Stats

Во время тестирования в отдельном терминале:

```bash
# Мониторинг контейнеров
docker stats zeer_api zeer_postgres

# Пример вывода:
CONTAINER ID   NAME            CPU %   MEM USAGE / LIMIT   NET I/O
abc123         zeer_api        45.2%   350MiB / 512MiB     1.2GB / 800MB
def456         zeer_postgres   30.1%   280MiB / 512MiB     800MB / 1.2GB
```

### k6 Results

k6 автоматически выводит:
- `http_req_duration`: latency (p50, p95, p99)
- `http_reqs`: общее количество запросов
- `http_req_failed`: процент ошибок
- `iteration_duration`: время полной итерации

### Шаг 6: Сохранение результатов

Создай файл `baseline-results.md` с результатами:

```markdown
# Baseline Results (ЛР0)

Date: [дата замера]
Environment:
  - OS: Windows 11
  - CPU: [ваш CPU]
  - RAM: [ваш RAM]
  - Node: v14.x
  - PostgreSQL: 15-alpine
  - Docker Desktop: [версия]

## S1: 100% Read
- Throughput: [запросов/сек]
- Latency p50: [ms]
- Latency p95: [ms]
- Latency p99: [ms]
- Error rate: [%]
- CPU (api): [%]
- RAM (api): [MB]

## S2: 100% Write
[аналогично]

## S3: Mixed 80/20
[аналогично]
```

## Управление окружением

### Остановка контейнеров

```bash
# Остановка (данные сохраняются)
docker-compose down

# Остановка с удалением данных (полный сброс)
docker-compose down -v

# Перезапуск
docker-compose restart
```

### Пересборка контейнеров

```bash
# После изменения Dockerfile или package.json
docker-compose build --no-cache api
docker-compose up -d
```

### Просмотр логов

```bash
# Все логи
docker-compose logs -f

# Только API
docker-compose logs -f api

# Только PostgreSQL
docker-compose logs -f postgres
```

## Troubleshooting

### Ошибка "Cannot find module 'util/types'"

**Причина:** Версия `pg` несовместима с Node 14.

**Решение:** В `package.json` указана фиксированная версия `pg@8.7.1`. Пересобери контейнер:
```bash
docker-compose build --no-cache api
docker-compose up -d
```

### Ошибка аутентификации PostgreSQL

**Причина:** PostgreSQL 15 использует scram-sha-256 по умолчанию.

**Решение:** Используй `docker exec` для запуска скриптов внутри контейнера:
```bash
docker exec zeer_api node scripts/seed.js
```

### Ошибка подключения к БД

```bash
# Проверь, что PostgreSQL запущен
docker-compose ps postgres

# Проверь логи
docker-compose logs postgres

# Проверь подключение из контейнера API
docker exec zeer_api node -e "require('dotenv').config(); const {Pool} = require('pg'); const p = new Pool({connectionString: process.env.DATABASE_URL}); p.query('SELECT 1').then(() => console.log('OK')).catch(console.error)"
```

### Медленные запросы

```bash
# Подключись к БД
docker exec zeer_postgres psql -U postgres -d zeer_db

-- Проверь индексы
\di

-- Проверь статистику запросов
SELECT * FROM pg_stat_statements ORDER BY total_time DESC LIMIT 10;
```

### Высокое потребление памяти

```bash
# Проверь лимиты в docker-compose.yml
# При необходимости увеличь memory limits
```

### Полный сброс окружения

Если что-то сломалось, всегда можно начать с чистого листа:

```bash
# Остановить и удалить всё
docker-compose down -v

# Пересобрать с нуля
docker-compose build --no-cache

# Запустить
docker-compose up -d

# Генерация данных
docker exec zeer_api node scripts/seed.js
```
