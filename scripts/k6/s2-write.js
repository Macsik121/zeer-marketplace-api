// --- scripts/k6/s2-write.js ---
// ЛР0: Сценарий S2 - 100% запись
// Цель: измерить производительность операций записи
// Запуск: k6 run -e LEVEL=low|medium|high scripts/k6/s2-write.js

import http from 'k6/http';
import { check, sleep } from 'k6';

const LEVELS = {
    low:    { vus: 5,  duration: '2m' },
    medium: { vus: 20, duration: '2m' },
    high:   { vus: 50, duration: '2m' },
};
const level = LEVELS[__ENV.LEVEL || 'medium'] || LEVELS.medium;

export const options = {
    scenarios: {
        s2: {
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
                        name: "test_user_${vu}_${iter}"
                        location: "Moscow, Russia"
                        IP: "192.168.1.${vu % 255}"
                        action: "Тестовое действие"
                    }
                    navigator: { userAgent: "k6-load-test/1.0", platform: "Win32", appVersion: "1.0", appName: "k6" }
                    locationData: { ip: "192.168.1.${vu % 255}", location: "Moscow, Russia" }
                ) {
                    id
                    name
                    action
                }
            }`
        },
        makeResetRequest: {
            query: `mutation {
                makeResetRequest(
                    name: "admin"
                    reason: "Тестовая заявка на сброс привязки ${vu}_${iter}"
                    navigator: { userAgent: "k6-load-test/1.0", platform: "Win32", appVersion: "1.0", appName: "k6" }
                    locationData: { ip: "192.168.1.${vu % 255}", location: "Moscow, Russia" }
                ) {
                    id
                    number
                    reason
                }
            }`
        },
        logCrash: {
            query: `mutation {
                logCrash(
                    login: "test_user_${vu}"
                    exception_code: "${Math.floor(Math.random() * 1000)}"
                    log_exection: "Тестовое исключение"
                    time_game: "${Math.floor(Math.random() * 3600)}"
                    full_log_excetion: "Тестовое логирование краша iter=${iter}"
                ) {
                    success
                    message
                }
            }`
        }
    };
}

export default function () {
    const mutations = buildMutations(__VU, __ITER);
    const mutationKeys = Object.keys(mutations);
    const randomKey = mutationKeys[Math.floor(Math.random() * mutationKeys.length)];

    const payload = JSON.stringify(mutations[randomKey]);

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
        'mutation successful': (r) => {
            try {
                const body = JSON.parse(r.body);
                return body.data !== undefined && body.data !== null;
            } catch (e) {
                return false;
            }
        },
    });

    sleep(2);
}
