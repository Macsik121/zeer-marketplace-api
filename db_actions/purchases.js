// --- db_actions/purchases.js ---
// ЛР0: "Грязный" монолит - SQL прямо в резолверах
const { getDb } = require('./db');

async function getPurchases(_, { week }) {
    try {
        console.log('getPurchases is triggered');
        const db = getDb();

        // Получаем все покупки
        const { rows: result } = await db.query(`
            SELECT id, purchase_id, created_at AS date
            FROM purchases
            ORDER BY created_at DESC
        `);

        let purchases = Array.from(Array(7).keys());
        let { from, to } = week;
        from = new Date(from).getTime();
        to = new Date(to).getTime();

        for (let i = 0; i < 7; i++) {
            const purchase = result[result.length - i + 1];
            let purchaseDate;
            if (purchase) {
                purchaseDate = new Date(purchase.date);
                if (from <= purchaseDate.getTime() && purchaseDate.getTime() <= to) {
                    purchases[new Date(purchaseDate).getDay()] = purchase;
                }
            }
        }

        return purchases;
    } catch (error) {
        console.log(error);
    }
}

async function createPurchase(currentDate = new Date()) {
    try {
        const db = getDb();

        // Получаем все покупки (ДУБЛИРОВАНИЕ - та же логика, что в getPurchases)
        const { rows: purchases } = await db.query(`
            SELECT id, purchase_id, created_at AS date
            FROM purchases
            ORDER BY created_at DESC
        `);

        currentDate = new Date(new Date(currentDate).toISOString().substr(0, 10));
        let purchaseExists = false;

        purchases.map(purchase => {
            const purchaseDate = new Date(purchase.date).toISOString().substr(0, 10);
            if (new Date(purchaseDate).getTime() - new Date(currentDate).getTime() == 0) {
                purchaseExists = true;
            }
        });

        if (purchaseExists) {
            // ДУБЛИРОВАНИЕ: тот же SQL запрос для поиска по дате
            await db.query(`
                UPDATE purchases
                SET purchase_id = purchase_id + 1
                WHERE DATE(created_at) = DATE($1)
            `, [currentDate]);
        } else {
            await db.query(`
                INSERT INTO purchases (purchase_id, created_at)
                VALUES (1, $1)
            `, [currentDate]);
        }

        return 'Purchase is successfully added';
    } catch (error) {
        console.log(error);
    }
}

module.exports = {
    getPurchases,
    createPurchase
};
