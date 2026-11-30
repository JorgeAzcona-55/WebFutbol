# Teams web

Next.js + Supabase app to track teams, matches, results, goals and unavailable players by season.

## Setup

1. Create a Supabase project, then run `supabase/schema.sql`, `supabase/standings.sql` and the import files (`import_26_27.sql`, `import_old_seasons.sql`) in the SQL Editor.
2. Copy `.env.local.example` to `.env.local` and fill `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
3. Run `npm install` and `npm run dev`, then open http://localhost:3000.

`tools/excel_to_sql.py` regenerates the import SQL from the Excel workbooks (needs `openpyxl`).
