// --- scripts/seed.js ---
// Скрипт генерации тестовых данных для нагрузочного тестирования
// Запуск: node scripts/seed.js [TOTAL_USERS]
// По умолчанию 50000. Скрипт идемпотентен: перед генерацией очищает целевые таблицы.

require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/zeer_db',
    max: 10
});

const TOTAL_USERS = Number(process.argv[2]) || 50000;
const BATCH_SIZE = 1000;

async function seed() {
    console.log(`Starting seed: ${TOTAL_USERS} users...`);
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 0. Очистка всех таблиц (CASCADE затрагивает products, поэтому пересоздаём справочники)
        console.log('Truncating all tables...');
        await client.query(`
            TRUNCATE
                users,
                reset_binding_requests,
                products,
                products_general_info,
                products_homepage_info,
                products_characteristics,
                products_costs,
                products_changes,
                products_keys,
                products_promocodes,
                products_people_bought,
                subscription,
                users_used_keys,
                users_used_promocodes,
                purchases,
                profit,
                payment_number,
                action_logs,
                inject_logs,
                crash_logs,
                loader_version,
                faqs,
                faq_answers
            RESTART IDENTITY CASCADE
        `);

        // 0.1 Восстановление справочников (из db_design.sql)
        console.log('Restoring reference data (products, payment_number, loader_version, faqs, admin)...');

        await client.query(`
            INSERT INTO products (title, product_for, description, image_dashboard, image_logo, bought_times, location_onclick, status)
            SELECT v.title, v.product_for,
                   'Собственное подмножество в принципе трансформирует разрыв функции. Векторное поле непредсказуемо.',
                   v.image_dashboard, '/images/trash.jpg', 0,
                   '/dashboard/products/' || v.title, 'undetect'
            FROM (VALUES
                ('hwid spoofer',     'Apex Legends', '/images/morgh.jpg'),
                ('zeer-changer',     'CS:GO',        '/images/i''m10.jpg'),
                ('Damage Plus',      'Cross Fire',   '/images/graphics-card.jpg'),
                ('esp + wallhack',   'Unknown',      '/images/esp_wallhack.png'),
                ('tournament',       'PUBG',         '/images/tournament.png'),
                ('Not HWID spoofer', 'Apex',         '/images/graphics-card.jpg'),
                ('hwid spofer2',     'Apex Legends', '/images/morgh.jpg')
            ) AS v(title, product_for, image_dashboard)
        `);

        await client.query(`
            INSERT INTO products_general_info (product_id, working_time, bans_count, update_frequency, cost_per_day)
            SELECT p.id, 'Больше 1 года', 0, 'Еженедельно', v.cost_per_day
            FROM (VALUES
                ('hwid spoofer',     12.00),
                ('zeer-changer',     10.00),
                ('Damage Plus',      15.00),
                ('esp + wallhack',   14.00),
                ('tournament',       15.00),
                ('Not HWID spoofer', 20.00),
                ('hwid spofer2',     12.00)
            ) AS v(title, cost_per_day)
            JOIN products p ON p.title = v.title
        `);

        await client.query(`
            INSERT INTO products_homepage_info (product_id, image_homepage, cost_from)
            SELECT p.id, v.image_homepage, 34.00
            FROM (VALUES
                ('hwid spoofer',     '/images/hwid-spoofer.png'),
                ('zeer-changer',     '/images/zeer-changer.png'),
                ('Damage Plus',      '/images/tournament.png'),
                ('esp + wallhack',   '/images/esp_wallhack.png'),
                ('tournament',       '/images/tournament.png'),
                ('Not HWID spoofer', '/images/hwid-spoofer.png'),
                ('hwid spofer2',     '/images/hwid-spoofer.png')
            ) AS v(title, image_homepage)
            JOIN products p ON p.title = v.title
        `);

        await client.query(`
            INSERT INTO products_characteristics (product_id, version, os_support, cpu_support, game_mode, developer, supported_anti_cheats)
            SELECT p.id,
                   'Все у кого есть античит BE / EAC',
                   'Windows (x64 only): Windows 10 Only (stable build)',
                   'Intel / AMD',
                   'Любой',
                   'Zeer',
                   'BattlEye (BE), Easy Anti-Cheat (EAC)'
            FROM products p
        `);

        await client.query(`
            INSERT INTO products_costs (product_id, cost, cost_per_period, menu_text, days)
            SELECT p.id, c.cost, c.cost_per_period, c.menu_text, c.days
            FROM products p
            CROSS JOIN (VALUES
                (228.00,  228.00,  'Еженедельно',   7),
                (12.00,   12.00,   'Ежеквартально', 1),
                (4320.00, 4320.00, 'Ежегодно',      365),
                (360.00,  360.00,  'Ежемесячно',    30)
            ) AS c(cost, cost_per_period, menu_text, days)
        `);

        await client.query(`INSERT INTO payment_number (id, num) VALUES (1, 1) ON CONFLICT (id) DO NOTHING`);
        await client.query(`INSERT INTO loader_version (id, version) VALUES (1, '1.0.0') ON CONFLICT (id) DO NOTHING`);

        await client.query(`
            INSERT INTO users (name, email, password, avatar, registered_at, hwid, role) VALUES
            ('admin', 'admin@zeer.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4wqO.4aYbYBMYyAe', '#1E75FF', NOW(), '', 'admin')
        `);

        await client.query(`
            INSERT INTO faqs (faq_title) VALUES
            ('How to use the loader?'),
            ('Payment methods'),
            ('Refund policy')
        `);

        await client.query(`
            INSERT INTO faq_answers (faq_id, answer_text, usefulness_rate, rates_count) VALUES
            ((SELECT id FROM faqs WHERE faq_title = 'How to use the loader?'), 'Download the loader, run as administrator, enter your key.', 10, 15),
            ((SELECT id FROM faqs WHERE faq_title = 'Payment methods'), 'We accept cards, crypto, and skins.', 8, 12),
            ((SELECT id FROM faqs WHERE faq_title = 'Refund policy'), 'Refunds available within 24 hours after purchase.', 5, 8)
        `);

        // 1. Генерация пользователей (id=1 занят admin, поэтому user_0 получит id=2 и т.д.)
        console.log('Generating users...');
        for (let i = 0; i < TOTAL_USERS; i += BATCH_SIZE) {
            const values = [];
            const params = [];
            for (let j = 0; j < BATCH_SIZE && i + j < TOTAL_USERS; j++) {
                const idx = j * 6;
                values.push(`($${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6})`);
                params.push(
                    `user_${i + j}`, // name
                    `user_${i + j}@test.com`, // email
                    '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4wqO.4aYbYBMYyAe', // password (test123)
                    ['#c00', '#f60', '#6f6', '#03c', '#33f', '#60c', '#1E75FF'][j % 7], // avatar
                    new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000), // registered_at
                    'simple' // role
                );
            }

            await client.query(`
                INSERT INTO users (name, email, password, avatar, registered_at, role)
                VALUES ${values.join(', ')}
            `, params);

            console.log(`  Users: ${Math.min(i + BATCH_SIZE, TOTAL_USERS)}/${TOTAL_USERS}`);
        }

        // Получаем реальный диапазон id сгенерированных простых пользователей
        const userIdRows = (await client.query(`SELECT MIN(id) AS min_id, MAX(id) AS max_id FROM users WHERE role = 'simple'`)).rows[0];
        const MIN_UID = Number(userIdRows.min_id);
        const MAX_UID = Number(userIdRows.max_id);
        console.log(`  Simple users id range: ${MIN_UID}..${MAX_UID}`);

        // 2. Генерация подписок (каждый 3-й пользователь имеет подписку)
        console.log('Generating subscriptions...');
        const products = (await client.query('SELECT id FROM products')).rows;
        let subCount = 0;

        for (let userId = MIN_UID; userId <= MAX_UID; userId += 3) {
            // Детерминированный выбор продукта по userId, чтобы не нарушить UNIQUE(product_id, user_id)
            const productId = products[userId % products.length].id;
            const days = [30, 90, 365][Math.floor(Math.random() * 3)];
            const activeUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

            await client.query(`
                INSERT INTO subscription (product_id, user_id, status, active_until, was_freezed)
                VALUES ($1, $2, 'active', $3, false)
                ON CONFLICT (product_id, user_id) DO NOTHING
            `, [productId, userId, activeUntil]);

            subCount++;
            if (subCount % 1000 === 0) console.log(`  Subscriptions: ${subCount}`);
        }

        // 3. Генерация ключей
        console.log('Generating keys...');
        for (const product of products) {
            for (let i = 0; i < 100; i++) {
                await client.query(`
                    INSERT INTO products_keys (product_id, key, days_to_add, activations_amount, used_amount, is_used)
                    VALUES ($1, $2, $3, 1, 0, false)
                `, [product.id, `KEY-${product.id}-${i}-${Math.random().toString(36).substring(7)}`, 30]);
            }
        }

        // 4. Генерация промокодов
        console.log('Generating promocodes...');
        for (const product of products) {
            for (let i = 0; i < 20; i++) {
                await client.query(`
                    INSERT INTO products_promocodes (product_id, promocode, discount_percent, expired_at, activations_amount, used_amount, is_used)
                    VALUES ($1, $2, $3, $4, 100, 0, false)
                `, [
                    product.id,
                    `PROMO-${product.id}-${i}`,
                    Math.floor(Math.random() * 30) + 5,
                    new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
                ]);
            }
        }

        // 5. Генерация логов
        console.log('Generating logs...');
        for (let i = 0; i < 5000; i++) {
            await client.query(`
                INSERT INTO action_logs (happened_at, user_name, action, ip, location)
                VALUES ($1, $2, $3, $4, $5)
            `, [
                new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000),
                `user_${Math.floor(Math.random() * TOTAL_USERS)}`,
                ['Вход в систему', 'Покупка продукта', 'Активация ключа'][Math.floor(Math.random() * 3)],
                `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
                'Moscow, Russia'
            ]);
        }

        await client.query('COMMIT');
        console.log('Seed completed successfully!');

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Seed failed:', error);
        throw error;
    } finally {
        client.release();
    }
}

seed()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error(err);
        process.exit(1);
    });
