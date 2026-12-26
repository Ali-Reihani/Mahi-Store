begin;

do $$ begin
  create type public.app_role as enum ('customer', 'staff', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.user_language as enum ('fa', 'en', 'tr');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.product_gender as enum ('women', 'men', 'kids', 'unisex');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.product_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null;
end $$;

drop trigger if exists orders_record_status on public.orders;

do $$ begin
  create type public.order_status as enum (
    'pending_review', 'approved', 'purchased', 'shipped', 'delivered', 'rejected', 'cancelled',
    'awaiting_payment', 'slip_uploaded', 'registered', 'slip_rejected', 'shipped_from_turkey', 'in_iran'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.payment_status as enum ('unpaid', 'paid', 'failed', 'refunded');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.coupon_type as enum ('percent', 'fixed');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.service_fee_model as enum ('percent', 'fixed', 'mixed');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.shipping_model as enum ('fixed', 'free_threshold', 'weight_based');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.notification_channel as enum ('email', 'sms');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.notification_status as enum ('pending', 'sent', 'failed');
exception when duplicate_object then null;
end $$;

create or replace function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = p_role
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_role('admin');
$$;

create or replace function public.is_admin_or_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_role('admin') or public.has_role('staff');
$$;

alter table public.user_roles
  drop constraint if exists user_roles_role_check;
alter table public.user_roles
  add constraint user_roles_role_check check (role in ('customer', 'staff', 'admin'));

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  email text,
  language public.user_language not null default 'fa',
  is_blocked boolean not null default false,
  blocked_at timestamptz,
  blocked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.profiles (id, full_name, phone, email)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), ''),
  nullif(u.phone, ''),
  nullif(u.email, '')
from auth.users u
on conflict (id) do update set
  phone = excluded.phone,
  email = excluded.email;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, phone, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), ''),
    nullif(new.phone, ''),
    nullif(new.email, '')
  )
  on conflict (id) do update set
    phone = excluded.phone,
    email = excluded.email;

  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

