begin;

create or replace function public.calculate_order_total(
  p_subtotal_try numeric,
  p_shipping_try numeric,
  p_discount_try numeric
)
returns numeric
language plpgsql
immutable
set search_path = public, pg_temp
as $$
begin
  if p_subtotal_try is null or p_subtotal_try < 0
    or p_shipping_try is null or p_shipping_try < 0
    or p_discount_try is null or p_discount_try < 0
    or p_discount_try > p_subtotal_try then
    raise exception 'Invalid order amounts';
  end if;
  return round(p_subtotal_try + p_shipping_try - p_discount_try, 2);
end;
$$;

create or replace function public.is_valid_order_transition(
  p_from public.order_status,
  p_to public.order_status
)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select case p_from
    when 'pending_review' then p_to in ('approved', 'rejected', 'cancelled')
    when 'approved' then p_to in ('purchased', 'cancelled')
    when 'purchased' then p_to = 'shipped'
    when 'shipped' then p_to = 'delivered'
    else false
  end;
$$;

create or replace function public.record_mahi_order_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.order_status_history (
    order_id, old_status, new_status, reason, changed_by, changed_at,
    from_status, to_status, note, created_at
  ) values (
    new.id,
    case when tg_op = 'INSERT' then null else old.status::text end,
    new.status::text,
    new.rejection_reason,
    auth.uid(),
    now(),
    case when tg_op = 'INSERT' then null else old.status end,
    new.status,
    new.rejection_reason,
    now()
  );
  return new;
end;
$$;

create or replace function public.audit_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_row_id text;
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_before := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_after := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_row_id := coalesce(v_after->>'id', v_after->>'slug', v_before->>'id', v_before->>'slug');
  insert into public.audit_log (actor_id, action, table_name, row_id, before_data, after_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    v_row_id,
    v_before,
    v_after
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- FIX: "drop trigger if exists" added so the file can be re-run safely
drop trigger if exists brands_admin_audit on public.brands;
create trigger brands_admin_audit after insert or update or delete on public.brands
for each row execute function public.audit_admin_change();
drop trigger if exists categories_admin_audit on public.categories;
create trigger categories_admin_audit after insert or update or delete on public.categories
for each row execute function public.audit_admin_change();
drop trigger if exists products_admin_audit on public.products;
create trigger products_admin_audit after insert or update or delete on public.products
for each row execute function public.audit_admin_change();
drop trigger if exists product_variants_admin_audit on public.product_variants;
create trigger product_variants_admin_audit after insert or update or delete on public.product_variants
for each row execute function public.audit_admin_change();
drop trigger if exists coupons_admin_audit on public.coupons;
create trigger coupons_admin_audit after insert or update or delete on public.coupons
for each row execute function public.audit_admin_change();
drop trigger if exists banners_admin_audit on public.banners;
create trigger banners_admin_audit after insert or update or delete on public.banners
for each row execute function public.audit_admin_change();

create or replace function public.guard_published_product()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.status = 'published' then
    if new.price_try is null or new.price_try <= 0 or not new.price_verified
      or new.source_url is null or new.source_url !~ '^https://'
      or not exists (select 1 from public.brands where id = new.brand_id and is_active) then
      raise exception 'Product requires verified pricing, an active brand, and a secure source link';
    end if;
    if (select count(*) from public.product_images where product_id = new.id) < 3 then
      raise exception 'Upload at least three product images before publishing';
    end if;
    if not exists (
      select 1 from public.product_variants
      where product_id = new.id and is_active
    ) then
      raise exception 'Add at least one active product variant before publishing';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists products_require_publish_readiness on public.products;
create trigger products_require_publish_readiness
before insert or update of status, price_try, price_verified, source_url, brand_id
on public.products
for each row execute function public.guard_published_product();

create or replace function public.replace_product_images(p_product_slug text, p_images jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_product_id uuid;
begin
  if not public.is_admin_or_staff() then
    raise exception 'Administrator access required';
  end if;
  select id into v_product_id from public.products where slug = p_product_slug;
  if not found then
    raise exception 'Product not found';
  end if;
  if p_images is null or jsonb_typeof(p_images) <> 'array'
    or jsonb_array_length(p_images) < 3 or jsonb_array_length(p_images) > 10 then
    raise exception 'A product image set must contain 3 to 10 images';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_images) as image(value)
    where jsonb_typeof(image.value) <> 'object'
      or coalesce(image.value->>'position', '') not in ('0','1','2','3','4','5','6','7','8','9')
      or coalesce(image.value->>'object_path', '') not like p_product_slug || '/%'
      or coalesce(image.value->>'public_url', '') = ''
      or coalesce(image.value->>'sha256', '') !~ '^[a-f0-9]{64}$'
  ) then
    raise exception 'Invalid product image metadata';
  end if;
  if (select count(distinct value->>'position') from jsonb_array_elements(p_images)) <> jsonb_array_length(p_images)
    or (select min((value->>'position')::integer) from jsonb_array_elements(p_images)) <> 0
    or (select max((value->>'position')::integer) from jsonb_array_elements(p_images)) <> jsonb_array_length(p_images) - 1
    or (select count(distinct value->>'sha256') from jsonb_array_elements(p_images)) <> jsonb_array_length(p_images) then
    raise exception 'Product images must have distinct positions and image hashes';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_images) as image(value)
    join public.product_images existing on existing.sha256 = image.value->>'sha256'
    where existing.product_id <> v_product_id
  ) then
    raise exception 'An image is already assigned to another product';
  end if;

  delete from public.product_images where product_id = v_product_id;
  insert into public.product_images (
    product_slug, product_id, position, object_path, public_url, sha256,
    url, sort_order, is_primary
  )
  select
    p_product_slug,
    v_product_id,
    (image.value->>'position')::smallint,
    image.value->>'object_path',
    image.value->>'public_url',
    image.value->>'sha256',
    image.value->>'public_url',
    (image.value->>'position')::smallint,
    (image.value->>'position')::integer = 0
  from jsonb_array_elements(p_images) as image(value);
