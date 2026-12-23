// --- db_actions/action-logs.js ---
// ЛР0: "Грязный" монолит - SQL прямо в резолверах
const { getDb } = require('./db');
const detectBrowser = require('../detectBrowser');

async function actionLogs() {
    try {
        const db = getDb();
        const { rows } = await db.query(`
            SELECT
                id,
                happened_at AS "date",
                COALESCE(user_name, '') AS "name",
                COALESCE(ip, '') AS "IP",
                COALESCE(location, '') AS location,
                'Unknown browser' AS browser,
                'Unknown OS' AS platform,
                COALESCE(action, '') AS action
            FROM action_logs
            ORDER BY id DESC
        `);
        return rows;
    } catch (error) {
        console.log(error);
        return [];
    }
}

async function createLog(
    _,
    {
        log: {
            name,
            action
        },
        navigator,
        locationData: {
            ip,
            location
        },
        browser = null,
        platform = null
    }
) {
    try {
        const db = getDb();

        let date = new Date();
        const hasNavigator = navigator && typeof navigator === 'object';
        if (!browser && hasNavigator) browser = detectBrowser(navigator);
        else if (!browser) browser = 'Unknown browser';

        if (!platform && hasNavigator) {
            if (navigator.userAgent.indexOf("Windows NT 10.0")!= -1) platform="Windows 10";
            if (navigator.userAgent.indexOf("Windows NT 6.3") != -1) platform="Windows 8.1";
            if (navigator.userAgent.indexOf("Windows NT 6.2") != -1) platform="Windows 8";
            if (navigator.userAgent.indexOf("Windows NT 6.1") != -1) platform="Windows 7";
            if (navigator.userAgent.indexOf("Windows NT 6.0") != -1) platform="Windows Vista";
            if (navigator.userAgent.indexOf("Windows NT 5.1") != -1) platform="Windows XP";
            if (navigator.userAgent.indexOf("Windows NT 5.0") != -1) platform="Windows 2000";
            if (navigator.userAgent.indexOf("Mac")            != -1) platform="Mac/iOS";
            if (navigator.userAgent.indexOf("X11")            != -1) platform="UNIX";
            if (navigator.userAgent.indexOf("Linux")          != -1) platform="Linux";
        } else platform = "Unknown OS";

        if (!ip) {
            ip = 'IP is not provided'
        }
        if (!location) {
            location = 'null'
        }

        const { rows } = await db.query(`
            INSERT INTO action_logs (happened_at, user_name, action, ip, location)
            VALUES (NOW(), $1, $2, $3, $4)
            RETURNING id, happened_at AS date, user_name AS name, ip AS "IP", location, action
        `, [name, action, ip, location]);

        const actionLog = { ...rows[0], browser, platform };
        return actionLog;
    } catch (error) {
        console.log(error);
    }
}

async function cleanLogs() {
    try {
        const db = getDb();
        await db.query('TRUNCATE TABLE action_logs RESTART IDENTITY');
        return 'Логи успешно очищены';
    } catch (error) {
        console.log(error);
    }
}

module.exports = {
    actionLogs,
    createLog,
    cleanLogs
};
