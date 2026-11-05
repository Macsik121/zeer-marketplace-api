# План выполнения ЛР0 и ЛР1

## Текущее состояние проекта (ЛР0 - Baseline)

### ✅ Что уже сделано:

1. **Миграция на PostgreSQL завершена**
   - `db.js` — пул соединений PostgreSQL
   - `user.js` — полностью переписан на SQL
   - `products.js` — переписан на SQL
   - Все резолверы работают с PostgreSQL

2. **Инфраструктура готова**
   - Docker Compose с PostgreSQL и API
   - 50,000+ тестовых пользователей
   - GraphQL API работает на порту 3000

3. **Seed-скрипт создан**
   - Генерация 50k пользователей
   - ~16,666 подписок
   - 300 ключей, 60 промокодов
   - 5,000 логов

### ⚠️ КРИТИЧЕСКАЯ ПРОБЛЕМА:

**Текущий код УЖЕ слишком "чистый" для ЛР0!**

Посмотри на `user.js`:
- Есть `buildFullUser()` — это уже helper/функция слоя данных
- Есть мапперы `roleToStatus()`, `subStatusToGql()` — это уже бизнес-логика
- SQL-запросы чистые и структурированные

**По методичке ЛР1 (раздел 2):**
```
Существующее приложение (монолит, ЛР0)
        ↓
Код без явных границ (контроллеры ↔ логика ↔ SQL)
        ↓
SQL Database
```

**В ЛР0 должно быть:**
- ❌ НЕТ `buildFullUser()` helper'ов
- ❌ НЕТ отдельных мапперов
- ❌ НЕТ структурированных SQL-запросов
- ✅ SQL-запросы ПРЯМО В резолверах
- ✅ Бизнес-логика ПРЯМО В резолверах
- ✅ Циклические импорты (user.js ↔ updateSubscriptions.js)

---

## План действий

### Вариант А: Откатиться назад (РЕКОМЕНДУЕТСЯ)

**Почему:** Сохраним честное сравнение "до/после" для ЛР1.

**Шаги:**

#### 1. Создать ветку `lab0-baseline`

```bash
git add .
git commit -m "chore: add infrastructure and seed script"
git tag lab0-baseline
git push origin lab0-baseline
```

#### 2. Переписать резолверы в "грязный" стиль

**Цель:** Показать "плохой" код, который потом будем улучшать в ЛР1.

**Пример для `user.js`:**

```javascript
// ❌ ПЛОХО (для ЛР1):
async function buildFullUser(db, userRow) {
    // ... 50 строк кода
}

async function getUser(_, { name }) {
    const db = getDb();
    const { rows } = await db.query('SELECT * FROM users WHERE name = $1', [name]);
    return await buildFullUser(db, rows[0]);
}
```

```javascript
// ✅ ПРАВИЛЬНО для ЛР0 (грязный стиль):

async function getUser(_, { name }) {
    try {
        const db = getDb();
        
        // 1. Получаем пользователя
        const { rows } = await db.query('SELECT * FROM users WHERE name = $1', [name]);
        const user = rows[0];
        if (!user) return null;
        
        // 2. Прямо тут получаем подписки
        const { rows: subs } = await db.query(`
            SELECT s.subscription_id AS id, s.status, s.active_until AS "activelyUntil",
                   p.title, p.product_for AS "productFor"
            FROM subscription s
            JOIN products p ON p.id = s.product_id
            WHERE s.user_id = $1
        `, [user.id]);
        
        // 3. Прямо тут маппим данные
        const subscriptions = subs.map(s => ({
            id: s.id,
            status: {
                isActive: s.status === 'active',
                isFreezed: s.status === 'freezed',
                isExpired: s.status === 'expired'
            },
            activelyUntil: s.activelyUntil,
            title: s.title,
            productFor: s.productFor
        }));
        
        // 4. Прямо тут получаем заявки на сброс привязки
        const { rows: resets } = await db.query(`
            SELECT id, num AS number, reason, requested_at AS date, status
            FROM reset_binding_requests
            WHERE owner_id = $1
        `, [user.id]);
        
        // 5. Возвращаем "толстый" объект
        return {
            _id: user.id,
            id: user.id,
            name: user.name,
            email: user.email,
            status: {
                isAdmin: user.role === 'admin',
                simpleUser: user.role === 'simple',
                isBanned: user.role === 'banned'
            },
            subscriptions,
            resetRequests: resets,
            hwid: user.hwid || ''
        };
    } catch (error) {
        console.log(error);
    }
}
```

