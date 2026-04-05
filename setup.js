#!/usr/bin/env node
/**
 * ShopEase — One-Click Setup (sql.js edition — no build tools required)
 */

const { execSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

const ROOT    = __dirname;
const BACKEND  = path.join(ROOT, 'backend');
const FRONTEND = path.join(ROOT, 'frontend');
const DB_DIR   = path.join(ROOT, 'database');
const DB_PATH  = path.join(DB_DIR, 'shopease.db');

const log  = m => console.log(`\x1b[36m[SETUP]\x1b[0m ${m}`);
const ok   = m => console.log(`\x1b[32m[  OK ]\x1b[0m ${m}`);
const line = () => console.log('\x1b[90m' + '─'.repeat(60) + '\x1b[0m');

// ── Step 1: .env ───────────────────────────────────────────────────────────
function writeEnv() {
    log('Writing .env...');
    fs.writeFileSync(path.join(BACKEND, '.env'), `PORT=5000
NODE_ENV=development
DB_PATH=../database/shopease.db
JWT_SECRET=shopease_super_secret_jwt_key_2025_do_not_share
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
UPLOAD_DIR=uploads
MAX_FILE_SIZE=5242880
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=200
`);
    ok('.env created');
}

// ── Step 2: Install deps ───────────────────────────────────────────────────
function installDeps() {
    log('Installing root packages...');
    execSync('npm install', { cwd: ROOT, stdio: 'inherit' });
    ok('Root packages installed');

    log('Installing backend packages (sql.js — no build tools needed)...');
    execSync('npm install', { cwd: BACKEND, stdio: 'inherit' });
    ok('Backend packages installed');

    log('Installing frontend packages...');
    execSync('npm install', { cwd: FRONTEND, stdio: 'inherit' });
    ok('Frontend packages installed');
}

// ── Step 3: Create DB ──────────────────────────────────────────────────────
async function setupDatabase() {
    log('Setting up database with sql.js...');

    const initSqlJs = require(path.join(BACKEND, 'node_modules', 'sql.js'));
    const SQL = await initSqlJs();

    let db;
    if (fs.existsSync(DB_PATH)) {
        db = new SQL.Database(fs.readFileSync(DB_PATH));
        log('Loading existing database...');
    } else {
        db = new SQL.Database();
    }

    db.run('PRAGMA foreign_keys = ON');

    // Save helper
    const save = () => {
        if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
        fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
    };

    // ── Schema ───────────────────────────────────────────────────────────
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT NOT NULL,
            email      TEXT NOT NULL UNIQUE,
            password   TEXT NOT NULL,
            role       TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
            avatar     TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS categories (
            id   INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            slug TEXT NOT NULL UNIQUE,
            description TEXT,
            image TEXT
        );
        CREATE TABLE IF NOT EXISTS products (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            name           TEXT NOT NULL,
            description    TEXT,
            price          REAL NOT NULL,
            original_price REAL,
            category_id    INTEGER NOT NULL,
            image          TEXT,
            images         TEXT,
            stock          INTEGER NOT NULL DEFAULT 0,
            brand          TEXT,
            rating         REAL NOT NULL DEFAULT 0,
            review_count   INTEGER NOT NULL DEFAULT 0,
            is_featured    INTEGER NOT NULL DEFAULT 0,
            created_at     TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (category_id) REFERENCES categories(id)
        );
        CREATE TABLE IF NOT EXISTS cart (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            quantity   INTEGER NOT NULL DEFAULT 1,
            added_at   TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, product_id),
            FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS wishlist (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            added_at   TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, product_id),
            FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS addresses (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            name       TEXT NOT NULL,
            phone      TEXT NOT NULL,
            line1      TEXT NOT NULL,
            line2      TEXT,
            city       TEXT NOT NULL,
            state      TEXT NOT NULL,
            pincode    TEXT NOT NULL,
            country    TEXT NOT NULL DEFAULT 'India',
            is_default INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS orders (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id         INTEGER NOT NULL,
            address_id      INTEGER NOT NULL,
            total_amount    REAL NOT NULL,
            discount        REAL NOT NULL DEFAULT 0,
            tax             REAL NOT NULL DEFAULT 0,
            shipping_charge REAL NOT NULL DEFAULT 0,
            status          TEXT NOT NULL DEFAULT 'pending',
            payment_method  TEXT NOT NULL DEFAULT 'cod',
            payment_status  TEXT NOT NULL DEFAULT 'pending',
            notes           TEXT,
            created_at      TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id)    REFERENCES users(id)     ON DELETE RESTRICT,
            FOREIGN KEY (address_id) REFERENCES addresses(id) ON DELETE RESTRICT
        );
        CREATE TABLE IF NOT EXISTS order_items (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id      INTEGER NOT NULL,
            product_id    INTEGER NOT NULL,
            quantity      INTEGER NOT NULL,
            unit_price    REAL NOT NULL,
            product_name  TEXT NOT NULL,
            product_image TEXT,
            FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
        );
        CREATE TABLE IF NOT EXISTS reviews (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            order_id   INTEGER NOT NULL,
            rating     INTEGER NOT NULL,
            title      TEXT,
            body       TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, product_id, order_id),
            FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
            FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS order_tracking (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id   INTEGER NOT NULL,
            status     TEXT NOT NULL,
            description TEXT,
            location   TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
        CREATE INDEX IF NOT EXISTS idx_cart_user ON cart(user_id);
        CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
        CREATE INDEX IF NOT EXISTS idx_order_items ON order_items(order_id);
        CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);
    `);
    ok('Tables created');

    // ── Triggers (run separately — sql.js exec handles multi-statement) ─
    try {
        db.run(`CREATE TRIGGER IF NOT EXISTS trg_rating_insert
            AFTER INSERT ON reviews BEGIN
                UPDATE products SET
                    rating       = (SELECT AVG(rating) FROM reviews WHERE product_id = NEW.product_id),
                    review_count = (SELECT COUNT(*)    FROM reviews WHERE product_id = NEW.product_id)
                WHERE id = NEW.product_id;
            END`);
        db.run(`CREATE TRIGGER IF NOT EXISTS trg_rating_delete
            AFTER DELETE ON reviews BEGIN
                UPDATE products SET
                    rating       = COALESCE((SELECT AVG(rating) FROM reviews WHERE product_id = OLD.product_id), 0),
                    review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = OLD.product_id)
                WHERE id = OLD.product_id;
            END`);
        ok('Triggers created');
    } catch(e) { /* already exist */ }

    // ── Seed categories ───────────────────────────────────────────────────
    const catCount = db.exec('SELECT COUNT(*) AS c FROM categories')[0]?.values[0]?.[0] || 0;
    if (catCount === 0) {
        const cats = [
            ['Electronics',    'electronics',  'Gadgets, devices & accessories'],
            ['Clothing',       'clothing',     'Men, women & kids apparel'],
            ['Books',          'books',        'Fiction, non-fiction & textbooks'],
            ['Home & Kitchen', 'home-kitchen', 'Furniture, appliances & decor'],
            ['Sports',         'sports',       'Equipment & activewear'],
            ['Beauty',         'beauty',       'Skincare, haircare & cosmetics'],
        ];
        cats.forEach(([n,s,d]) => db.run('INSERT INTO categories (name,slug,description) VALUES (?,?,?)', [n,s,d]));
        ok('Categories seeded (6)');
    }

    // ── Seed products ─────────────────────────────────────────────────────
    const prodCount = db.exec('SELECT COUNT(*) AS c FROM products')[0]?.values[0]?.[0] || 0;
    if (prodCount === 0) {
        const ins = 'INSERT INTO products (name,description,price,original_price,category_id,stock,brand,rating,review_count,is_featured) VALUES (?,?,?,?,?,?,?,?,?,?)';
        const prods = [
            ['iPhone 15 Pro',        'Apple iPhone 15 Pro with A17 Pro chip, titanium design, 48MP camera', 129999, 139999, 1, 50, 'Apple',      4.8, 1240, 1],
            ['Samsung Galaxy S24',   'Samsung flagship with 200MP camera and AI features',                  119999, 124999, 1, 30, 'Samsung',    4.7,  890, 1],
            ['Sony WH-1000XM5',      'Industry-leading noise cancelling wireless headphones',                29990,  34990, 1, 75, 'Sony',       4.9,  560, 1],
            ['MacBook Air M3',       'Apple MacBook Air with M3 chip, 18-hour battery life',               114900, 119900, 1, 20, 'Apple',      4.8,  340, 1],
            ['Nike Air Max 270',     'Comfortable running shoes with Max Air cushioning unit',               8999,  12000, 5,200, 'Nike',       4.5,  560, 0],
            ['Adidas Ultraboost 23', 'Premium running shoes with responsive Boost cushioning',             12999,  16000, 5,150, 'Adidas',     4.6,  430, 0],
            ['The Alchemist',        'Bestselling novel by Paulo Coelho',                                     299,    399, 3,500, 'HarperOne',  4.9, 3400, 0],
            ['Atomic Habits',        'Tiny Changes, Remarkable Results by James Clear',                       449,    599, 3,400, 'Penguin',    4.8, 2100, 1],
            ['Instant Pot Duo',      '7-in-1 Electric Pressure Cooker, Slow Cooker, Rice Cooker',           7499,   9999, 4, 80, 'Instant Pot',4.6,  720, 1],
            ["Men's Classic T-Shirt",'Premium cotton round-neck t-shirt',                                     599,    999, 2,300, 'WearWell',   4.2,  210, 0],
            ['Yoga Mat Premium',     'Non-slip 6mm thick yoga mat with carrying strap',                      1299,   1999, 5,120, 'FitLife',    4.4,  380, 0],
            ['Face Moisturizer SPF', 'Daily hydrating moisturizer with SPF 30 sun protection',                799,   1100, 6,200, 'GlowUp',     4.3,  290, 0],
        ];
        prods.forEach(p => db.run(ins, p));
        ok('Products seeded (12)');
    }

    // ── Admin user ────────────────────────────────────────────────────────
    const adminRow = db.exec("SELECT id FROM users WHERE email='admin@shopease.com'");
    if (!adminRow.length || !adminRow[0].values.length) {
        const bcrypt = require(path.join(BACKEND, 'node_modules', 'bcryptjs'));
        const hash   = bcrypt.hashSync('Admin@123', 10);
        db.run('INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)',
            ['Admin', 'admin@shopease.com', hash, 'admin']);
        ok('Admin created → admin@shopease.com / Admin@123');
    } else {
        ok('Admin already exists');
    }

    save();
    ok('Database saved → database/shopease.db');
}

// ── Main ───────────────────────────────────────────────────────────────────
async function main() {
    console.log('\n\x1b[1m\x1b[36m');
    console.log('  ╔══════════════════════════════════════════╗');
    console.log('  ║   ShopEase — Automated Setup              ║');
    console.log('  ║   sql.js edition (no build tools needed)  ║');
    console.log('  ╚══════════════════════════════════════════╝');
    console.log('\x1b[0m');
    line();

    try {
        log('Step 1/4 — Writing .env config...');
        writeEnv();
        line();

        log('Step 2/4 — Installing npm packages...');
        installDeps();
        line();

        log('Step 3/4 — Creating database...');
        await setupDatabase();
        line();

        log('Step 4/4 — Creating uploads folder...');
        fs.mkdirSync(path.join(BACKEND, 'uploads'), { recursive: true });
        ok('Uploads folder ready');
        line();

        console.log('\n\x1b[1m\x1b[32m  ✅  SETUP COMPLETE!\x1b[0m\n');
        console.log('\x1b[33m  HOW TO START:\x1b[0m');
        console.log('  \x1b[36mnpm start\x1b[0m');
        console.log('');
        console.log('\x1b[33m  Open browser:\x1b[0m  http://localhost:5173');
        console.log('\x1b[33m  Admin login: \x1b[0m  admin@shopease.com  /  Admin@123');
        console.log('');
    } catch(e) {
        console.error('\x1b[31m[ERROR]\x1b[0m ' + e.message);
        console.error(e.stack);
        process.exit(1);
    }
}

main();
