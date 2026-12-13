# Hisab (হিসাব)

Bilingual (**Bangla & English**) Mess, Daily Meal, Bazar & Basa Vara management web application with an Excel-sheet-style interface, password-protected rooms, reusable calculation templates, WhatsApp bazar sharing, and Supabase support.

## Quick Start (Local SQLite)

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000 in your browser.

## Supabase Setup (Multi-Project Safe)

1. Run `supabase/schema.sql` in your Supabase **SQL Editor**. All tables, indexes, policies, and RPC functions are strictly prefixed with `hisab_` so they will not collide with other projects sharing the same database.
2. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Run `npm run dev:client` or `npm run build`.
