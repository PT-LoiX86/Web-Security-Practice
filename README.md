# 🔐 SQL Injection Demo Project
> **ExpressJS + PostgreSQL + React (Vite)**  
> Bài tập lớn: Minh họa lỗ hổng SQL Injection – Vulnerable vs Secured

---

## 📁 Project Structure

```
sqli-demo/
├── database/
│   └── init.sql            ← Schema + seed data
├── backend/
│   ├── server.js           ← Entry point Express
│   ├── db.js               ← PostgreSQL pool
│   ├── .env.example        ← Mẫu biến môi trường
│   ├── package.json
│   └── routes/
│       ├── vulnerable.js   ← ❌ SQLi endpoints (string concat)
│       └── secured.js      ← ✅ Safe endpoints (parameterized)
└── frontend/               ← React (Vite) UI
```

---

## ⚡ Quick Start (3 bước)

### Bước 1 – Khởi tạo Database

```bash
# Tạo database trong PostgreSQL
psql -U postgres -c "CREATE DATABASE sqli_demo;"

# Chạy schema + seed data
psql -U postgres -d sqli_demo -f database/init.sql
```

### Bước 2 – Chạy Backend

```bash
cd backend

# Copy và điền thông tin DB
copy .env.example .env
# Chỉnh sửa .env: DB_PASSWORD=mật_khẩu_postgres_của_bạn

npm start
# → Server tại http://localhost:4000
```

### Bước 3 – Chạy Frontend

```bash
cd frontend
npm run dev
# → UI tại http://localhost:5173
```

---

## 🎯 API Endpoints

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| POST | `/api/vulnerable/login` | ❌ SQLi – String Concatenation |
| GET  | `/api/vulnerable/users?search=` | ❌ SQLi – UNION-based |
| POST | `/api/secured/login` | ✅ Parameterized Query |
| GET  | `/api/secured/users?search=` | ✅ Parameterized LIKE |
| GET  | `/health` | Health check |

---

## ⚡ Test nhanh với cURL

```bash
# Normal login
curl -X POST http://localhost:4000/api/vulnerable/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"alice\",\"password\":\"Alice!pass1\"}"

# SQLi Attack – Bypass admin login (Vulnerable)
curl -X POST http://localhost:4000/api/vulnerable/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin' --\",\"password\":\"anything\"}"

# Same payload on Secured – Should FAIL
curl -X POST http://localhost:4000/api/secured/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin' --\",\"password\":\"anything\"}"
```

---

## 👥 Sample Accounts

| Username | Password | Role |
|----------|----------|------|
| admin | Admin@12345 | admin |
| alice | Alice!pass1 | user |
| bob   | B0bSecure#2 | user |
| charlie | Charlie$321 | user |

