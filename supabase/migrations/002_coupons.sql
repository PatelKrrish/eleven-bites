-- Migration 002: Coupons and Coupon Redemptions

create type public.coupon_discount_type as enum ('percentage', 'fixed');

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  discount_type public.coupon_discount_type not null,
  discount_value numeric not null check (discount_value > 0),
  max_discount numeric check (max_discount is null or max_discount >= 0),
  min_order_value numeric not null default 0 check (min_order_value >= 0),
  total_usage_limit integer check (total_usage_limit is null or total_usage_limit > 0),
  first_n_users_limit integer check (first_n_users_limit is null or first_n_users_limit > 0),
  per_customer_limit integer check (per_customer_limit is null or per_customer_limit > 0),
  start_date timestamptz,
  expiry_date timestamptz,
  active boolean not null default true,
  success_message text,
  failure_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  coupon_code text not null,
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_phone text,
  discount_amount numeric not null check (discount_amount >= 0),
  created_at timestamptz not null default now()
);

-- Alter orders table to store applied coupon info
alter table public.orders 
  add column if not exists subtotal integer check (subtotal is null or subtotal >= 0),
  add column if not exists discount_total integer not null default 0 check (discount_total >= 0),
  add column if not exists coupon_code text;

-- Enable RLS
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;

-- Policies for coupons
create policy "public can read active coupons" on public.coupons for select using (true);
create policy "active staff can manage coupons" on public.coupons for all to authenticated using (public.is_active_staff()) with check (public.is_active_staff());

-- Policies for redemptions
create policy "public can insert redemptions on checkout" on public.coupon_redemptions for insert with check (true);
create policy "active staff can read redemptions" on public.coupon_redemptions for select to authenticated using (public.is_active_staff());

-- Indexes
create index if not exists idx_coupons_code on public.coupons(code);
create index if not exists idx_coupon_redemptions_coupon_id on public.coupon_redemptions(coupon_id);
create index if not exists idx_coupon_redemptions_customer_phone on public.coupon_redemptions(customer_phone);
create index if not exists idx_coupon_redemptions_order_id on public.coupon_redemptions(order_id);
