# Архитектура ЛР0 — «грязный» монолит

Этот документ описывает **baseline**-архитектуру проекта до каких-либо улучшений (ЛР1+).
Используется как точка сравнения в таблице компромиссов.

---

## 1. Component diagram (компоненты)

```mermaid
flowchart LR
    Client["Клиент<br/>(k6 / браузер / GraphQL Playground)"]
    Server["server.js<br/>(Express + Apollo)"]
    Schema["schema.graphql.js<br/>(typeDefs)"]
    ApiHandler["api_handler.js<br/>(резолверы)"]

    subgraph DBActions["db_actions/ — «грязный» монолит (2964 строки)"]
        direction TB
        DB["db.js<br/>Pool (max=20)"]
        User["user.js<br/>1185 строк<br/>↔ updateSubscriptions"]
        Products["products.js<br/>1024 строки"]
        ActionLogs["action-logs.js"]
        InjectLogs["inject-logs.js"]
        CrashLogs["crash-logs.js"]
        Profit["profit.js"]
        Purchases["purchases.js"]
        AnswersFAQ["answersFAQ.js"]
        LMI["lmi_no_payment.js"]
        UpdateSubs["updateSubscriptions.js"]
    end

    Helpers["createLog.js<br/>detectBrowser.js<br/>generateString.js<br/>getLocationByIP.js<br/>nodemailer.js<br/>update-date.js"]

    PG[("PostgreSQL 15-alpine<br/>zeer_db<br/>1 CPU / 512 MB")]

    Client -->|HTTP POST /graphql| Server
    Server --> Schema
    Server --> ApiHandler
    ApiHandler --> DBActions
    ApiHandler --> Helpers
    Helpers --> DBActions
    User -.->|цикл: buildFullUser| UpdateSubs
    UpdateSubs -.->|импорт buildFullUser| User
    DBActions --> DB
    DB -->|SQL| PG

    classDef cycle stroke:#f66,stroke-width:2px
    class User,UpdateSubs cycle
```

**Что здесь важно (больные места ЛР0):**
- **Циклическая зависимость** `user.js ↔ updateSubscriptions.js` (через `buildFullUser`). Это зафиксированная «грязная» особенность — не чинить в ЛР0.
- **SQL прямо в резолверах** — нет слоя репозиториев/сервисов.
- **N+1** в `getUser` (6 последовательных запросов).
- **Бизнес-логика в db_actions/** — например, детект браузера и ОС прямо в INSERT-функции `createLog`.

---

## 2. Deployment diagram (развёртывание)

```mermaid
flowchart TB
    subgraph Host["Windows 11 (хост)<br/>16 CPU лог., 16 GB RAM"]
        subgraph DockerNet["Docker Desktop network"]
            subgraph ApiC["zeer_api (Node 14)<br/>cpus: 1.0, memory: 512M<br/>ports: 3000→3000"]
                ApiProc["server.js + nodemon<br/>Pool max=20"]
            end
            subgraph PgC["zeer_postgres (PostgreSQL 15-alpine)<br/>cpus: 1.0, memory: 512M<br/>ports: 5432→5432"]
                PgProc["postgres<br/>shared_buffers (default)<br/>volume: postgres_data"]
            end
            ApiProc -->|DATABASE_URL<br/>postgresql://postgres:postgres@postgres:5432/zeer_db| PgProc
        end
        K6["k6 v2.3.0<br/>(запускается с хоста)"]
        K6 -->|http://localhost:3000/graphql| ApiC
    end

    classDef limit stroke:#fa0,stroke-width:2px
    class ApiC,PgC limit
```

**Лимиты фиксированы для всех ЛР (п.3.1):** 1 CPU и 512 MB на каждый контейнер. Изменять между ЛР нельзя — иначе сравнение потеряет смысл.

---

## 3. Sequence diagram: типичный запрос

```mermaid
sequenceDiagram
    participant C as k6
    participant E as Express/Apollo
    participant R as api_handler.js
    participant U as db_actions/user.js
    participant D as db_actions/db.js (Pool)
    participant P as PostgreSQL

    C->>E: POST /graphql { user(name:"admin") {...} }
    E->>R: resolve Query.user
    R->>U: getUser(_, {name})
    U->>D: getDb() → pool
    U->>P: SELECT * FROM users WHERE name=$1
    P-->>U: userRow
    U->>P: SELECT ... FROM subscription JOIN products ... WHERE user_id=$1
    P-->>U: subRows
    U->>P: SELECT ... FROM reset_binding_requests WHERE owner_id=$1
    P-->>U: resetRows
    U->>P: SELECT ... FROM users_used_promocodes ...
    P-->>U: promoRows
    U->>P: SELECT ... FROM users_used_keys ...
    P-->>U: keyRows
    U-->>R: fat User object
    R-->>E: JSON
    E-->>C: 200 OK

    Note over U,P: 5 последовательных запросов (N+1)<br/>вместо одного JOIN
```

---

## 4. Что меняется в следующих ЛР

| Диаграмма | Меняется от ЛР к ЛР? |
|---|---|
| Component | ✅ Да (ЛР1+ добавляет слои, разбивает `db_actions/`) |
| Deployment | ✅ Да (ЛР3+ добавляет Redis, очереди и пр.) |
| Sequence | ✅ Да (меняется число SQL-запросов, появляются кэши) |
| Entity/Use Case | ❌ Нет (предметная область одна) |
