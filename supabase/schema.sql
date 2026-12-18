-- Pocket schema (Supabase project "Pocket", ref caixinoemxmoeudpqsuc). Migration: fresh_pocket_with_accounts (2026-12-18).
-- Every row belongs to one account (Supabase Auth). RLS policy "own rows": authenticated users read/write only user_id = auth.uid();
-- the anon role has no access. Old pre-2026-12-18 data lives in the private `backup` schema (old_*_20261218 and *_20261207).
-- The project also hosts the owner's Sign School app (table sign_school_progress) - don't touch it.
create table profiles (user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  main_currency text not null default 'USD' check (main_currency in ('USD','ETB')),
  birr_rate numeric not null default 155 check (birr_rate > 0),          -- ETB per 1 USD
  budget numeric,                                                         -- monthly spending budget, main currency
  created_at timestamptz not null default now());
create table categories (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, icon text not null default '•', created_at timestamptz not null default now());
create table recurring (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('bill','income')), name text not null, amount numeric not null check (amount >= 0),
  currency text not null default 'USD' check (currency in ('USD','ETB')), day int not null default 1 check (day between 1 and 31),
  start_month text not null,                                              -- 'YYYY-MM': shows from this month on
  created_at timestamptz not null default now());
create table recurring_done (recurring_id uuid not null references recurring on delete cascade, month text not null,   -- ticked for that month
  user_id uuid not null default auth.uid() references auth.users on delete cascade, primary key (recurring_id, month));
create table entries (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('spend','income')), amount numeric not null check (amount >= 0),
  currency text not null default 'USD' check (currency in ('USD','ETB')), category_id uuid references categories on delete set null,
  date date not null default current_date, note text not null default '', created_at timestamptz not null default now());
