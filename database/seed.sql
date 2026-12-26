-- LOCAL DEVELOPMENT ONLY. Runs on the first `pnpm db:start` and on every
-- `pnpm db:reset`, never on a hosted database. These brands are invented and are named so that
-- nobody can mistake them for real ones.
insert into public.brands (slug, name, name_ar, website_url, website_domain, origin_country_code, status, is_featured) values
  ('sample-atelier', 'Sample Atelier', null, 'https://atelier.example', 'atelier.example', 'EG', 'published', true),
  ('sample-street',  'Sample Street',  null, 'https://street.example',  'street.example',  'EG', 'published', true),
  ('sample-sole',    'Sample Sole',    null, 'https://sole.example',    'sole.example',    'EG', 'published', false),
  ('sample-linen',   'Sample Linen',   null, 'https://linen.example',   'linen.example',   null, 'published', false);

insert into public.brand_categories (brand_id, category_id)
select b.id, c.id from (values
  ('sample-atelier', 'women'), ('sample-atelier', 'luxury'),
  ('sample-street', 'streetwear'), ('sample-street', 'men'),
  ('sample-sole', 'sneakers'), ('sample-sole', 'sportswear'),
  ('sample-linen', 'women'), ('sample-linen', 'men')
) as v (brand, category)
join public.brands b on b.slug = v.brand
join public.product_categories c on c.slug = v.category;

-- Sample products. Image addresses point at a reserved domain and never load,
-- which also shows the designed fallback; browser tests supply drawings instead.
with items (brand, slug, title, price, was, stock, categories, age, released) as (values
  ('sample-atelier', 'linen-dress',    'Sample linen midi dress',      2450, null, 'in_stock',     '{women}',                 1,  5),
  ('sample-atelier', 'silk-scarf',     'Sample silk scarf',             980, null, 'in_stock',     '{women,accessories}',     3,  null),
  ('sample-atelier', 'leather-tote',   'Sample leather tote',          4200, 5250, 'in_stock',     '{women,bags,luxury}',     6,  null),
  ('sample-atelier', 'wool-coat',      'Sample wool coat',             7900, null, 'out_of_stock', '{women,luxury}',          12, null),
  ('sample-street',  'boxy-hoodie',    'Sample boxy hoodie',           1350, null, 'in_stock',     '{men,streetwear}',        1,  3),
  ('sample-street',  'cargo-trousers', 'Sample cargo trousers',        1600, 1900, 'in_stock',     '{men,streetwear}',        4,  null),
  ('sample-street',  'graphic-tee',    'Sample graphic T-shirt',        650, null, 'in_stock',     '{men,women,streetwear}',  9,  null),
  ('sample-street',  'denim-jacket',   'Sample denim jacket',          2200, null, 'unknown',      '{men,streetwear}',        15, null),
  ('sample-sole',    'court-sneaker',  'Sample court sneaker',         3100, null, 'in_stock',     '{sneakers,men,women}',    2,  8),
  ('sample-sole',    'running-shoe',   'Sample running shoe',          2850, 3400, 'in_stock',     '{sneakers,sportswear}',   5,  null),
  ('sample-sole',    'canvas-low-top', 'Sample canvas low-top',        1200, null, 'out_of_stock', '{sneakers,streetwear}',   11, null),
  ('sample-sole',    'gym-bag',        'Sample gym bag',                890, null, 'in_stock',     '{bags,sportswear}',       18, null),
  ('sample-linen',   'camp-shirt',     'Sample camp-collar shirt',     1150, null, 'in_stock',     '{men}',                   2,  null),
  ('sample-linen',   'wide-trousers',  'Sample wide-leg trousers',     1480, null, 'in_stock',     '{women}',                 7,  null),
  ('sample-linen',   'straw-hat',      'Sample straw hat',              null, null, 'unknown',     '{accessories}',           10, null),
  ('sample-linen',   'beach-tote',     'Sample beach tote',             720, null, 'in_stock',     '{bags,accessories}',      20, null)
),
shops as (
  insert into public.merchants (name, domain)
  select name, website_domain from public.brands where slug like 'sample-%' returning id, domain
),
added as (
  insert into public.products (brand_id, merchant_id, title, description, product_url, canonical_url, price, original_price,
    currency_code, availability, source, status, published_at, released_at, last_verified_at)
  select b.id, s.id, i.title, 'Sample description, for local development only.',
    'https://' || b.website_domain || '/' || i.slug, 'https://' || b.website_domain || '/' || i.slug,
    i.price, i.was, case when i.price is null then null else 'EGP' end, i.stock::public.availability, 'admin', 'published',
    now() - make_interval(days => i.age), now() - make_interval(days => i.released), now() - make_interval(days => i.age)
  from items i join public.brands b on b.slug = i.brand join shops s on s.domain = b.website_domain
  returning id, product_url
),
images as (
  insert into public.product_images (product_id, url)
  select id, 'https://images.example/' || regexp_replace(product_url, '^.*/', '') || '.jpg' from added
)
insert into public.product_category_links (product_id, category_id)
select a.id, c.id from added a
join items i on a.product_url like '%/' || i.slug
join public.product_categories c on c.slug = any (i.categories::text[]);

-- A local administrator: admin@lamma.test, password "local-admin-only".
with account as (
  insert into accounts.users (email, email_verified, name, locale) values ('admin@lamma.test', true, 'Admin', 'en') returning id
),
login as (
  insert into accounts.logins (user_id, provider_id, account_id, password)
  select id, 'credential', id::text, '831cdabca149b95c216c04ffff77c02d:ec0ca7dab0e9d9f18e9e36b9bd32348f3c878cf3630bb28b4e5de4d38f18a4a8d5d39709d85180e8328f9946b81d7c17946cf5638f846fc235372f3168f65217'
  from account
)
insert into public.user_roles (user_id, role) select id, 'admin' from account;
update public.user_profiles set onboarded_at = now() where id in (select user_id from public.user_roles);
