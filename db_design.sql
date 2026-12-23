-- ============================================
-- Database Schema for Zeer Marketplace
-- PostgreSQL version
-- ============================================

-- DOMAINS
CREATE DOMAIN status_domain AS VARCHAR(20)
    CHECK (VALUE ~ 'active|freezed|expired|undetect');

CREATE DOMAIN user_role_domain AS VARCHAR(20)
    CHECK (VALUE IN ('admin', 'simple', 'banned'));

CREATE DOMAIN subscription_status_domain AS VARCHAR(20)
    CHECK (VALUE IN ('active', 'freezed', 'expired'));

-- ============================================
-- USERS MODULE
-- ============================================

-- Main users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    avatar VARCHAR(50),
    registered_at TIMESTAMP DEFAULT NOW(),
    hwid VARCHAR(500),
    role user_role_domain DEFAULT 'simple'
);

-- Reset binding requests (HWID reset)
CREATE TABLE IF NOT EXISTS reset_binding_requests (
    id SERIAL PRIMARY KEY,
    num INT NOT NULL,
    reason TEXT,
    requested_at TIMESTAMP DEFAULT NOW(),
    status VARCHAR(50) DEFAULT 'waiting',
    owner_id INT REFERENCES users(id) ON DELETE CASCADE,
    ip VARCHAR(50),
    location VARCHAR(255)
);

-- ============================================
-- PRODUCTS MODULE
-- ============================================

-- Main products table
CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL UNIQUE,
    product_for VARCHAR(255),
    description TEXT,
    image_dashboard VARCHAR(500),
    image_logo VARCHAR(500),
    bought_times INT DEFAULT 0,
    location_onclick VARCHAR(500),
    status status_domain DEFAULT 'undetect'
);

-- Product general info (1-to-1)
CREATE TABLE IF NOT EXISTS products_general_info (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    working_time VARCHAR(100),
    bans_count INT DEFAULT 0,
    update_frequency VARCHAR(100),
    cost_per_day NUMERIC(10, 2)
);

-- Product homepage info (1-to-1)
CREATE TABLE IF NOT EXISTS products_homepage_info (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    image_homepage VARCHAR(500),
    cost_from NUMERIC(10, 2)
);

-- Product characteristics (1-to-1)
CREATE TABLE IF NOT EXISTS products_characteristics (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    version VARCHAR(50),
    os_support VARCHAR(255),
    cpu_support VARCHAR(255),
    game_mode VARCHAR(100),
    developer VARCHAR(100),
    supported_anti_cheats TEXT
);

-- Product costs/prices (1-to-many)
CREATE TABLE IF NOT EXISTS products_costs (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    cost NUMERIC(10, 2) NOT NULL,
    cost_per_period NUMERIC(10, 2),
    menu_text VARCHAR(100),
    days INT NOT NULL
);

-- Product changes/changelog (1-to-many)
CREATE TABLE IF NOT EXISTS products_changes (
    change_id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    version VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW(),
    description TEXT
);

-- Product keys (1-to-many)
CREATE TABLE IF NOT EXISTS products_keys (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    key VARCHAR(255) NOT NULL,
    days_to_add INT NOT NULL,
    activations_amount INT DEFAULT 1,
    used_amount INT DEFAULT 0,
    is_used BOOLEAN DEFAULT false
);

-- Product promocodes (1-to-many)
CREATE TABLE IF NOT EXISTS products_promocodes (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    promocode VARCHAR(100) NOT NULL,
    discount_percent NUMERIC(5, 2) DEFAULT 0,
    used_amount INT DEFAULT 0,
    activations_amount INT DEFAULT 1,
    expired_at TIMESTAMP,
    is_used BOOLEAN DEFAULT false
);

-- People who bought product (many-to-many)
CREATE TABLE IF NOT EXISTS products_people_bought (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    bought_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(product_id, user_id)
);

-- ============================================
-- BILLING MODULE
-- ============================================

-- Subscriptions
CREATE TABLE IF NOT EXISTS subscription (
    subscription_id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    status subscription_status_domain DEFAULT 'active',
    freezed_at TIMESTAMP,
    active_until TIMESTAMP NOT NULL,
    was_freezed BOOLEAN DEFAULT false,
    UNIQUE(product_id, user_id)
);

