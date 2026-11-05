// --- db_actions/profit.js ---
// ЛР0: "Грязный" монолит - SQL прямо в резолверах
const { getDb } = require('./db');

async function getAllProfit(_, { week }) {
    try {
        const db = getDb();

        // Получаем всю прибыль
        const { rows: allProfit } = await db.query(`
            SELECT id, amount AS cost, created_at AS date
            FROM profit
            ORDER BY created_at DESC
        `);

        const weeklyProfit = Array.from(Array(7).keys());
        let { from, to } = week;

        function generateDate(date) {
            return new Date(new Date(date).toISOString().substr(0, 10));
        }
        from = generateDate(from).getTime();
        to = generateDate(to).getTime();

        allProfit.map((profit, i) => {
            const profitDate = (
                new Date(
                    new Date(profit.date)
                        .toISOString()
                        .substr(0, 10)
                ).getTime()
            );
            if (from <= profitDate && profitDate <= to) {
                const dayOfWeek = new Date(profitDate).getDay();
                weeklyProfit[dayOfWeek] = profit;
            }
        });

        weeklyProfit.map(profit => {
            if (Object.prototype.toString.call(profit) != '[object Object]') {
                profit = { date: null, cost: null };
            }
        });

        return weeklyProfit;
    } catch (error) {
        console.log(error);
    }
}

async function createProfit(cost) {
    try {
        const db = getDb();

        let date = new Date(new Date().toISOString().substr(0, 10));
        let profitExists = false;

        // ДУБЛИРОВАНИЕ: тот же SQL запрос, что в getAllProfit
        const { rows: profit } = await db.query(`
            SELECT id, amount AS cost, created_at AS date
            FROM profit
            ORDER BY created_at DESC
        `);

        for (let i = 0; i < profit.length; i++) {
            const currentProfit = profit[i];
            const profitDate = new Date(new Date(currentProfit.date).toISOString().substr(0, 10)).getTime();
            if (new Date(date).getTime() == profitDate) {
                profitExists = true;
                break;
            }
        }

        if (profitExists) {
            // ДУБЛИРОВАНИЕ: снова ищем по дате
            await db.query(`
                UPDATE profit
                SET amount = amount + $1
                WHERE DATE(created_at) = DATE($2)
            `, [cost, date]);
        } else {
            await db.query(`
                INSERT INTO profit (amount, created_at)
                VALUES ($1, $2)
            `, [cost, date]);
        }

        return 'Кто-то купил товар сегодня.';
    } catch (error) {
        console.log(error);
    }
}

async function deleteUselessProfit(db, days) {
    try {
        const { from, to } = days;

        // ДУБЛИРОВАНИЕ: снова получаем всю прибыль
        const { rows: allProfit } = await db.query(`
            SELECT id, amount AS cost, created_at AS date
            FROM profit
        `);

        let uselessProfitExist = false;
        for (let i = 0; i < allProfit.length; i++) {
            const date = new Date(allProfit[i].date).getTime();
            if (from > date || to < date) {
                uselessProfitExist = true;
                break;
            }
        }

        if (uselessProfitExist) {
            await db.query('DELETE FROM profit WHERE created_at < $1', [from]);
        }
    } catch (error) {
        console.log(error);
    }
}

module.exports = {
    getAllProfit,
    createProfit
};
