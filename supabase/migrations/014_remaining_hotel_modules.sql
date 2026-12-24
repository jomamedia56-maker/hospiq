-- HOSPIQ migration 014: remaining hotel modules
-- Run after migrations 001-013. Writes are Worker-only; browser writes stay revoked.

create table if not exists public.inventory_items (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 item_name text not null check(char_length(trim(item_name)) between 2 and 150), category text not null default 'General',
 unit text not null default 'Units', quantity numeric(14,3) not null default 0 check(quantity>=0),
 minimum_quantity numeric(14,3) not null default 0 check(minimum_quantity>=0), unit_cost numeric(14,2) not null default 0 check(unit_cost>=0),
 supplier text, description text, created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(hotel_id,id)
);
create index if not exists inventory_items_hotel_idx on public.inventory_items(hotel_id,item_name);

create table if not exists public.inventory_movements (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 item_id uuid not null, movement_type text not null check(movement_type in ('in','out','adjustment')),
 quantity numeric(14,3) not null check(quantity>0), reason text not null check(char_length(trim(reason)) between 3 and 500),
 created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
 foreign key(hotel_id,item_id) references public.inventory_items(hotel_id,id) on delete restrict
);
create index if not exists inventory_movements_hotel_date_idx on public.inventory_movements(hotel_id,created_at desc);

create table if not exists public.maintenance_tasks (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 title text not null check(char_length(trim(title)) between 3 and 180), location text, category text not null default 'General',
 priority text not null default 'Medium' check(priority in ('Low','Medium','High','Urgent')),
 status text not null default 'Pending' check(status in ('Pending','In Progress','Completed','Cancelled')),
 technician text, due_date date, description text, created_by uuid references auth.users(id) on delete set null,
 completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(hotel_id,id)
);
create index if not exists maintenance_tasks_hotel_status_idx on public.maintenance_tasks(hotel_id,status,created_at desc);

create table if not exists public.restaurant_menu_items (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 name text not null check(char_length(trim(name)) between 2 and 150), category text not null default 'General',
 description text, price numeric(14,2) not null check(price>=0), is_available boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(hotel_id,id)
);
create index if not exists restaurant_menu_hotel_idx on public.restaurant_menu_items(hotel_id,category,name);

create table if not exists public.restaurant_orders (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 order_reference text not null, guest_name text not null check(char_length(trim(guest_name)) between 2 and 150),
 room_number text, status text not null default 'Pending' check(status in ('Pending','Preparing','Ready','Served','Cancelled')),
 payment_status text not null default 'Unpaid' check(payment_status in ('Unpaid','Paid')),
 payment_method text check(payment_method in ('Cash','POS','Bank Transfer','Room Charge')),
 subtotal numeric(14,2) not null default 0 check(subtotal>=0), notes text,
 created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(hotel_id,id), unique(hotel_id,order_reference)
);
create index if not exists restaurant_orders_hotel_date_idx on public.restaurant_orders(hotel_id,created_at desc);

create table if not exists public.restaurant_order_items (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null, order_id uuid not null, menu_item_id uuid,
 item_name text not null, unit_price numeric(14,2) not null check(unit_price>=0), quantity integer not null check(quantity>0),
 line_total numeric(14,2) not null check(line_total>=0),
 foreign key(hotel_id,order_id) references public.restaurant_orders(hotel_id,id) on delete restrict,
 foreign key(hotel_id,menu_item_id) references public.restaurant_menu_items(hotel_id,id) on delete restrict
);
create index if not exists restaurant_order_items_order_idx on public.restaurant_order_items(hotel_id,order_id);

create table if not exists public.hotel_settings (
 hotel_id uuid primary key references public.hotels(id) on delete restrict,
 profile jsonb not null default '{}'::jsonb check(jsonb_typeof(profile)='object'),
 preferences jsonb not null default '{"checkIn":"14:00","checkOut":"12:00","currency":"NGN","timezone":"Africa/Lagos","dateFormat":"DD/MM/YYYY","language":"English"}'::jsonb check(jsonb_typeof(preferences)='object'),
 notification_preferences jsonb not null default '{"booking":true,"payments":true,"housekeeping":true,"staff":false,"system":true,"marketing":false}'::jsonb check(jsonb_typeof(notification_preferences)='object'),
 security_preferences jsonb not null default '{"loginAlerts":true,"sessionReminder":true}'::jsonb check(jsonb_typeof(security_preferences)='object'),
 updated_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.hotel_notifications (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 recipient_user_id uuid references auth.users(id) on delete cascade, notification_type text not null default 'system',
 title text not null check(char_length(trim(title)) between 2 and 180), message text not null check(char_length(trim(message)) between 1 and 2000),
 is_read boolean not null default false, created_at timestamptz not null default now(), unique(hotel_id,id)
);
create index if not exists hotel_notifications_recipient_idx on public.hotel_notifications(hotel_id,recipient_user_id,created_at desc);

create table if not exists public.hotel_custom_roles (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.hotels(id) on delete restrict,
 role_name text not null check(char_length(trim(role_name)) between 2 and 80), description text,
 permissions jsonb not null default '[]'::jsonb check(jsonb_typeof(permissions)='array'), is_system boolean not null default false,
 created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(hotel_id,id), unique(hotel_id,role_name)
);

-- Updated-at triggers, safe to re-run.
do $$ declare t text; begin
 foreach t in array array['inventory_items','maintenance_tasks','restaurant_menu_items','restaurant_orders','hotel_settings','hotel_custom_roles'] loop
  execute format('drop trigger if exists %I_updated_at on public.%I',t,t);
  execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
 end loop;
end $$;

-- Enable RLS and grant read-only access to authenticated members.
do $$ declare t text; begin
 foreach t in array array['inventory_items','inventory_movements','maintenance_tasks','restaurant_menu_items','restaurant_orders','restaurant_order_items','hotel_settings','hotel_notifications','hotel_custom_roles'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('revoke insert,update,delete,truncate on public.%I from anon,authenticated',t);
 end loop;
end $$;

create policy "Active members can view inventory items" on public.inventory_items for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Active members can view inventory movements" on public.inventory_movements for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Active members can view maintenance tasks" on public.maintenance_tasks for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Active members can view restaurant menu" on public.restaurant_menu_items for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Active members can view restaurant orders" on public.restaurant_orders for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Active members can view restaurant order items" on public.restaurant_order_items for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Active members can view hotel settings" on public.hotel_settings for select to authenticated using(public.is_hotel_member(hotel_id));
create policy "Recipients can view hotel notifications" on public.hotel_notifications for select to authenticated using(public.is_hotel_member(hotel_id) and (recipient_user_id is null or recipient_user_id=(select auth.uid())));
create policy "Managers can view custom hotel roles" on public.hotel_custom_roles for select to authenticated using(public.has_hotel_role(hotel_id,array['owner','manager']::text[]));

-- End migration 014.
