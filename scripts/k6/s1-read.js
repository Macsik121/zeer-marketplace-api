// --- scripts/k6/s1-read.js ---
// ЛР0: Сценарий S1 - 100% чтение
// Цель: измерить производительность операций чтения
// Запуск: k6 run -e LEVEL=low|medium|high scripts/k6/s1-read.js

import http from 'k6/http';
import { check, sleep } from 'k6';

// Три уровня нагрузки, выбираются через -e LEVEL=...
const LEVELS = {
    low:    { vus: 10,  duration: '2m' },
    medium: { vus: 50,  duration: '2m' },
    high:   { vus: 100, duration: '2m' },
};
const level = LEVELS[__ENV.LEVEL || 'medium'] || LEVELS.medium;

export const options = {
    scenarios: {
        s1: {
            executor: 'constant-vus',
            vus: level.vus,
            duration: level.duration,
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// GraphQL запросы для чтения (по schema.graphql.js)
const queries = {
    products: {
        query: `{
            products {
                id
                title
                productFor
                cost {
                    perDay
                    perMonth
                    perYear
                }
            }
        }`
    },
    user: {
        query: `{
            user(name: "admin") {
                id
                name
                email
                status {
                    isAdmin
                    simpleUser
                    isBanned
                }
            }
        }`
    },
    popularProducts: {
        query: `{
            popularProducts(amountToGet: 5) {
                id
                title
                timeBought
            }
        }`
    }
};

export default function () {
    const queryKeys = Object.keys(queries);
    const randomKey = queryKeys[Math.floor(Math.random() * queryKeys.length)];

    const payload = JSON.stringify(queries[randomKey]);

    const res = http.post(`${BASE_URL}/graphql`, payload, {
        headers: { 'Content-Type': 'application/json' },
    });

    check(res, {
        'status is 200': (r) => r.status === 200,
        'has no errors': (r) => {
            try {
                const body = JSON.parse(r.body);
                return body.errors === undefined || body.errors === null;
            } catch (e) {
                return false;
            }
        },
        'has data': (r) => {
            try {
                const body = JSON.parse(r.body);
                return body.data !== undefined && body.data !== null;
            } catch (e) {
                return false;
            }
        },
    });

    sleep(1);
}
