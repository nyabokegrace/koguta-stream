# Koguta Stream (Koguta Academy KSL ATP Platform)

Monorepo for **Koguta Academy** — Kenya School of Law (KSL) Advocates Training Programme (ATP 100–108) video revision platform.

## Structure

- `api/` — Go + Gin + Neon PostgreSQL backend API
- `web/` — React (JavaScript) + Vite + Tailwind CSS frontend

## Quick Start

### 1. Database Setup (Neon PostgreSQL)
Run the initial migration and KSL ATP 100–108 seed script:
```bash
psql "$DATABASE_URL" -f api/migrations/001_init.sql
```

### 2. Backend (`/api`)
```bash
cd api
cp .env.example .env
# Fill in DATABASE_URL, JWT_SECRET, BUNNY_* (library 633941), and PAYSTACK_* keys
go run ./cmd/api
```

### 3. Frontend (`/web`)
```bash
cd web
cp .env.example .env
npm install
npm run dev
```

### 4. Creating the First Admin Account
Register normally at `/register`, then promote the user in PostgreSQL:
```sql
UPDATE users SET role = 'admin' WHERE LOWER(email) = 'siwolo@kogutaacademy.com';
```
