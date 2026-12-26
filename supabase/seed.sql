insert into public.brands (slug, name, tier, website, is_active)
values
  ('zara', 'ZARA', 'mid', 'https://www.zara.com', true),
  ('mango', 'MANGO', 'mid', 'https://shop.mango.com', true),
  ('lc-waikiki', 'LC Waikiki', 'budget', 'https://www.lcwaikiki.com', true),
  ('h-and-m', 'H&M', 'budget', 'https://www2.hm.com', true),
  ('mavi', 'Mavi', 'mid', 'https://www.mavi.com', true),
  ('cos', 'COS', 'premium', 'https://www.cos.com', true),
  ('massimo-dutti', 'Massimo Dutti', 'premium', 'https://www.massimodutti.com', true)
on conflict (slug) do update set
  name = excluded.name,
  tier = excluded.tier,
  website = excluded.website,
  is_active = excluded.is_active;

insert into public.categories (name_fa, name_en, slug, sort_order)
values
  ('زنانه', 'Women', 'women', 10),
  ('مردانه', 'Men', 'men', 20),
  ('کفش', 'Shoes', 'shoes', 30),
  ('کیف', 'Bags', 'bags', 40),
  ('اکسسوری', 'Accessories', 'accessories', 50),
  ('کودک', 'Kids', 'kids', 60),
  ('زیبایی', 'Beauty', 'beauty', 70)
on conflict (slug) do update set
  name_fa = excluded.name_fa,
  name_en = excluded.name_en,
  sort_order = excluded.sort_order;

-- Product prices intentionally remain empty until verified and entered by an admin.