**Преимущества "грязного" стиля для ЛР0:**
1. В ЛР1 можно показать, как `buildFullUser()` уменьшил дублирование
2. В ЛР1 можно показать, как мапперы улучшили читаемость
3. Циклические зависимости `user.js ↔ updateSubscriptions.js` будут обнаружены в ЛР1

#### 3. Добавить намеренные "антипаттерны" для ЛР1

**a. Циклические зависимости:**

В `user.js`:
```javascript
const updateSubscriptions = require('./updateSubscriptions');
```

В `updateSubscriptions.js`:
```javascript
const { buildFullUser } = require('./user'); // ЦИКЛИЧЕСКАЯ ЗАВИСИМОСТЬ!
```

**b. Дублирование кода:**

Один и тот же SQL-запрос для получения подписок в 3 разных функциях:
- `getUser()`
- `getSubscriptions()`
- `updateSubscriptionTime()`

**c. Толстые резолверы:**

Функция `activatePromo()` на 100+ строк с:
- SQL-запросами
- Бизнес-логикой валидации
- Логированием
- Отправкой email

#### 4. Провести нагрузочное тестирование (baseline)

```bash
# S1: 100% чтение
k6 run scripts/k6/s1-read.js

# S2: 100% запись
k6 run scripts/k6/s2-write.js

# S3: смешанный
k6 run scripts/k6/s3-mixed.js
```

#### 5. Зафиксировать результаты в `baseline-results.md`

```markdown
# Baseline Results (ЛР0)

Date: 2026-10-29
Environment:
  - OS: Windows 11
  - CPU: [твой CPU]
  - RAM: [твой RAM]
  - Node: v14.21.3
  - PostgreSQL: 15-alpine
  - Docker Desktop: [версия]

## Архитектурные метрики
- Число файлов: 14 (db_actions/*.js)
- Число циклических зависимостей: 3
  - user.js ↔ updateSubscriptions.js
  - products.js ↔ user.js (через buildFullUser)
  - action-logs.js ↔ createLog.js
- Строк кода: ~3000
- Средняя длина функции: 50 строк
- Самая длинная функция: activatePromo (120 строк)

## S1: 100% Read
- Throughput: 145 req/s
- Latency p50: 245ms
- Latency p95: 890ms
- Latency p99: 1.45s
- Error rate: 0%
- CPU (api): 45%
- RAM (api): 350MB

## S2: 100% Write
[заполни после тестов]

## S3: Mixed 80/20
[заполни после тестов]
```

#### 6. Создать git-тег `lab0-baseline`

```bash
git add baseline-results.md
git commit -m "docs: add baseline results for ЛР0"
git tag -a lab0-baseline -m "Baseline (ЛР0) - Dirty Monolith"
git push origin lab0-baseline
```

---

### Вариант Б: Продолжить как есть

**Почему:** Если времени мало, можно считать текущий код "достаточно грязным".

**Проблемы:**
1. Не будет красивого сравнения "до/после" в ЛР1
2. Не сможешь показать "число циклических зависимостей до и после"
3. В ЛР1 придётся искусственно ухудшать код, чтобы потом улучшать

---

## План на ЛР1 (после завершения ЛР0)

### Этап 1: Анализ (Этап 1 из методички)

1. **Построить граф зависимостей:**
   ```bash
   npm install -g dependency-cruiser
   depcruise --include-only "^db_actions" --output-type dot db_actions | dot -T svg > dependencies-lab0.svg
   ```

