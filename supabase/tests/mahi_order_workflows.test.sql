begin;

select plan(11);

select is(
  public.calculate_order_total(100, 10, 20)::text,
  '90.00',
  'service fee is not added again to the customer-visible subtotal'
);
select is(
  public.calculate_order_total(100, 0, 100)::text,
  '0.00',
  'a full subtotal discount produces a zero total'
);
select ok(
  public.is_valid_order_transition('pending_review', 'approved'),
  'pending review can be approved'
);
select ok(
  public.is_valid_order_transition('approved', 'purchased'),
  'approved can be marked purchased'
);
select ok(
  public.is_valid_order_transition('shipped', 'delivered'),
  'shipped can be marked delivered'
);
select ok(
  not public.is_valid_order_transition('pending_review', 'delivered'),
  'pending review cannot skip directly to delivered'
);
select ok(
  not public.is_valid_order_transition('delivered', 'cancelled'),
  'delivered orders cannot be cancelled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.products'::regclass),
  'products has row-level security enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.orders'::regclass),
  'orders has row-level security enabled'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'products'
      and policyname = 'Verified published products are public'
  ),
  'public catalog reads are limited to verified published products'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'orders'
      and policyname = 'Customers and staff read orders'
  ),
  'order reads are scoped to the customer or staff'
);

select * from finish();
rollback;
