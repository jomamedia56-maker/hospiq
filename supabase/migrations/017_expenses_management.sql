
-- =====================================================
-- HOSPIQ MIGRATION 017
-- EXPENSES MANAGEMENT
-- Developed by JOMA'S MEDIA
-- =====================================================

create table if not exists public.hotel_expenses (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  category text not null
    check (category in (
      'Utilities',
      'Staff Salaries',
      'Food & Beverages',
      'Cleaning & Laundry',
      'Maintenance',
      'Repairs',
      'Transportation',
      'Marketing',
      'Supplies',
      'Internet & Communication',
      'Security',
      'Other'
    )),

  amount numeric(14,2) not null
    check (amount > 0),

  expense_date date not null,

  vendor text,

  payment_method text not null
    check (payment_method in (
      'Cash',
      'Bank Transfer',
      'POS',
      'Card',
      'Other'
    )),

  description text not null
    check (char_length(trim(description)) between 2 and 1000),

  created_by uuid not null
    references auth.users(id) on delete restrict,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint hotel_expenses_hotel_id_id_unique
    unique (hotel_id, id)
);

create index if not exists hotel_expenses_hotel_date_idx
on public.hotel_expenses (
  hotel_id,
  expense_date desc
);

create index if not exists hotel_expenses_hotel_category_idx
on public.hotel_expenses (
  hotel_id,
  category
);

create index if not exists hotel_expenses_hotel_created_idx
on public.hotel_expenses (
  hotel_id,
  created_at desc
);

drop trigger if exists hotel_expenses_updated_at
on public.hotel_expenses;

create trigger hotel_expenses_updated_at
before update on public.hotel_expenses
for each row
execute function public.set_updated_at();

alter table public.hotel_expenses
enable row level security;

drop policy if exists hotel_expenses_manager_read
on public.hotel_expenses;

create policy hotel_expenses_manager_read
on public.hotel_expenses
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

revoke all on public.hotel_expenses
from anon, authenticated;

grant select on public.hotel_expenses
to authenticated;

grant all on public.hotel_expenses
to service_role;

-- =====================================================
-- END MIGRATION 017
-- =====================================================
