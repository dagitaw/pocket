# Pocket

A simple monthly money tracker: what you earn, the bills you pay every month, and what you spend, in US dollars and Ethiopian Birr. Plain HTML/CSS/JS (no build step, no npm dependencies), accounts and data in Supabase, hosted on Vercel.

## What it does
- **Accounts**: sign up / sign in with email and password, forgot password, sign out. Each account only sees its own data.
- **Home (one page per month)**: what's left this month (income − bills − spending) with the amount in the other currency; monthly income you tick when it arrives plus one-time income; monthly bills you tick when paid; spending with a monthly budget and a category pie chart.
- **Settings** (gear): main currency (USD or Birr, set from your location when the account is made), Birr rate, monthly spending budget, spending categories, account.

## Run locally
`python3 -m http.server 8000` then open http://localhost:8000

## Deploy
Vercel project `pocket`, auto-deploys on every push to `main`. Live: https://pocket-flame-nine.vercel.app

## Database
Supabase project **Pocket** (`caixinoemxmoeudpqsuc`, eu-central-1), shared with the Sign School app. Schema: `supabase/schema.sql`.
