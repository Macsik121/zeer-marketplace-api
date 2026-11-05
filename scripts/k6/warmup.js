// --- scripts/k6/warmup.js ---
// ЛР0: Прогрев API перед замерами. Результаты прогрева отбрасываются.
// Запуск: k6 run scripts/k6/warmup.js

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    scenarios: {
        warmup: {
            executor: 'constant-vus',
            vus: 10,
            duration: '60s',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.05'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

const queries = [
    `{ products { id title } }`,
    `{ popularProducts(amountToGet: 5) { id title } }`,
    `{ user(name: "admin") { id name } }`,
];

export default function () {
    const q = queries[Math.floor(Math.random() * queries.length)];
    const res = http.post(`${BASE_URL}/graphql`, JSON.stringify({ query: q }), {
        headers: { 'Content-Type': 'application/json' },
    });
    check(res, { 'status is 200': (r) => r.status === 200 });
    sleep(1);
}