end;
$$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_old_role text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_role is null or p_role not in ('customer', 'staff', 'admin')
    or not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'Invalid user role change';
  end if;
  select role into v_old_role from public.user_roles where user_id = p_user_id for update;
  if not found then
    raise exception 'User role not found';
  end if;
  update public.user_roles set role = p_role where user_id = p_user_id;
  insert into public.audit_log (actor_id, action, table_name, row_id, before_data, after_data)
  values (
    auth.uid(), 'role_changed', 'user_roles', p_user_id::text,
    jsonb_build_object('role', v_old_role), jsonb_build_object('role', p_role)
  );
end;
$$;

create or replace function public.admin_set_user_blocked(p_user_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_old_blocked boolean;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_blocked is null then
    raise exception 'A block status is required';
  end if;
  select is_blocked into v_old_blocked from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Customer profile not found';
  end if;
  update public.profiles
  set is_blocked = p_blocked,
      blocked_at = case when p_blocked then now() else null end,
      blocked_by = case when p_blocked then auth.uid() else null end,
      updated_at = now()
  where id = p_user_id;
  insert into public.audit_log (actor_id, action, table_name, row_id, before_data, after_data)
  values (
    auth.uid(), 'customer_block_changed', 'profiles', p_user_id::text,
    jsonb_build_object('is_blocked', v_old_blocked), jsonb_build_object('is_blocked', p_blocked)
  );
end;
$$;

create or replace function public.save_address(
  p_address_id uuid,
  p_recipient_name text,
  p_phone text,
  p_province text,
  p_city text,
  p_address_line text,
  p_postal_code text,
  p_is_default boolean
)
returns public.addresses
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_address public.addresses%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in to save a delivery address';
  end if;
  if p_recipient_name is null or length(trim(p_recipient_name)) not between 2 and 120
    or p_phone is null or p_phone !~ '^\+?[0-9]{8,15}$'
    or p_province is null or length(trim(p_province)) not between 2 and 100
    or p_city is null or length(trim(p_city)) not between 2 and 100
    or p_address_line is null or length(trim(p_address_line)) not between 5 and 500
    or p_postal_code is null or p_postal_code !~ '^[0-9]{10}$'
    or p_is_default is null then
    raise exception 'Check the delivery address fields';
  end if;
  if p_is_default then
    update public.addresses set is_default = false, updated_at = now()
    where user_id = v_user_id and is_default
      and (p_address_id is null or id <> p_address_id);
  end if;

  if p_address_id is null then
    insert into public.addresses (
      user_id, recipient_name, phone, province, city, address_line, postal_code, is_default
    ) values (
      v_user_id, trim(p_recipient_name), trim(p_phone), trim(p_province), trim(p_city),
      trim(p_address_line), trim(p_postal_code), p_is_default
    ) returning * into v_address;
  else
    update public.addresses
    set recipient_name = trim(p_recipient_name),
        phone = trim(p_phone),
        province = trim(p_province),
        city = trim(p_city),
        address_line = trim(p_address_line),
        postal_code = trim(p_postal_code),
        is_default = p_is_default,
        updated_at = now()
    where id = p_address_id and user_id = v_user_id
    returning * into v_address;
    if not found then
      raise exception 'Delivery address not found';
    end if;
  end if;
  return v_address;
end;
$$;

create or replace function public.consume_rate_limit(
  p_scope text,
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_window_start timestamptz;
  v_request_count integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service access required';
  end if;
  if p_scope is null or p_scope !~ '^[a-z0-9_-]{1,40}$'
    or p_key_hash is null or p_key_hash !~ '^[a-f0-9]{64}$'
    or p_limit is null or p_limit < 1 or p_limit > 1000
    or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit configuration';
  end if;
  v_window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );
  insert into public.rate_limit_buckets (scope, key_hash, window_start, request_count)
  values (p_scope, p_key_hash, v_window_start, 1)
  on conflict (scope, key_hash, window_start)
  do update set request_count = public.rate_limit_buckets.request_count + 1
  returning request_count into v_request_count;
  return v_request_count <= p_limit;
end;
$$;

create or replace function public.record_payment_result(
  p_payment_id uuid,
  p_succeeded boolean,
  p_reference_id text,
  p_safe_response jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments%rowtype;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service access required';
  end if;
  if p_payment_id is null or p_succeeded is null or p_safe_response is null
    or jsonb_typeof(p_safe_response) <> 'object'
    or length(coalesce(p_reference_id, '')) > 200 then
    raise exception 'Invalid payment result';
  end if;
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if v_payment.status = 'paid' then
    return true;
  end if;
  update public.payments
  set status = case when p_succeeded then 'paid'::public.payment_status else 'failed'::public.payment_status end,
      reference_id = coalesce(p_reference_id, reference_id),
      raw_response = p_safe_response,
      verified_at = case when p_succeeded then now() else null end
  where id = p_payment_id;
  update public.orders
  set payment_status = case when p_succeeded then 'paid'::public.payment_status else 'failed'::public.payment_status end,
      paid_at = case when p_succeeded then coalesce(paid_at, now()) else paid_at end,
      updated_at = now()
  where id = v_payment.order_id;
  return p_succeeded;
end;
$$;

drop trigger if exists orders_record_status on public.orders;
drop trigger if exists orders_record_mahi_status on public.orders;
create trigger orders_record_mahi_status
after insert or update of status on public.orders
for each row execute function public.record_mahi_order_status();

create or replace function public.create_order(
  p_address_id uuid,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_cart public.carts%rowtype;
  v_address public.addresses%rowtype;
  v_settings public.store_settings%rowtype;
  v_coupon public.coupons%rowtype;
  v_rate numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_base_subtotal numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_service_fee numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_total numeric(12,2);
  v_total_weight numeric(12,3) := 0;
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_item record;
  v_item_count integer := 0;
  v_unit_price numeric(12,2);
  v_coupon_code text := nullif(upper(trim(coalesce(p_coupon_code, ''))), '');
begin
  if v_user_id is null then
    raise exception 'Sign in to place an order';
  end if;
  if exists (select 1 from public.profiles where id = v_user_id and is_blocked) then
    raise exception 'This account cannot place orders';
  end if;

  select * into v_address
  from public.addresses
  where id = p_address_id and user_id = v_user_id
  for share;
  if not found then
    raise exception 'Select a saved delivery address';
  end if;

  select * into v_cart
  from public.carts
  where user_id = v_user_id and status = 'active'
  for update;
  if not found then
    raise exception 'Your cart is empty';
  end if;

  select * into v_settings from public.store_settings where id = true;
  select try_to_toman into v_rate
  from public.exchange_rates
  where is_current
  for share;
  if v_rate is null then
    raise exception 'Exchange rate is not available';
  end if;

  for v_item in
    select
      ci.id as cart_item_id,
      ci.quantity,
      pv.id as variant_id,
      pv.stock_quantity,
      pv.reserved_quantity,
      pv.is_active as variant_is_active,
      pv.color_name,
      pv.size,
      ci.price_seen_try,
      p.id as product_id,
      p.slug as product_slug,
      p.name_fa,
      p.name_en,
      p.price_try,
      p.weight_kg,
      b.name as brand_name,
      (
        select pi.url
        from public.product_images pi
        where pi.product_id = p.id and pi.is_primary
        limit 1
      ) as image_url
    from public.cart_items ci
    join public.product_variants pv on pv.id = ci.variant_id
    join public.products p on p.id = pv.product_id
    join public.brands b on b.id = p.brand_id
    where ci.cart_id = v_cart.id
    order by pv.id
    for update of ci, pv, p
  loop
    if not v_item.variant_is_active
      or v_item.price_try is null
      or v_item.price_try <= 0
      or not exists (
        select 1 from public.products p
        join public.brands b on b.id = p.brand_id
        where p.id = v_item.product_id
          and p.status = 'published'
          and p.price_verified
          and p.active
          and b.is_active
      ) then
      raise exception 'A cart item is no longer available';
    end if;
    v_unit_price := round(
      v_item.price_try
      * (1 + case when v_settings.service_fee_model in ('percent', 'mixed')
        then v_settings.service_fee_percent / 100 else 0 end)
      + case when v_settings.service_fee_model in ('fixed', 'mixed')
        then v_settings.service_fee_fixed_try else 0 end,
      2
    );
    if v_item.price_seen_try is not null and v_item.price_seen_try <> v_unit_price then
      raise exception 'A cart item price changed; review your cart and try again';
    end if;
    if v_item.stock_quantity - v_item.reserved_quantity < v_item.quantity then
      raise exception 'A cart item no longer has enough stock';
    end if;

    update public.product_variants
    set reserved_quantity = reserved_quantity + v_item.quantity,
        updated_at = now()
    where id = v_item.variant_id;

    insert into public.order_items (
      order_id, product_slug, brand_name, product_name, size, color, quantity,
      base_unit_price_try, weight_kg, product_id, variant_id, name_fa_snapshot,
      name_en_snapshot, brand_name_snapshot, image_url_snapshot, color_snapshot,
      size_snapshot, unit_price_try
    ) values (
      v_order_id, v_item.product_slug, v_item.brand_name, v_item.name_en, v_item.size,
      v_item.color_name, v_item.quantity, v_item.price_try, v_item.weight_kg,
      v_item.product_id, v_item.variant_id, v_item.name_fa, v_item.name_en,
      v_item.brand_name, v_item.image_url, v_item.color_name, v_item.size,
      v_unit_price
    );

    v_base_subtotal := v_base_subtotal + v_item.price_try * v_item.quantity;
    v_subtotal := v_subtotal + v_unit_price * v_item.quantity;
    -- FIX: coalesce so a missing weight does not turn shipping into NULL
    v_total_weight := v_total_weight + coalesce(v_item.weight_kg, 0) * v_item.quantity;
    v_item_count := v_item_count + 1;
  end loop;

  if v_item_count = 0 then
    raise exception 'Your cart is empty';
  end if;
  v_subtotal := round(v_subtotal, 2);
  if v_subtotal < v_settings.min_order_try then
    raise exception 'Your cart is below the minimum order amount';
  end if;

  v_subtotal := round(v_subtotal, 2);
  v_base_subtotal := round(v_base_subtotal, 2);
  v_service_fee := round(v_subtotal - v_base_subtotal, 2);

  case v_settings.shipping_model
    when 'fixed' then
      v_shipping := v_settings.shipping_fixed_try;
    when 'free_threshold' then
      v_shipping := case
        when v_settings.free_shipping_threshold_try is not null
          and v_subtotal >= v_settings.free_shipping_threshold_try then 0
        else v_settings.shipping_fixed_try
      end;
    when 'weight_based' then
      v_shipping := round(v_settings.shipping_fixed_try + v_total_weight * v_settings.shipping_per_kg_try, 2);
  end case;

  if v_coupon_code is not null then
    select * into v_coupon
    from public.coupons
    where code = v_coupon_code
    for update;
    if not found or not v_coupon.is_active
      or (v_coupon.expires_at is not null and v_coupon.expires_at <= now())
      or (v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit)
      or v_subtotal < v_coupon.min_order_try then
      raise exception 'This coupon cannot be used for this order';
    end if;
    v_discount := case v_coupon.type
      when 'percent' then round(v_subtotal * v_coupon.value / 100, 2)
      when 'fixed' then v_coupon.value
    end;
    v_discount := least(v_subtotal, v_discount);
  end if;

  v_total := public.calculate_order_total(v_subtotal, v_shipping, v_discount);
  if v_total <= 0 then
    raise exception 'The order total must be greater than zero';
  end if;

  v_order_number := 'MAH-' || to_char(now() at time zone 'UTC', 'YYMMDD')
    || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.orders (
    id, code, customer_id, full_name, phone, province, city, postal_code, address,
    status, subtotal_try, service_fee_try, shipping_try, discount_try, total_try,
    try_to_toman, total_toman, order_number, user_id, address_snapshot,
    payment_status, exchange_rate_used, coupon_id, coupon_code_snapshot
  ) values (
    v_order_id, v_order_number, v_user_id, v_address.recipient_name, v_address.phone,
    v_address.province, v_address.city, v_address.postal_code, v_address.address_line,
    'pending_review', v_subtotal, v_service_fee, v_shipping, v_discount, v_total,
    round(v_rate)::integer, round(v_total * v_rate), v_order_number,
    v_user_id, to_jsonb(v_address) - 'user_id', 'unpaid', v_rate,
    case when v_coupon_code is null then null else v_coupon.id end, v_coupon_code
  );

  if v_coupon_code is not null then
    update public.coupons set used_count = used_count + 1, updated_at = now()
    where id = v_coupon.id;
    insert into public.coupon_redemptions (coupon_id, user_id, order_id, discount_try)
    values (v_coupon.id, v_user_id, v_order_id, v_discount);
  end if;

  update public.carts set status = 'converted', updated_at = now() where id = v_cart.id;
  insert into public.notifications (user_id, order_id, event, channel, safe_payload)
  values (
    v_user_id, v_order_id, 'order_received', 'email',
    jsonb_build_object('order_number', v_order_number, 'total_toman', round(v_total * v_rate))
  );
  insert into public.notifications (user_id, order_id, event, channel, safe_payload)
  select user_id, v_order_id, 'new_order', 'email',
    jsonb_build_object('order_number', v_order_number)
  from public.user_roles where role in ('admin', 'staff');

  return jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'status', 'pending_review',
    'item_count', v_item_count,
    'subtotal_try', v_subtotal,
    'service_fee_try', v_service_fee,
    'shipping_try', v_shipping,
    'discount_try', v_discount,
    'total_try', v_total,
    'exchange_rate_used', v_rate,
    'total_toman', round(v_total * v_rate)
  );
end;
$$;

create or replace function public.transition_order(
  p_order_id uuid,
  p_to_status public.order_status,
  p_note text default null,
  p_tracking_code text default null
)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_is_staff boolean;
  v_event text;
begin
  if v_user_id is null then
    raise exception 'Sign in to update this order';
  end if;
  if p_to_status is null then
    raise exception 'Select an order status';
  end if;
  v_is_staff := public.is_admin_or_staff();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if not v_is_staff and (v_order.user_id <> v_user_id
      or v_order.status <> 'pending_review'
      or p_to_status <> 'cancelled') then
    raise exception 'You cannot update this order';
  end if;
  if v_is_staff and not public.is_valid_order_transition(v_order.status, p_to_status) then
    raise exception 'This order status transition is not allowed';
  end if;
  if not v_is_staff and v_order.status <> 'pending_review' then
    raise exception 'This order can no longer be cancelled';
  end if;
  if p_to_status = 'rejected' and (
    p_note is null or length(trim(p_note)) < 3 or length(p_note) > 1000
  ) then
    raise exception 'A rejection reason is required';
  end if;
  if p_to_status = 'shipped' and (
    p_tracking_code is null or length(trim(p_tracking_code)) < 3 or length(p_tracking_code) > 120
  ) then
    raise exception 'A valid tracking code is required';
  end if;

  if p_to_status in ('rejected', 'cancelled') then
    update public.product_variants pv
    set reserved_quantity = greatest(0, pv.reserved_quantity - oi.quantity),
        updated_at = now()
    from public.order_items oi
    where oi.order_id = p_order_id and oi.variant_id = pv.id;
  elsif p_to_status = 'purchased' then
    if exists (
      select 1
      from public.order_items oi
      join public.product_variants pv on pv.id = oi.variant_id
      where oi.order_id = p_order_id
        and (pv.reserved_quantity < oi.quantity or pv.stock_quantity < oi.quantity)
    ) then
      raise exception 'Reserved inventory is no longer available';
    end if;
    update public.product_variants pv
    set stock_quantity = pv.stock_quantity - oi.quantity,
        reserved_quantity = pv.reserved_quantity - oi.quantity,
        updated_at = now()
    from public.order_items oi
    where oi.order_id = p_order_id and oi.variant_id = pv.id;
  end if;

  update public.orders
  set status = p_to_status,
      rejection_reason = case when p_to_status = 'rejected' then trim(p_note) else rejection_reason end,
      tracking_code = case when p_to_status = 'shipped' then trim(p_tracking_code) else tracking_code end,
      admin_note = case when v_is_staff and p_note is not null and p_to_status <> 'rejected'
        then trim(p_note) else admin_note end,
      updated_at = now()
  where id = p_order_id;

  v_event := case p_to_status
    when 'approved' then 'order_approved'
    when 'rejected' then 'order_rejected'
    when 'purchased' then 'order_purchased'
    when 'shipped' then 'order_shipped'
    when 'delivered' then 'order_delivered'
    when 'cancelled' then 'order_cancelled'
  end;
  insert into public.notifications (user_id, order_id, event, channel, safe_payload)
  values (
    v_order.user_id, p_order_id, v_event, 'email',
    jsonb_build_object(
      'order_number', v_order.order_number,
      'reason', case when p_to_status = 'rejected' then trim(p_note) else null end,
      'tracking_code', case when p_to_status = 'shipped' then trim(p_tracking_code) else null end
    )
  );
end;
$$;

revoke all on function public.create_order(uuid, text) from public, anon;
revoke all on function public.transition_order(uuid, public.order_status, text, text) from public, anon;
revoke all on function public.replace_product_images(text, jsonb) from public, anon;
revoke all on function public.admin_set_user_role(uuid, text) from public, anon;
revoke all on function public.admin_set_user_blocked(uuid, boolean) from public, anon;
revoke all on function public.save_address(uuid, text, text, text, text, text, text, boolean) from public, anon;
revoke all on function public.consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.record_payment_result(uuid, boolean, text, jsonb) from public, anon, authenticated;
revoke all on function public.calculate_order_total(numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function public.is_valid_order_transition(public.order_status, public.order_status) from public, anon, authenticated;
grant execute on function public.create_order(uuid, text) to authenticated;
grant execute on function public.transition_order(uuid, public.order_status, text, text) to authenticated;
grant execute on function public.replace_product_images(text, jsonb) to authenticated;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;
grant execute on function public.admin_set_user_blocked(uuid, boolean) to authenticated;
grant execute on function public.save_address(uuid, text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to service_role;
grant execute on function public.record_payment_result(uuid, boolean, text, jsonb) to service_role;

-- FIX: these two legacy functions may not exist; ignore the error instead of aborting the file
do $$ begin
  revoke execute on function public.create_store_order(text,text,text,text,text,text,jsonb) from public, anon, authenticated;
exception when undefined_function then null;
end $$;
do $$ begin
  revoke execute on function public.set_order_status(uuid,text) from public, anon, authenticated;
exception when undefined_function then null;
end $$;

commit;