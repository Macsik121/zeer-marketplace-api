// --- scripts/k6/s3-mixed.js ---
// ЛР0: Сценарий S3 - смешанная нагрузка (80% чтение / 20% запись)
// Запуск: k6 run -e LEVEL=low|medium|high scripts/k6/s3-mixed.js

import http from 'k6/http';
import { check, sleep } from 'k6';

const LEVELS = {
    low:    { vus: 20,  duration: '2m' },
    medium: { vus: 80,  duration: '2m' },
    high:   { vus: 150, duration: '2m' },
};
const level = LEVELS[__ENV.LEVEL || 'medium'] || LEVELS.medium;

export const options = {
    scenarios: {
        s3: {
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

const queries = {
    products: {
        query: `{
            products {
                id
                title
                productFor
            }
        }`
    },
    user: {
        query: `{
            user(name: "admin") {
                id
                name
                email
            }
        }`
    }
};

function nowIso() {
    return new Date().toISOString();
}

function buildMutations(vu, iter) {
    return {
        createLog: {
            query: `mutation {
                createLog(
                    log: {
                        date: "${nowIso()}"
                        name: "mixed_test_${vu}_${iter}"
                        location: "Test City"
                        IP: "10.0.0.${vu % 255}"
                        action: "Смешанный тест"
                    }
                    navigator: { userAgent: "k6-load-test/1.0", platform: "Win32", appVersion: "1.0", appName: "k6" }
                    locationData: { ip: "10.0.0.${vu % 255}", location: "Test City" }
                ) {
                    id
                }
            }`
        },
        logInject: {
            query: `mutation {
                logInject(
                    name: "inject_test_${vu}"
                    ip: "10.0.0.${vu % 255}"
                    id_steam: "STEAM_${vu}_${iter}"
                    platform: "Windows"
                    action: "Test inject"
                ) {
                    success
                }
            }`
        }
    };
}

export default function () {
    const random = Math.random();
    let payload;

    if (random < 0.8) {
        const queryKeys = Object.keys(queries);
        const randomKey = queryKeys[Math.floor(Math.random() * queryKeys.length)];
        payload = JSON.stringify(queries[randomKey]);
    } else {
        const mutations = buildMutations(__VU, __ITER);
        const mutationKeys = Object.keys(mutations);
        const randomKey = mutationKeys[Math.floor(Math.random() * mutationKeys.length)];
        payload = JSON.stringify(mutations[randomKey]);
    }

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
    });

    sleep(1);
}