-- Users used keys
CREATE TABLE IF NOT EXISTS users_used_keys (
    id SERIAL PRIMARY KEY,
    key_id INT REFERENCES products_keys(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    activated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(key_id, user_id)
);

-- Users used promocodes
CREATE TABLE IF NOT EXISTS users_used_promocodes (
    id SERIAL PRIMARY KEY,
    promo_id INT REFERENCES products_promocodes(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(promo_id, user_id)
);

-- Purchases
CREATE TABLE IF NOT EXISTS purchases (
    id SERIAL PRIMARY KEY,
    purchase_id INT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Profit tracking
CREATE TABLE IF NOT EXISTS profit (
    id SERIAL PRIMARY KEY,
    amount NUMERIC(10, 2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Payment number counter
CREATE TABLE IF NOT EXISTS payment_number (
    id INT PRIMARY KEY DEFAULT 1,
    num INT DEFAULT 1
);

INSERT INTO payment_number (id, num) VALUES (1, 1)
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- SUPPORT MODULE (FAQ)
-- ============================================

-- FAQ categories
CREATE TABLE IF NOT EXISTS faqs (
    id SERIAL PRIMARY KEY,
    faq_title VARCHAR(255) NOT NULL
);

-- FAQ answers
CREATE TABLE IF NOT EXISTS faq_answers (
    id SERIAL PRIMARY KEY,
    faq_id INT REFERENCES faqs(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    usefulness_rate INT DEFAULT 0,
    rates_count INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- TELEMETRY MODULE (LOGS)
-- ============================================

-- Action logs
CREATE TABLE IF NOT EXISTS action_logs (
    id SERIAL PRIMARY KEY,
    happened_at TIMESTAMP DEFAULT NOW(),
    user_name VARCHAR(100),
    action TEXT,
    ip VARCHAR(50),
    location VARCHAR(255)
);

-- Inject logs
CREATE TABLE IF NOT EXISTS inject_logs (
    id SERIAL PRIMARY KEY,
    happened_at TIMESTAMP DEFAULT NOW(),
    user_name VARCHAR(100),
    steam_id VARCHAR(100),
    IP VARCHAR(50)
);

-- Crash logs
CREATE TABLE IF NOT EXISTS crash_logs (
    id SERIAL PRIMARY KEY,
    happened_at TIMESTAMP DEFAULT NOW(),
    user_name VARCHAR(100),
    error_code INT,
    error_description TEXT,
    time_played INT,
    action TEXT
);

-- ============================================
-- SYSTEM TABLES
-- ============================================

-- Loader version
CREATE TABLE IF NOT EXISTS loader_version (
    id INT PRIMARY KEY DEFAULT 1,
    version VARCHAR(50) DEFAULT '1.0.0'
);

INSERT INTO loader_version (id, version) VALUES (1, '1.0.0')
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- INDEXES FOR PERFORMANCE
-- ============================================

-- Users
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- Subscriptions
CREATE INDEX IF NOT EXISTS idx_sub_user_id ON subscription(user_id);
CREATE INDEX IF NOT EXISTS idx_sub_product_id ON subscription(product_id);
CREATE INDEX IF NOT EXISTS idx_sub_status ON subscription(status);

-- Reset binding requests
CREATE INDEX IF NOT EXISTS idx_reset_owner_id ON reset_binding_requests(owner_id);

-- Products
CREATE INDEX IF NOT EXISTS idx_promo_product_id ON products_promocodes(product_id);
CREATE INDEX IF NOT EXISTS idx_keys_product_id ON products_keys(product_id);
CREATE INDEX IF NOT EXISTS idx_costs_product_id ON products_costs(product_id);

-- Logs
CREATE INDEX IF NOT EXISTS idx_action_logs_user ON action_logs(user_name);
CREATE INDEX IF NOT EXISTS idx_inject_logs_user ON inject_logs(user_name);
CREATE INDEX IF NOT EXISTS idx_crash_logs_user ON crash_logs(user_name);

-- FAQ
CREATE INDEX IF NOT EXISTS idx_faq_answers_faq_id ON faq_answers(faq_id);

-- ============================================
-- INITIAL DATA (Products)
-- ============================================

-- Insert products from scripts/init.mongodb.js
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
) AS v(title, product_for, image_dashboard);

-- Insert product general info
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
JOIN products p ON p.title = v.title;

-- Insert product homepage info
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
JOIN products p ON p.title = v.title;

-- Insert product characteristics
INSERT INTO products_characteristics (product_id, version, os_support, cpu_support, game_mode, developer, supported_anti_cheats)
SELECT p.id,
       'Все у кого есть античит BE / EAC',
       'Windows (x64 only): Windows 10 Only (stable build)',
       'Intel / AMD',
       'Любой',
       'Zeer',
       'BattlEye (BE), Easy Anti-Cheat (EAC)'
FROM products p;

-- Insert product costs (cost_per_period is NUMERIC(10, 2) in this schema)
INSERT INTO products_costs (product_id, cost, cost_per_period, menu_text, days)
SELECT p.id, c.cost, c.cost_per_period, c.menu_text, c.days
FROM products p
CROSS JOIN (VALUES
    (228.00,  228.00,  'Еженедельно',   7),
    (12.00,   12.00,   'Ежеквартально', 1),
    (4320.00, 4320.00, 'Ежегодно',      365),
    (360.00,  360.00,  'Ежемесячно',    30)
) AS c(cost, cost_per_period, menu_text, days);

-- ============================================
-- ADMIN USER (default password: admin123)
-- ============================================

INSERT INTO users (name, email, password, avatar, registered_at, hwid, role) VALUES
('admin', 'admin@zeer.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4wqO.4aYbYBMYyAe', '#1E75FF', NOW(), '', 'admin');

-- ============================================
-- SAMPLE FAQ
-- ============================================

INSERT INTO faqs (faq_title) VALUES
('How to use the loader?'),
('Payment methods'),
('Refund policy');

INSERT INTO faq_answers (faq_id, answer_text, usefulness_rate, rates_count) VALUES
((SELECT id FROM faqs WHERE faq_title = 'How to use the loader?'), 'Download the loader, run as administrator, enter your key.', 10, 15),
((SELECT id FROM faqs WHERE faq_title = 'Payment methods'), 'We accept cards, crypto, and skins.', 8, 12),
((SELECT id FROM faqs WHERE faq_title = 'Refund policy'), 'Refunds available within 24 hours after purchase.', 5, 8);
