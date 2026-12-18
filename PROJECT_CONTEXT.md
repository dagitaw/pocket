# PROJECT_CONTEXT — Pocket

**What**: simple monthly money tracker (income, monthly bills, spending + budget). The owner wanted it *simple*: don't add accounts/wallets, transfers, goals, debts or auto-created entries back unless asked.

**Stack**: `index.html` + `styles.css` + `app.js` (ES module, no framework, no npm deps). Supabase REST + Auth via `fetch` (no SDK). Font: Instrument Sans. Vercel static hosting.

**Hosting**: GitHub `dagitaw/pocket` (main) → Vercel project `pocket`, auto-deploys on push. Live: https://pocket-flame-nine.vercel.app

**Supabase**: project `Pocket`, ref `caixinoemxmoeudpqsuc` (free plan: pauses after ~7 days idle; restore it if the site says "Couldn't load your data"). Also hosts the owner's **Sign School** app (`sign_school_progress` table) and its logins: the owner's account (akeabmesfin@gmail.com) is shared by both apps. Old Pocket data is in the private `backup` schema.

**Data model** (`supabase/schema.sql`): `profiles` (main_currency USD/ETB, birr_rate = ETB per 1 USD, budget), `categories`, `recurring` (kind bill/income, day, start_month), `recurring_done` (recurring_id + month = ticked that month), `entries` (kind spend/income, one-time). RLS "own rows" on everything; anon has no access.

**Key rules in code**
- Monthly items never create entries; ticking inserts a `recurring_done` row. (The old app auto-inserted bill transactions, so deleted ones came back.)
- A monthly item shows in every month ≥ its `start_month`.
- Amounts keep their own currency; everything is converted to the main currency at the *current* `birr_rate` (`conv`). No frozen per-entry rates.
- Left this month = monthly income + one-time income − all bills (paid or not) − spending.
- Switching main currency converts the budget; nothing else needs converting.
- New account: main currency from ipapi.co (country ET → ETB, else USD), birr_rate from open.er-api.com, default categories.
- Auth: `auth()` / `token()` (refresh shared via one promise), session in localStorage `pocket.session`; email links return tokens in the URL hash (`readAuthRedirect`, `type=recovery` → new-password screen).
- UI: `V.home` (summary, board via `col()`, `tile()` for monthly items, `line()` for one-time entries, `#quick` form), `V.settings` (#settings); clicks via `data-act` → `actions`; forms in one `<dialog>` via `openForm`.

**Design** (v4, 2026-12-18): dark, black + blue, font Archivo (wide light numbers via font-stretch 125%). Home = big "left this month" number on the black + a split bar (income → bills / spent / left) with three keys; then a 3-column board Income | Bills | Spending (on ≤900px one column at a time via tabs, default Spending). Monthly items are date tiles: the day badge is the tick button (turns blue with ✓). Quick-add bar fixed at the bottom for spending (amount, currency, category). Tokens in `styles.css :root` (bg #05070b, blue #3a78ff, deep #2245b0 bills, sky #8cc2ff left/money in, red #ff6b80 over).

**Testing**: Playwright script (outside repo) with two temporary confirmed test accounts (created in SQL, example.com, deleted after): sign-in errors, mocked sign-up, location → currency, income/bills ticking, delete stays deleted after reload, spending/pie/budget, Birr conversion, main-currency switch, month carry-over, account isolation, anon blocked, sign out.

**Status (2026-12-18)**: v4 live (fresh start, accounts, new board layout).
**Supabase dashboard (owner)**: Authentication → URL Configuration should list https://pocket-flame-nine.vercel.app (Site URL) so confirmation/reset links return here.
