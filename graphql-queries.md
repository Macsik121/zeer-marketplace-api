# GraphQL Query Examples for Testing

Открой http://localhost:3000/graphql и выполняй эти запросы.

## 1. Получить все продукты

```graphql
query {
  products {
    id
    title
    productFor
    cost {
      perDay
      perMonth
      perYear
    }
    imageURL
    logo
    characteristics {
      version
      osSupport
      cpuSupport
      gameMode
      developer
      supportedAntiCheats
    }
    keys {
      all {
        name
        activationsAmount
        usedAmount
        isUsed
      }
    }
    promocodes {
      all {
        name
        discountPercent
        activationsAmount
        isUsed
      }
    }
    timeBought
  }
}
```

## 2. Получить конкретный продукт по названию

```graphql
query {
  getProduct(title: "Aim Assist Pro") {
    id
    title
    productFor
    cost {
      perDay
      perMonth
      perYear
    }
    imageURL
    logo
    characteristics {
      version
      osSupport
      cpuSupport
      gameMode
      developer
      supportedAntiCheats
    }
    keys {
      all {
        name
        activationsAmount
        usedAmount
        isUsed
      }
    }
    promocodes {
      active {
        name
        discountPercent
        activationsAmount
        isUsed
      }
    }
    timeBought
  }
}
```

## 3. Получить популярных продуктов

```graphql
query {
  popularProducts(amountToGet: 3) {
    id
    title
    productFor
    cost {
      perDay
      perMonth
    }
    timeBought
  }
}
```

## 4. Получить конкретного пользователя по имени

```graphql
query {
  user(name: "admin") {
    id
    name
    email
    status {
      isAdmin
      simpleUser
      isBanned
    }
    subscriptions {
      id
      title
      productFor
      status {
        isActive
        isFreezed
        isExpired
      }
      activelyUntil
    }
    registeredDate
    hwid
    usedPromocodes
  }
}
```

## 5. Получить всех пользователей

```graphql
query {
  getUsers {
    id
    name
    email
    status {
      isAdmin
      simpleUser
      isBanned
    }
    subscriptions {
      id
      title
      productFor
      status {
        isActive
        isFreezed
        isExpired
      }
      activelyUntil
    }
    registeredDate
  }
}
```

## 6. Получить подписки пользователя

```graphql
query {
  getSubscriptions(name: "admin") {
    all {
      id
      title
      productFor
      status {
        isActive
        isFreezed
        isExpired
      }
      activelyUntil
    }
    active {
      id
      title
      activelyUntil
    }
    overdue {
      id
      title
    }
  }
}
```

## 7. Получить все заявки на сброс привязки

```graphql
query {
  getAllBindings {
    id
    number
    reason
    date
    status
    owner
    ip
    location
  }
}
```

## 8. Получить заявки на сброс привязки конкретного пользователя

```graphql
query {
  getResetRequests(name: "admin") {
    id
    number
    reason
    date
    status
    owner
    ip
    location
  }
}
```

## 9. Получить все логи действий

```graphql
query {
  getActionLogs {
    id
    date
    name
    action
    IP
    location
  }
}
```

## 10. Получить логи инжектов

```graphql
query {
  injectLogs {
    id
    name
    date
    idSteam
    ip
    location
  }
}
```

## 11. Получить логи крашей

```graphql
query {
  crashLogs {
    id
    name
    date
    codeError
    errorDesc
    playingTime
    full_log_excetion
  }
}
```

## 12. Получить FAQ

```graphql
query {
  getAnswers {
    sort
    answers {
      title
      answer
      usefulRate
      rateCount
      dateOfCreation
    }
  }
}
```

## 13. Получить конкретный раздел FAQ

```graphql
query {
  getSort(sort: "How to use the loader?") {
    sort
    answers {
      title
      answer
      usefulRate
      rateCount
      dateOfCreation
    }
  }
}
```

## 14. Получить ключи

```graphql
query {
  getKeys {
    name
    expiredInDays
    activationsAmount
    usedAmount
    isUsed
  }
}
```

## 15. Получить промокоды

```graphql
query {
  getPromocodes {
    id
    title
    promocodes {
      all {
        name
        discountPercent
        activationsAmount
        isUsed
      }
    }
  }
}
```

## 16. Получить номер платежа

```graphql
query {
  paymentNumber
}
```

## 17. Получить покупки за неделю

