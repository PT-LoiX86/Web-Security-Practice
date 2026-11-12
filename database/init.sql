-- ============================================================
--  SQL Injection Demo – Database Schema & Seed Data
--  File: database/init.sql
-- ============================================================

-- Drop & recreate database objects for clean slate
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS users;

-- ----------------------------------------------------------------
-- Table: users
-- Mô phỏng bảng người dùng thực tế với vai trò admin / user
-- ----------------------------------------------------------------
CREATE TABLE users (
    id       SERIAL PRIMARY KEY,
    username VARCHAR(50)  NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,       -- Plain-text để demo rõ ràng (KHÔNG dùng production!)
    role     VARCHAR(20)  NOT NULL DEFAULT 'user',
    email    VARCHAR(100) NOT NULL,
    created_at TIMESTAMP  NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------
-- Table: orders  (dữ liệu nhạy cảm mô phỏng)
-- Kẻ tấn công có thể dump bảng này qua UNION-based SQLi
-- ----------------------------------------------------------------
CREATE TABLE orders (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id),
    product    VARCHAR(100) NOT NULL,
    amount     NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------
-- Seed Data – Users
-- ----------------------------------------------------------------
INSERT INTO users (username, password, role, email) VALUES
    ('admin',   'Admin@12345',  'admin', 'admin@company.com'),
    ('alice',   'Alice!pass1',  'user',  'alice@example.com'),
    ('bob',     'B0bSecure#2',  'user',  'bob@example.com'),
    ('charlie', 'Charlie$321',  'user',  'charlie@example.com');

-- ----------------------------------------------------------------
-- Seed Data – Orders (sensitive business data)
-- ----------------------------------------------------------------
INSERT INTO orders (user_id, product, amount) VALUES
    (1, 'Enterprise License',  9999.00),
    (2, 'Standard Plan',        299.00),
    (3, 'Basic Plan',            99.00),
    (4, 'Standard Plan',        299.00);

-- ----------------------------------------------------------------
-- Verification query
-- ----------------------------------------------------------------
SELECT 'Database initialized successfully!' AS status;
SELECT id, username, role, email FROM users;

