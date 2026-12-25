-- HOSPIQ MIGRATION 017: HOTEL EXPENSES
-- Safe to run in Supabase SQL Editor. This migration is idempotent.
-- Worker-only writes: authenticated browser roles receive no write privileges.

create extension if not exists pgcrypto;

create table if not exists public.hotel_expenses (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete restrict,
  title text not null,
  category text not null,
  description text,
  amount numeric(14,2) not null,
  payment_method text not null,
  expense_date date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Repair a partially-created table safely, if an earlier attempt left one behind.
alter table public.hotel_expenses
  add column if not exists hotel_id uuid,
  add column if not exists title text,
  add column if not exists category text,
  add column if not exists description text,
  add column if not exists amount numeric(14,2),
  add column if not exists payment_method text,
  add column if not exists expense_date date,
  add column if not exists created_by uuid,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Add constraints only when absent. Names are explicit for safe re-runs.
do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.hotel_expenses'::regclass and conname='hotel_expenses_hotel_id_fkey') then
    alter table public.hotel_expenses add constraint hotel_expenses_hotel_id_fkey
      foreign key (hotel_id) references public.hotels(id) on delete restrict not valid;
    alter table public.hotel_expenses validate constraint hotel_expenses_hotel_id_fkey;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.hotel_expenses'::regclass and conname='hotel_expenses_created_by_fkey') then
    alter table public.hotel_expenses add constraint hotel_expenses_created_by_fkey
      foreign key (created_by) references auth.users(id) on delete set null not valid;
    alter table public.hotel_expenses validate constraint hotel_expenses_created_by_fkey;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.hotel_expenses'::regclass and conname='hotel_expenses_title_length_check') then
    alter table public.hotel_expenses add constraint hotel_expenses_title_length_check
      check (char_length(btrim(title)) between 2 and 180) not valid;
    alter table public.hotel_expenses validate constraint hotel_expenses_title_length_check;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.hotel_expenses'::regclass and conname='hotel_expenses_category_check') then
    alter table public.hotel_expenses add constraint hotel_expenses_category_check
      check (category in ('Utilities','Staff Salaries','Food & Beverages','Cleaning & Laundry','Maintenance','Repairs','Transportation','Marketing','Supplies','Internet & Communication','Security','Other')) not valid;
    alter table public.hotel_expenses validate constraint hotel_expenses_category_check;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.hotel_expenses'::regclass and conname='hotel_expenses_amount_check') then
    alter table public.hotel_expenses add constraint hotel_expenses_amount_check
      check (amount > 0) not valid;
    alter table public.hotel_expenses validate constraint hotel_expenses_amount_check;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.hotel_expenses'::regclass and conname='hotel_expenses_payment_method_check') then
    alter table public.hotel_expenses add constraint hotel_expenses_payment_method_check
      check (payment_method in ('Cash','Bank Transfer','POS','Card','Other')) not valid;
    alter table public.hotel_expenses validate constraint hotel_expenses_payment_method_check;
  end if;
end
$migration$;

create index if not exists hotel_expenses_hotel_date_idx
  on public.hotel_expenses (hotel_id, expense_date desc, created_at desc);
create index if not exists hotel_expenses_hotel_category_idx
  on public.hotel_expenses (hotel_id, category);

alter table public.hotel_expenses enable row level security;
revoke all on public.hotel_expenses from anon, authenticated;
grant select on public.hotel_expenses to authenticated;

-- No client-side policies are added. The HOSPIQ Worker uses the service-role
-- key only after verifying identity, hotel membership, role and licence rules.