alter table public.brands add column if not exists id uuid default gen_random_uuid();
alter table public.brands add column if not exists logo_url text;
alter table public.brands add column if not exists is_active boolean not null default true;
alter table public.brands add column if not exists created_at timestamptz not null default now();
alter table public.brands alter column id set not null;
alter table public.brands add constraint brands_slug_key unique (slug);
alter table public.products drop constraint if exists products_brand_slug_fkey;
alter table public.brands drop constraint brands_pkey;
alter table public.brands add constraint brands_pkey primary key (id);
alter table public.products
  add constraint products_brand_slug_fkey foreign key (brand_slug) references public.brands(slug);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name_fa text not null,
  name_en text not null,
  slug text not null unique,
  parent_id uuid references public.categories(id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.categories (name_fa, name_en, slug, sort_order) values
  ('زنانه', 'Women', 'women', 10),
  ('مردانه', 'Men', 'men', 20),
  ('کفش', 'Shoes', 'shoes', 30),
  ('کیف', 'Bags', 'bags', 40),
  ('اکسسوری', 'Accessories', 'accessories', 50),
  ('کودک', 'Kids', 'kids', 60),
  ('زیبایی', 'Beauty', 'beauty', 70)
on conflict (slug) do nothing;

create table if not exists public.comparison_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.comparison_groups (name, slug)
select distinct product_type, product_type
from public.products
on conflict (slug) do nothing;

alter table public.products add column if not exists id uuid default gen_random_uuid();
alter table public.products add column if not exists brand_id uuid;
alter table public.products add column if not exists category_id uuid;
alter table public.products add column if not exists comparison_group_id uuid;
alter table public.products add column if not exists description_fa text;
alter table public.products add column if not exists description_en text;
alter table public.products add column if not exists compare_at_price_try numeric(12,2) check (compare_at_price_try is null or compare_at_price_try > 0);
alter table public.products add column if not exists gender public.product_gender not null default 'unisex';
alter table public.products add column if not exists source_url text;
alter table public.products add column if not exists status public.product_status not null default 'draft';
alter table public.products add column if not exists is_featured boolean not null default false;
alter table public.products add column if not exists price_verified boolean not null default false;
alter table public.products add column if not exists updated_at timestamptz not null default now();
alter table public.products alter column id set not null;
alter table public.products alter column price_try drop not null;
alter table public.products add constraint products_slug_key unique (slug);
alter table public.product_images drop constraint if exists product_images_product_slug_fkey;
alter table public.order_items drop constraint if exists order_items_product_slug_fkey;
alter table public.products drop constraint products_pkey;
alter table public.products add constraint products_pkey primary key (id);
alter table public.product_images
  add constraint product_images_product_slug_fkey foreign key (product_slug) references public.products(slug) on delete cascade;
alter table public.order_items
  add constraint order_items_product_slug_fkey foreign key (product_slug) references public.products(slug);

-- FIX 1: added "g.slug = p.product_type" so each product gets its own comparison group
update public.products p
set brand_id = b.id,
    category_id = c.id,
    comparison_group_id = g.id,
    gender = case
      when lower(p.category) = 'women' then 'women'::public.product_gender
      when lower(p.category) = 'men' then 'men'::public.product_gender
      when lower(p.category) = 'kids' then 'kids'::public.product_gender
      else 'unisex'::public.product_gender
    end,
    status = 'draft',
    price_verified = false,
    price_try = null,
    active = false
from public.brands b, public.categories c, public.comparison_groups g
where b.slug = p.brand_slug
  and g.slug = p.product_type
  and c.slug = case
    when lower(p.category) = 'women' then 'women'
    when lower(p.category) = 'men' then 'men'
    when lower(p.category) = 'shoes' then 'shoes'
    when lower(p.category) = 'bags' then 'bags'
    when lower(p.category) = 'accessories' then 'accessories'
    when lower(p.category) = 'kids' then 'kids'
    when lower(p.category) = 'beauty' then 'beauty'
    else 'women'
  end;

alter table public.products alter column brand_id set not null;
alter table public.products alter column category_id set not null;
alter table public.products
  add constraint products_brand_id_fkey foreign key (brand_id) references public.brands(id);
alter table public.products
  add constraint products_category_id_fkey foreign key (category_id) references public.categories(id);
alter table public.products
  add constraint products_comparison_group_id_fkey foreign key (comparison_group_id) references public.comparison_groups(id) on delete set null;
alter table public.products
  add constraint products_published_price_check check (
    status <> 'published' or (price_try is not null and price_try > 0 and price_verified)
  );

create or replace function public.sync_legacy_product_active()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.active := new.status = 'published' and new.price_verified;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists products_sync_legacy_active on public.products;
create trigger products_sync_legacy_active
before insert or update of status, price_verified, active on public.products
for each row execute function public.sync_legacy_product_active();

alter table public.product_images add column if not exists product_id uuid;
alter table public.product_images add column if not exists url text;
alter table public.product_images add column if not exists sort_order smallint;
alter table public.product_images add column if not exists is_primary boolean not null default false;
update public.product_images i
set product_id = p.id,
    url = i.public_url,
    sort_order = i.position,
    is_primary = i.position = 0
from public.products p
where p.slug = i.product_slug;
alter table public.product_images
  add constraint product_images_product_id_fkey foreign key (product_id) references public.products(id) on delete cascade;
alter table public.product_images alter column product_id set not null;
alter table public.product_images alter column url set not null;
alter table public.product_images alter column sort_order set not null;
create unique index if not exists product_images_product_sort_order_idx
  on public.product_images(product_id, sort_order);
create unique index if not exists product_images_one_primary_per_product_idx
  on public.product_images(product_id) where is_primary;

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  color_name text not null,
  color_hex text,
  size text not null,
  sku text unique,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0 and reserved_quantity <= stock_quantity),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, color_name, size)
);

