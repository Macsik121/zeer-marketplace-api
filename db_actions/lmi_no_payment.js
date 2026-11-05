// --- db_actions/lmi_no_payment.js ---
// ЛР0: "Грязный" монолит - SQL прямо в резолверах
const { getDb } = require('./db');

async function paymentNumber() {
    try {
        const db = getDb();
        const { rows } = await db.query('SELECT num FROM payment_number WHERE id = 1');
        return rows[0]?.num || 1;
    } catch (error) {
        console.log(error);
        return 1;
    }
}

async function updatePaymentNumber() {
    try {
        const db = getDb();
        await db.query('UPDATE payment_number SET num = num + 1 WHERE id = 1');

        return {
            message: 'Номер оплаты успешно увеличен на 1',
            success: true
        };
    } catch (error) {
        console.log(error);
    }
}

module.exports = {
    paymentNumber,
    updatePaymentNumber
};