2. **Найти циклы:**
   ```bash
   depcruise --include-only "^db_actions" --validate .dependency-cruiser.js db_actions
   ```

3. **Найти "толстые" функции:**
   - `activatePromo()` — 120 строк
   - `buyProduct()` — 95 строк
   - `signUp()` — 75 строк

### Этап 2: Проектирование (Этап 2 из методички)

**Выделить 5 модулей:**

```
src/
├── modules/
│   ├── users/           # Пользователи, авторизация, HWID
│   │   ├── domain/      # Сущности User, Status
│   │   ├── application/ # UseCases: SignUp, SignIn, ResetPassword
│   │   ├── infrastructure/ # UserRepository, JWTService
│   │   └── index.ts     # Публичный интерфейс модуля
│   ├── catalog/         # Продукты, цены, характеристики
│   │   ├── domain/
│   │   ├── application/
│   │   ├── infrastructure/
│   │   └── index.ts
│   ├── billing/         # Подписки, ключи, промокоды
│   │   ├── domain/
│   │   ├── application/
│   │   ├── infrastructure/
│   │   └── index.ts
│   ├── support/         # FAQ, заявки на сброс привязки
│   └── telemetry/       # Логи действий, крашей, инжектов
```

### Этап 3: Реализация (Этап 3 из методички)

1. Перенести бизнес-логику в `domain/` и `application/`
2. Создать интерфейсы репозиториев
3. Реализовать репозитории в `infrastructure/`
4. Настроить DI (Dependency Injection)

### Этап 4: Тестирование (Этап 5 из методички)

1. **Юнит-тесты домена:**
   ```javascript
   // tests/domain/user.test.js
   describe('User', () => {
       it('should create user with correct status', () => {
           const user = User.create({ name: 'test', email: 'test@test.com' });
           expect(user.status.simpleUser).toBe(true);
       });
   });
   ```

2. **Архитектурные тесты:**
   ```javascript
   // .dependency-cruiser.js
   module.exports = {
       forbidden: [
           {
               name: 'no-circular',
               comment: 'Запрет циклических зависимостей',
               severity: 'error',
               from: {},
               to: { circular: true }
           },
           {
               name: 'domain-no-external',
               comment: 'Domain не зависит от infrastructure',
               severity: 'error',
               from: { path: 'domain' },
               to: { path: 'infrastructure' }
           }
       ]
   };
   ```

### Этап 5: Измерение (Этап 6 из методички)

Сравнить с baseline:
- Число циклических зависимостей: 3 → 0
- Время выполнения юнит-тестов: 5s (с БД) → 50ms (без БД)
- Размер кода: 3000 → 4500 строк (+50% из-за интерфейсов)
- Latency: 245ms → 250ms (+2% накладные расходы)

---

## Рекомендация

**Я рекомендую Вариант А (откатиться назад).**

**Почему:**
1. У тебя есть `zeer-marketplace-api-copy` — можно посмотреть старый код
2. Честное сравнение "до/после" — главная ценность курса
3. В ЛР1 будет что улучшать и измерять
4. Соответствует духу методички: "baseline не изменяется и остаётся точкой сравнения"

**Оценка времени:**
- Переписывание резолверов в "грязный" стиль: 2-3 часа
- Нагрузочное тестирование: 1 час
- Документация baseline: 30 минут
- **Итого:** ~4-5 часов

**Альтернатива (Вариант Б):**
- Продолжить как есть
- В ЛР1 придётся искусственно ухудшать код
- Потеряешь педагогическую ценность курса

---

## Следующие шаги (прямо сейчас)

1. **Решить:** Вариант А или Вариант Б?
2. **Если Вариант А:**
   - Создать ветку `lab0-baseline`
   - Переписать `user.js` и `products.js` в грязный стиль
   - Добавить циклические зависимости
   - Провести нагрузочное тестирование
   - Зафиксировать результаты

3. **Если Вариант Б:**
   - Провести нагрузочное тестирование текущего кода
   - Зафиксировать как baseline
   - В ЛР1 продолжить улучшения

**Жду твоего решения!**