create table if not exists public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  try_to_toman numeric(12,2) not null check (try_to_toman > 0),
  effective_at timestamptz not null default now(),
  changed_by uuid references auth.users(id) on delete set null,
  is_current boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists exchange_rates_single_current_idx
  on public.exchange_rates(is_current) where is_current;
insert into public.exchange_rates (try_to_toman, changed_by, is_current)
select try_to_toman, null, true
from public.pricing_settings
where id = true
  and not exists (select 1 from public.exchange_rates where is_current);

create table if not exists public.store_settings (
  id boolean primary key default true check (id),
  service_fee_model public.service_fee_model not null default 'percent',
  service_fee_percent numeric(6,3) not null default 0 check (service_fee_percent >= 0),
  service_fee_fixed_try numeric(12,2) not null default 0 check (service_fee_fixed_try >= 0),
  shipping_model public.shipping_model not null default 'weight_based',
  shipping_fixed_try numeric(12,2) not null default 0 check (shipping_fixed_try >= 0),
  free_shipping_threshold_try numeric(12,2) check (free_shipping_threshold_try >= 0),
  shipping_per_kg_try numeric(12,2) not null default 0 check (shipping_per_kg_try >= 0),
  min_order_try numeric(12,2) not null default 0 check (min_order_try >= 0),
  contact_email text,
  contact_phone text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.store_settings (
  id, service_fee_model, service_fee_percent, shipping_model, shipping_per_kg_try
)
select
  true,
  'percent'::public.service_fee_model,
  service_fee_percent,
  'weight_based'::public.shipping_model,
  shipping_per_kg_try
from public.pricing_settings
where id = true
on conflict (id) do nothing;

create table if not exists public.gateway_settings (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  is_active boolean not null default false,
  public_config jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create unique index if not exists gateway_settings_one_active_idx
  on public.gateway_settings(is_active) where is_active;

create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'converted', 'abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists carts_one_active_per_user_idx
  on public.carts(user_id) where status = 'active';

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 99),
  price_seen_try numeric(12,2) check (price_seen_try >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  province text not null,
  city text not null,
  address_line text not null,
  postal_code text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists addresses_one_default_per_user_idx
  on public.addresses(user_id) where is_default;

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  type public.coupon_type not null,
  value numeric(12,2) not null check (value > 0),
  min_order_try numeric(12,2) not null default 0 check (min_order_try >= 0),
  expires_at timestamptz,
  usage_limit integer check (usage_limit is null or usage_limit >= 0),
  used_count integer not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists legacy_status text;
update public.orders set legacy_status = status where legacy_status is null;

-- FIX 3: policies that depend on orders.status must be dropped before its type changes.
-- The two storage policies are recreated at the end of this file.
drop policy if exists "Customers and admins read order history" on public.order_status_history;
drop policy if exists "Customers upload slips to their orders" on storage.objects;
drop policy if exists "Customers replace rejected slips" on storage.objects;
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders alter column status drop default;
alter table public.orders
  alter column status type public.order_status using status::public.order_status;
alter table public.orders alter column status set default 'pending_review'::public.order_status;
alter table public.orders add column if not exists order_number text;
alter table public.orders add column if not exists user_id uuid;
alter table public.orders add column if not exists address_snapshot jsonb;
alter table public.orders add column if not exists payment_status public.payment_status not null default 'unpaid';
alter table public.orders add column if not exists discount_try numeric(12,2) not null default 0 check (discount_try >= 0);
alter table public.orders add column if not exists exchange_rate_used numeric(12,2);
alter table public.orders add column if not exists coupon_id uuid;
alter table public.orders add column if not exists coupon_code_snapshot text;
alter table public.orders add column if not exists tracking_code text;
alter table public.orders add column if not exists paid_at timestamptz;
alter table public.orders add column if not exists admin_note text;
update public.orders
set order_number = code,
    user_id = customer_id,
    exchange_rate_used = try_to_toman,
    address_snapshot = jsonb_build_object(
      'full_name', full_name,
      'phone', phone,
      'province', province,
      'city', city,
      'postal_code', postal_code,
      'address', address
    ),
    payment_status = case
      when status in ('registered', 'purchased', 'shipped_from_turkey', 'in_iran', 'shipped', 'delivered') then 'paid'::public.payment_status
      else 'unpaid'::public.payment_status
    end;
alter table public.orders alter column order_number set not null;
alter table public.orders alter column user_id set not null;
alter table public.orders alter column address_snapshot set not null;
alter table public.orders alter column exchange_rate_used set not null;
alter table public.orders add constraint orders_order_number_key unique (order_number);
alter table public.orders
  add constraint orders_user_id_fkey foreign key (user_id) references auth.users(id) on delete restrict;

alter table public.order_items rename column unit_price_try to base_unit_price_try;
alter table public.order_items add column product_id uuid;
alter table public.order_items add column variant_id uuid;
alter table public.order_items add column name_fa_snapshot text;
alter table public.order_items add column name_en_snapshot text;
alter table public.order_items add column brand_name_snapshot text;
alter table public.order_items add column image_url_snapshot text;
alter table public.order_items add column color_snapshot text;
alter table public.order_items add column size_snapshot text;
alter table public.order_items add column unit_price_try numeric(12,2);
update public.order_items oi
set product_id = p.id,
    name_fa_snapshot = p.name_fa,
    name_en_snapshot = p.name_en,
    brand_name_snapshot = oi.brand_name,
    image_url_snapshot = (
      select i.url from public.product_images i
      where i.product_id = p.id and i.is_primary
      limit 1
    ),
    color_snapshot = oi.color,
    size_snapshot = oi.size,
    unit_price_try = oi.base_unit_price_try
from public.products p
where p.slug = oi.product_slug;
alter table public.order_items alter column unit_price_try set not null;
alter table public.order_items alter column name_en_snapshot set not null;
alter table public.order_items alter column name_fa_snapshot set not null;
alter table public.order_items alter column brand_name_snapshot set not null;
alter table public.order_items alter column color_snapshot set not null;
alter table public.order_items alter column size_snapshot set not null;
alter table public.order_items
  add constraint order_items_product_id_fkey foreign key (product_id) references public.products(id) on delete set null;
alter table public.order_items
  add constraint order_items_variant_id_fkey foreign key (variant_id) references public.product_variants(id) on delete set null;

alter table public.orders
  add constraint orders_coupon_id_fkey foreign key (coupon_id) references public.coupons(id) on delete set null;

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  order_id uuid not null unique references public.orders(id) on delete restrict,
  discount_try numeric(12,2) not null check (discount_try >= 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, user_id, order_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  gateway text not null,
  amount_toman bigint not null check (amount_toman > 0),
  reference_id text,
  idempotency_key text not null unique,
  status public.payment_status not null default 'unpaid',
  raw_response jsonb,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

alter table public.order_status_history add column if not exists from_status public.order_status;
alter table public.order_status_history add column if not exists to_status public.order_status;
alter table public.order_status_history add column if not exists changed_by uuid references auth.users(id) on delete set null;
alter table public.order_status_history add column if not exists note text;
alter table public.order_status_history add column if not exists created_at timestamptz not null default now();
update public.order_status_history
set from_status = old_status::public.order_status,
    to_status = new_status::public.order_status,
    note = reason,
    created_at = changed_at
where to_status is null;
alter table public.order_status_history alter column to_status set not null;

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  title_fa text,
  title_en text,
  link text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  event text not null,
  channel public.notification_channel not null,
  status public.notification_status not null default 'pending',
  safe_payload jsonb not null default '{}'::jsonb,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  sent_at timestamptz,
  read_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text not null,
  row_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.rate_limit_buckets (
  scope text not null,
  key_hash text not null,
  window_start timestamptz not null,
  request_count integer not null check (request_count >= 0),
  primary key (scope, key_hash, window_start)
);

create or replace function public.set_exchange_rate(p_try_to_toman numeric)
returns public.exchange_rates
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rate public.exchange_rates%rowtype;
  v_old_rate numeric(12,2);
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_try_to_toman is null or p_try_to_toman <= 0 or p_try_to_toman > 100000000 then
    raise exception 'Exchange rate is outside the permitted range';
  end if;

  select try_to_toman into v_old_rate
  from public.exchange_rates
  where is_current
  for update;

  update public.exchange_rates set is_current = false where is_current;
  insert into public.exchange_rates (try_to_toman, changed_by, is_current)
  values (round(p_try_to_toman, 2), auth.uid(), true)
  returning * into v_rate;

  update public.pricing_settings
  set try_to_toman = round(p_try_to_toman)::integer, updated_at = now()
  where id = true;

  insert into public.audit_log (actor_id, action, table_name, row_id, before_data, after_data)
  values (
    auth.uid(),
    'exchange_rate_changed',
    'exchange_rates',
    v_rate.id::text,
    jsonb_build_object('try_to_toman', v_old_rate),
    jsonb_build_object('try_to_toman', v_rate.try_to_toman)
  );
  return v_rate;
end;
$$;
revoke all on function public.set_exchange_rate(numeric) from public, anon;
grant execute on function public.set_exchange_rate(numeric) to authenticated;

create or replace function public.save_store_pricing(
  p_try_to_toman numeric,
  p_service_fee_percent numeric,
  p_service_fee_fixed_try numeric,
  p_shipping_per_kg_try numeric
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current_rate numeric(12,2);
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_try_to_toman is null or p_try_to_toman <= 0 or p_try_to_toman > 100000000
    or p_service_fee_percent is null or p_service_fee_percent < 0 or p_service_fee_percent > 100
    or p_service_fee_fixed_try is null or p_service_fee_fixed_try < 0 or p_service_fee_fixed_try > 10000000
    or p_shipping_per_kg_try is null or p_shipping_per_kg_try < 0 or p_shipping_per_kg_try > 10000000 then
    raise exception 'Pricing values are outside the permitted range';
  end if;

  select try_to_toman into v_current_rate
  from public.exchange_rates where is_current;
  if v_current_rate is distinct from round(p_try_to_toman, 2) then
    perform public.set_exchange_rate(p_try_to_toman);
  end if;

  update public.store_settings
  set service_fee_model = case
        when p_service_fee_fixed_try > 0 and p_service_fee_percent > 0 then 'mixed'::public.service_fee_model
        when p_service_fee_fixed_try > 0 then 'fixed'::public.service_fee_model
        else 'percent'::public.service_fee_model
      end,
      service_fee_percent = p_service_fee_percent,
      service_fee_fixed_try = p_service_fee_fixed_try,
      shipping_model = 'weight_based',
      shipping_per_kg_try = p_shipping_per_kg_try,
      updated_by = auth.uid(),
      updated_at = now()
  where id = true;

  insert into public.audit_log (actor_id, action, table_name, row_id, after_data)
  values (
    auth.uid(),
    'store_pricing_changed',
    'store_settings',
    'true',
    jsonb_build_object(
      'service_fee_percent', p_service_fee_percent,
      'service_fee_fixed_try', p_service_fee_fixed_try,
      'shipping_per_kg_try', p_shipping_per_kg_try
    )
  );
end;
$$;
revoke all on function public.save_store_pricing(numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.save_store_pricing(numeric, numeric, numeric, numeric) to authenticated;

create index if not exists products_brand_id_idx on public.products(brand_id);
create index if not exists products_category_id_idx on public.products(category_id);
create index if not exists products_status_idx on public.products(status);
create index if not exists products_comparison_group_idx on public.products(comparison_group_id);
create index if not exists products_published_created_idx on public.products(created_at desc) where status = 'published';
create index if not exists product_variants_product_active_idx on public.product_variants(product_id, is_active);
create index if not exists carts_user_status_idx on public.carts(user_id, status);
create index if not exists cart_items_cart_id_idx on public.cart_items(cart_id);
create index if not exists orders_user_created_idx on public.orders(user_id, created_at desc);
create index if not exists orders_status_created_idx on public.orders(status, created_at desc);
create index if not exists orders_payment_status_idx on public.orders(payment_status);
create index if not exists orders_number_idx on public.orders(order_number);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists order_history_order_created_idx on public.order_status_history(order_id, created_at);
create index if not exists payments_order_created_idx on public.payments(order_id, created_at desc);
create index if not exists notifications_user_status_idx on public.notifications(user_id, status, created_at desc);
create index if not exists audit_log_actor_created_idx on public.audit_log(actor_id, created_at desc);
create index if not exists coupons_active_expiry_idx on public.coupons(is_active, expires_at);

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.brands enable row level security;
alter table public.categories enable row level security;
alter table public.comparison_groups enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.store_settings enable row level security;
alter table public.gateway_settings enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.favorites enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.banners enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limit_buckets enable row level security;

drop policy if exists "Brands are publicly readable" on public.brands;
drop policy if exists "Admins update brands" on public.brands;
create policy "Active brands are public" on public.brands
for select to anon, authenticated using (is_active or public.is_admin_or_staff());
create policy "Staff manage brands" on public.brands
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

create policy "Active categories are public" on public.categories
for select to anon, authenticated using (is_active or public.is_admin_or_staff());
create policy "Staff manage categories" on public.categories
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

-- FIX 2: "id" was ambiguous and pointed to products.id; now it is comparison_groups.id
create policy "Published comparison groups are public" on public.comparison_groups
for select to anon, authenticated using (
  exists (
    select 1 from public.products p
    where p.comparison_group_id = comparison_groups.id and p.status = 'published'
  )
  or public.is_admin_or_staff()
);
create policy "Staff manage comparison groups" on public.comparison_groups
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

drop policy if exists "Products are publicly readable" on public.products;
drop policy if exists "Admins manage products" on public.products;
create policy "Verified published products are public" on public.products
for select to anon, authenticated using (
  (status = 'published' and price_verified and active)
  or public.is_admin_or_staff()
);
create policy "Staff manage products" on public.products
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

drop policy if exists "Product images are publicly readable" on public.product_images;
drop policy if exists "Admins manage product images" on public.product_images;
create policy "Images of published products are public" on public.product_images
for select to anon, authenticated using (
  exists (
    select 1 from public.products p
    where p.id = product_id and p.status = 'published' and p.price_verified and p.active
  )
  or public.is_admin_or_staff()
);
create policy "Staff manage product images" on public.product_images
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

create policy "Variants of published products are public" on public.product_variants
for select to anon, authenticated using (
  is_active and exists (
    select 1 from public.products p
    where p.id = product_id and p.status = 'published' and p.price_verified and p.active
  )
  or public.is_admin_or_staff()
);
create policy "Staff manage product variants" on public.product_variants
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

create policy "Users read own profile" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_admin_or_staff());
create policy "Users update own profile" on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "Staff manage profiles" on public.profiles
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());

drop policy if exists "Users read own role and admins read roles" on public.user_roles;
create policy "Users read own role" on public.user_roles
for select to authenticated using (user_id = auth.uid() or public.is_admin_or_staff());
create policy "Admins manage roles" on public.user_roles
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Current exchange rate is public" on public.exchange_rates
for select to anon, authenticated using (is_current or public.is_admin_or_staff());
create policy "Store settings are public" on public.store_settings
for select to anon, authenticated using (id = true);
drop policy if exists "Admins manage store settings" on public.store_settings;
create policy "Admins manage gateway settings" on public.gateway_settings
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Users manage own carts" on public.carts
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users manage own cart items" on public.cart_items
for all to authenticated using (
  exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid())
) with check (
  exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid())
);
create policy "Users manage own favorites" on public.favorites
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users manage own addresses" on public.addresses
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Staff read addresses" on public.addresses
for select to authenticated using (public.is_admin_or_staff());

drop policy if exists "Customers and admins read orders" on public.orders;
create policy "Customers and staff read orders" on public.orders
for select to authenticated using (user_id = auth.uid() or public.is_admin_or_staff());
drop policy if exists "Customers and admins read order items" on public.order_items;
create policy "Customers and staff read order items" on public.order_items
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin_or_staff()))
);
drop policy if exists "Customers and admins read order history" on public.order_status_history;
create policy "Customers and staff read order history" on public.order_status_history
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin_or_staff()))
);