```graphql
query {
  purchases(week: { from: "2026-10-20", to: "2026-10-27" }) {
    date
    boughtTime
  }
}
```

## 18. Получить прибыль за неделю

```graphql
query {
  profit(week: { from: "2026-10-20", to: "2026-10-27" }) {
    date
    cost
  }
}
```

## 19. Мутация: Создать нового пользователя

```graphql
mutation {
  signUp(
    email: "test@example.com"
    name: "testuser"
    password: "password123"
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    user {
      id
      name
      email
      status {
        simpleUser
      }
    }
    token
    message
  }
}
```

## 20. Мутация: Вход в систему

```graphql
mutation {
  signIn(
    email: "testuser"
    password: "password123"
    rememberMe: true
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    user {
      id
      name
      email
    }
    token
    message
  }
}
```

## 21. Мутация: Купить продукт

```graphql
mutation {
  buyProduct(
    title: "Aim Assist Pro"
    name: "testuser"
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    productCost: 500
    days: 30
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    id
    title
    productFor
    timeBought
  }
}
```

## 22. Мутация: Активировать ключ

```graphql
mutation {
  activateKey(
    keyName: "KEY-1-0-abc123"
    username: "testuser"
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    success
    message
  }
}
```

## 23. Мутация: Активировать промокод

```graphql
mutation {
  activatePromo(
    name: "PROMO-1-0"
    title: "Aim Assist Pro"
    username: "testuser"
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    response {
      success
      message
    }
    discountPercent
  }
}
```

## 24. Мутация: Создать заявку на сброс привязки

```graphql
mutation {
  makeResetRequest(
    name: "testuser"
    reason: "Новый компьютер"
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    id
    number
    reason
    date
    status
  }
}
```

## 25. Мутация: Создать лог действия

```graphql
mutation {
  createLog(
    log: {
      name: "testuser"
      action: "Тестовое действие"
      date: "2026-10-29T20:00:00.000Z"
      location: "Moscow"
      IP: "127.0.0.1"
    }
    navigator: { userAgent: "Chrome/Windows", platform: "Windows 10" }
    locationData: { ip: "127.0.0.1", location: "Local" }
  ) {
    id
    name
    action
    date
  }
}
```

## 26. Мутация: Логировать краш

```graphql
mutation {
  logCrash(
    login: "testuser"
    exception_code: "500"
    log_exection: "Test exception"
    time_game: "3600"
    full_log_excetion: "Full crash log"
  ) {
    success
    message
  }
}
```

## 27. Мутация: Логировать инжект

```graphql
mutation {
  logInject(
    name: "testuser"
    ip: "127.0.0.1"
    id_steam: "STEAM_12345"
    platform: "Windows"
    action: "Test inject"
    location: "Moscow"
  ) {
    success
    message
  }
}
```

## 28. Мутация: Заморозить подписку

```graphql
mutation {
  freezeSubscription(name: "testuser", title: "Aim Assist Pro") {
    success
    message
  }
}
```

## 29. Мутация: Разморозить подписку

```graphql
mutation {
  unfreezeSubscription(name: "testuser", title: "Aim Assist Pro") {
    success
    message
  }
}
```

## 30. Проверить валидность токена

```graphql
query {
  verifyToken(token: "YOUR_TOKEN_HERE")
}
```

## Проверка данных после seed-скрипта

После выполнения `node scripts/seed.js` должно быть:
- 50,000+ пользователей (user_0, user_1, ..., user_49999)
- ~16,666 подписок
- 3 продукта (Aim Assist Pro, Radar Hack, Skin Changer)
- 300 ключей (по 100 на каждый продукт)
- 60 промокодов (по 20 на каждый продукт)
- 5,000 записей логов

## Быстрые тестовые запросы

### Проверить, что seed сработал:
```graphql
query {
  getUsers {
    id
    name
    email
  }
}
```
Должно вернуть массив из 50,000+ пользователей (первые 100 в ответе).

### Проверить ключи продукта:
```graphql
query {
  products {
    title
    keys {
      all {
        name
        activationsAmount
        isUsed
      }
    }
  }
}
```

### Проверить промокоды:
```graphql
query {
  products {
    title
    promocodes {
      active {
        name
        discountPercent
      }
    }
  }
}
```

### Проверить статистику пользователя:
```graphql
query {
  user(name: "user_0") {
    id
    name
    email
    subscriptions {
      id
      title
      status {
        isActive
      }
      activelyUntil
    }
    usedPromocodes
  }
}
```
