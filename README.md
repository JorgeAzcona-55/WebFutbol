# Teams web

Next.js + Supabase app to track teams, matches, results, goals, unavailable players and the standings of other categories, by season.

## Setup

1. Create a Supabase project and run `supabase/schema.sql` in the SQL Editor. It can be run again at any time: it creates what is missing and upgrades older setups.
2. Run the data files you need, after the schema: `import_26_27.sql`, `update_alevin_calendar.sql`, `update_infantil_calendar.sql`, `import_old_seasons.sql`.
3. Copy `.env.local.example` to `.env.local` and fill `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
4. Run `npm install` and `npm run dev`, then open http://localhost:3000.

`npm run check` (also run before `dev` and `build`) reports any key file that has the content of another one.

`tools/excel_to_sql.py` and `tools/old_seasons_to_sql.py` regenerate the import SQL from the Excel workbooks (they need `openpyxl`).