create policy "Customers and staff read safe payment rows" on public.payments
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin_or_staff()))
);
create policy "Staff manage coupons" on public.coupons
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());
create policy "Users read own coupon redemptions" on public.coupon_redemptions
for select to authenticated using (user_id = auth.uid() or public.is_admin_or_staff());
create policy "Active banners are public" on public.banners
for select to anon, authenticated using (is_active or public.is_admin_or_staff());
create policy "Staff manage banners" on public.banners
for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff());
create policy "Users read own notifications" on public.notifications
for select to authenticated using (user_id = auth.uid() or public.is_admin_or_staff());
create policy "Users update own notification read state" on public.notifications
for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Staff read audit log" on public.audit_log
for select to authenticated using (public.is_admin_or_staff());

drop policy if exists "Admins manage product image files" on storage.objects;
create policy "Staff manage product image files" on storage.objects
for all to authenticated using (bucket_id = 'product-images' and public.is_admin_or_staff())
with check (bucket_id = 'product-images' and public.is_admin_or_staff());
create policy "Staff read deposit slips" on storage.objects
for select to authenticated using (bucket_id = 'deposit-slips' and public.is_admin_or_staff());

revoke all on public.profiles, public.user_roles, public.brands, public.categories,
  public.comparison_groups, public.products, public.product_images, public.product_variants,
  public.exchange_rates, public.store_settings, public.gateway_settings, public.carts,
  public.cart_items, public.favorites, public.addresses, public.orders, public.order_items,
  public.order_status_history, public.payments, public.coupons, public.coupon_redemptions,
  public.banners, public.notifications, public.audit_log, public.rate_limit_buckets
