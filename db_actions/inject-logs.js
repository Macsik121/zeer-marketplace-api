// --- db_actions/inject-logs.js ---
// ЛР0: "Грязный" монолит - SQL прямо в резолверах
const { getDb } = require('./db');

async function injectLogs() {
    try {
        const db = getDb();
        const { rows } = await db.query(`
            SELECT
                id,
                COALESCE(user_name, '') AS "name",
                happened_at AS "date",
                COALESCE(steam_id, '') AS "idSteam",
                COALESCE(IP, '') AS ip,
                '' AS location,
                '' AS platform,
                '' AS action
            FROM inject_logs
            ORDER BY id DESC
        `);
        return rows;
    } catch (error) {
        console.log(error);
        return [];
    }
}

async function logInject(_, {
    name,
    ip,
    id_steam,
    platform,
    action,
    location = null
}) {
    try {
        const db = getDb();

        await db.query(`
            INSERT INTO inject_logs (happened_at, user_name, steam_id, IP)
            VALUES (NOW(), $1, $2, $3)
        `, [name, id_steam, ip]);

        return {
            success: true,
            message: 'Inject has successfully logged!'
        };
    } catch (error) {
        console.log(error);
    }
}

async function cleanLogs() {
    try {
        const db = getDb();
        await db.query('TRUNCATE TABLE inject_logs RESTART IDENTITY');
        return {
            success: true,
            message: 'Логи инжекта очищены'
        };
    } catch (error) {
        console.log(error);
    }
}

module.exports = {
    injectLogs,
    logInject,
    cleanLogs
};
