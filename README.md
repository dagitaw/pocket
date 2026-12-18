# Pocket

A simple monthly money tracker: what you earn, the bills you pay every month, and what you spend, in US dollars and Ethiopian Birr. Plain HTML/CSS/JS (no build step, no npm dependencies), accounts and data in Supabase, hosted on Vercel.

## What it does
- **Accounts**: sign up / sign in with email and password, forgot password, sign out. Each account only sees its own data.
- **Home (one page per month)**: what's left this month (income − bills − spending) with a split bar and the amount in the other currency; a board with Income (monthly items you tick when they arrive, plus one-time income), Bills (tick the date when paid) and Spending (budget, category ring and bars); a quick-add bar for spending.
- **Settings** (gear): main currency (USD or Birr, set from your location when the account is made), Birr rate, monthly spending budget, spending categories, account.

## Run locally
`python3 -m http.server 8000` then open http://localhost:8000

## Deploy
Vercel project `pocket`, auto-deploys on every push to `main`. Live: https://pocket-flame-nine.vercel.app

## Database
Supabase project **Pocket** (`caixinoemxmoeudpqsuc`, eu-central-1), shared with the Sign School app. Schema: `supabase/schema.sql`.