from anon, authenticated;

grant select on public.brands, public.categories, public.comparison_groups, public.products,
  public.product_images, public.product_variants, public.exchange_rates, public.store_settings,
  public.banners to anon, authenticated;
grant select on public.profiles, public.user_roles, public.carts, public.cart_items,
  public.favorites, public.addresses, public.orders, public.order_items,
  public.order_status_history, public.coupon_redemptions, public.notifications to authenticated;
grant update (full_name, language) on public.profiles to authenticated;
grant insert, update, delete on public.carts, public.cart_items, public.favorites, public.addresses to authenticated;
grant select, insert, update, delete on public.brands, public.categories,
  public.comparison_groups, public.products, public.product_images, public.product_variants,
  public.gateway_settings, public.coupons, public.banners to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select (id, order_id, gateway, amount_toman, reference_id, status, created_at, verified_at)
  on public.payments to authenticated;
grant select on public.audit_log to authenticated;
grant all on public.payments, public.notifications, public.audit_log, public.rate_limit_buckets
  to service_role;
revoke update on public.pricing_settings from authenticated;
drop policy if exists "Admins update pricing" on public.pricing_settings;

-- FIX 3 (continued): recreate the deposit-slip policies using the new enum column
create policy "Customers upload slips to their orders" on storage.objects
for insert to authenticated with check (
  bucket_id = 'deposit-slips'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.orders o
    where o.id::text = (storage.foldername(name))[2]
      and o.user_id = auth.uid()
      and o.status in ('awaiting_payment', 'slip_rejected')
  )
);
create policy "Customers replace rejected slips" on storage.objects
for delete to authenticated using (
  bucket_id = 'deposit-slips'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.orders o
    where o.id::text = (storage.foldername(name))[2]
      and o.user_id = auth.uid()
      and o.status in ('slip_rejected', 'slip_uploaded')
  )
  and not exists (select 1 from public.order_receipts r where r.object_path = name)
);

commit;