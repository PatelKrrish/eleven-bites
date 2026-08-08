create extension if not exists pgcrypto;

create type public.staff_role as enum ('owner', 'staff');
create type public.order_status as enum ('new', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled');
create type public.payment_method as enum ('cash', 'upi');
create type public.payment_status as enum ('pending', 'paid');

create table public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.staff_role not null default 'staff',
  active boolean not null default true,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  tracking_token uuid not null default gen_random_uuid() unique,
  order_number text not null unique,
  customer_name text not null,
  phone text not null,
  status public.order_status not null default 'new',
  payment_method public.payment_method not null,
  payment_status public.payment_status not null default 'pending',
  source text not null check (source in ('online', 'counter')),
  note text,
  total integer not null check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id text not null,
  item_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer generated always as (unit_price * quantity) stored
);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status public.order_status not null,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now()
);

alter table public.staff_profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

create function public.is_active_staff() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_profiles where id = auth.uid() and active); $$;

create policy "staff can read own profile" on public.staff_profiles for select to authenticated using (id = auth.uid());
create policy "active staff can read orders" on public.orders for select to authenticated using (public.is_active_staff());
create policy "active staff can create counter orders" on public.orders for insert to authenticated with check (public.is_active_staff() and source = 'counter');
create policy "active staff can update orders" on public.orders for update to authenticated using (public.is_active_staff()) with check (public.is_active_staff());
create policy "active staff can read items" on public.order_items for select to authenticated using (public.is_active_staff());
create policy "active staff can create items" on public.order_items for insert to authenticated with check (public.is_active_staff());
create policy "active staff can read history" on public.order_status_history for select to authenticated using (public.is_active_staff());
create policy "active staff can add history" on public.order_status_history for insert to authenticated with check (public.is_active_staff());

revoke all on public.orders, public.order_items, public.order_status_history from anon;
grant select, insert, update on public.orders to authenticated;
grant select, insert on public.order_items, public.order_status_history to authenticated;
grant select, insert on public.staff_profiles to authenticated;

create policy "staff can insert own profile" on public.staff_profiles for insert to authenticated with check (id = auth.uid());

-- Automatically create staff profiles when user registers
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.staff_profiles (id, role, active, display_name)
  values (
    new.id,
    'staff',
    true,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$ language plpgsql security definer set search_path = '';

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Indexes for performance & query optimization
create index if not exists idx_orders_phone on public.orders(phone);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_order_status_history_order_id on public.order_status_history(order_id);

-- After creating a staff user in Supabase Authentication, grant access with:
-- insert into public.staff_profiles (id, role, display_name)
-- values ('AUTH-USER-UUID', 'owner', 'Café Owner');
