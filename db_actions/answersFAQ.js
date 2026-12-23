// --- db_actions/answersFAQ.js ---
// ЛР0: "Грязный" монолит - SQL прямо в резолверах
const { getDb } = require('./db');

async function getAnswers() {
    try {
        const db = getDb();

        // Получаем все FAQ с ответами
        const { rows: faqRows } = await db.query(`
            SELECT id, faq_title AS sort
            FROM faqs
            ORDER BY id ASC
        `);

        // Для каждого FAQ получаем ответы
        const answers = [];
        for (const faq of faqRows) {
            const { rows: answerRows } = await db.query(`
                SELECT
                    id,
                    answer_text AS title,
                    answer_text AS answer,
                    usefulness_rate AS "usefulRate",
                    rates_count AS "rateCount",
                    created_at AS "dateOfCreation"
                FROM faq_answers
                WHERE faq_id = $1
                ORDER BY id ASC
            `, [faq.id]);

            answers.push({
                sort: faq.sort,
                answers: answerRows
            });
        }

        return answers;
    } catch (error) {
        console.log(error);
        return [];
    }
}

async function rateAnswer(_, { title, usefulRate }) {
    try {
        const db = getDb();

        // ДУБЛИРОВАНИЕ: снова получаем ответ по title
        const { rows } = await db.query(`
            SELECT id, rates_count, usefulness_rate
            FROM faq_answers
            WHERE answer_text = $1
            LIMIT 1
        `, [title]);

        if (!rows[0]) return null;

        const answer = rows[0];
        const newRateCount = answer.rates_count + 1;
        const newUsefulRate = answer.usefulness_rate + usefulRate;

        await db.query(`
            UPDATE faq_answers
            SET usefulness_rate = $1, rates_count = $2
            WHERE id = $3
        `, [newUsefulRate, newRateCount, answer.id]);

        return {
            success: true,
            message: 'Rating updated'
        };
    } catch (error) {
        console.log(error);
    }
}

async function createAnswerSort(_, { sort }) {
    try {
        const db = getDb();

        const { rows } = await db.query(`
            INSERT INTO faqs (faq_title)
            VALUES ($1)
            RETURNING id, faq_title AS sort
        `, [sort]);

        return {
            sort: rows[0].sort,
            answers: []
        };
    } catch (error) {
        console.log(error);
    }
}

async function deleteAnswerSort(_, { sort }) {
    try {
        const db = getDb();

        // Удаляем FAQ и все связанные ответы (CASCADE)
        await db.query('DELETE FROM faqs WHERE faq_title = $1', [sort]);

        return `Раздел ${sort} успешно удалён`;
    } catch (error) {
        console.log(error);
    }
}

async function createAnswer(_, { sort, answer }) {
    try {
        const db = getDb();

        // Получаем FAQ по sort
        const { rows: faqRows } = await db.query(`
            SELECT id FROM faqs WHERE faq_title = $1 LIMIT 1
        `, [sort]);

        if (!faqRows[0]) return null;

        const faqId = faqRows[0].id;

        // Вставляем ответ
        const { rows } = await db.query(`
            INSERT INTO faq_answers (faq_id, answer_text, usefulness_rate, rates_count, created_at)
            VALUES ($1, $2, 0, 0, NOW())
            RETURNING id, answer_text AS title, answer_text AS answer, usefulness_rate AS "usefulRate", rates_count AS "rateCount", created_at AS "dateOfCreation"
        `, [faqId, answer.title || answer.answer || answer]);

        return rows[0];
    } catch (error) {
        console.log(error);
    }
}

async function deleteAnswer(_, { sort, title }) {
    try {
        const db = getDb();

        // ДУБЛИРОВАНИЕ: снова получаем FAQ по sort
        const { rows: faqRows } = await db.query(`
            SELECT id FROM faqs WHERE faq_title = $1 LIMIT 1
        `, [sort]);

        if (!faqRows[0]) return `FAQ ${sort} не найден`;

        await db.query(`
            DELETE FROM faq_answers
            WHERE faq_id = $1 AND answer_text = $2
        `, [faqRows[0].id, title]);

        return `Ответ с названием ${title} был успешно удалён`;
    } catch (error) {
        console.log(error);
    }
}

async function getSort(_, { sort }) {
    try {
        const db = getDb();

        // ДУБЛИРОВАНИЕ: та же логика, что в getAnswers
        const { rows: faqRows } = await db.query(`
            SELECT id, faq_title AS sort
            FROM faqs
            WHERE faq_title = $1
            LIMIT 1
        `, [sort]);

        if (!faqRows[0]) return null;

        const { rows: answerRows } = await db.query(`
            SELECT
                id,
                answer_text AS title,
                answer_text AS answer,
                usefulness_rate AS "usefulRate",
                rates_count AS "rateCount",
                created_at AS "dateOfCreation"
            FROM faq_answers
            WHERE faq_id = $1
            ORDER BY id ASC
        `, [faqRows[0].id]);

        return {
            sort: faqRows[0].sort,
            answers: answerRows
        };
    } catch (error) {
        console.log(error);
    }
}

module.exports = {
    getAnswers,
    rateAnswer,
    createAnswerSort,
    deleteAnswerSort,
    createAnswer,
    deleteAnswer,
    getSort
};
