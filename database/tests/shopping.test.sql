select plan(72);

-- Start from an empty catalogue and no staff, so that sample data cannot affect a result.
delete from products; delete from brands; delete from merchants; delete from user_roles;

insert into accounts.users (id, email, name, email_verified) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', 'A', true),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', 'B', true),
  ('00000000-0000-0000-0000-00000000000c', 'mod@test.example', 'Mod', true),
  ('00000000-0000-0000-0000-00000000000d', 'admin@test.example', 'Admin', true),
  ('00000000-0000-0000-0000-00000000000e', 'unconfirmed@test.example', 'E', false);
insert into user_roles values
  ('00000000-0000-0000-0000-00000000000c', 'moderator'),
  ('00000000-0000-0000-0000-00000000000d', 'admin');

insert into brands (id, slug, name, name_ar, status, origin_country_code) values
  ('10000000-0000-0000-0000-000000000001', 'nile', 'Nile', 'النيل', 'published', 'EG'),
  ('10000000-0000-0000-0000-000000000002', 'delta', 'Delta', null, 'published', null),
  ('10000000-0000-0000-0000-000000000003', 'hidden', 'Hidden', null, 'pending', null);
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'Shop', 'shop.example');
insert into products (id, brand_id, merchant_id, title, product_url, canonical_url, price, currency_code, availability,
  source, status, published_at, released_at, last_verified_at)
select ('30000000-0000-0000-0000-00000000000' || n)::uuid, ('10000000-0000-0000-0000-00000000000' || b)::uuid,
  '20000000-0000-0000-0000-000000000001', title, 'https://shop.example/' || n, 'https://shop.example/' || n,
  price, 'EGP', 'in_stock', 'admin', status::record_status, now() - make_interval(days => n), released, now()
from (values
  (1, 1, 'Canvas tote', 500, 'published', now() - interval '3 days'),
  (2, 1, 'شنطة جلد', 1500, 'published', now() - interval '90 days'),
  (3, 2, 'Zip hoodie', 900, 'published', null),
  (4, 2, 'Runner 100%', 3000, 'published', now() + interval '3 days'),
  (5, 2, 'Draft', 100, 'pending', null)
) as v (n, b, title, price, status, released);
insert into product_category_links
select ('30000000-0000-0000-0000-00000000000' || n)::uuid, c.id
from (values (1, 'bags'), (2, 'bags'), (3, 'streetwear'), (4, 'sneakers')) as v (n, slug)
join product_categories c using (slug);

-- Search
create function pg_temp.found(q text) returns text language sql as $$
  select coalesce(string_agg(right(id::text, 1), '' order by id), '') from search_products(q)
$$;
select is(pg_temp.found('شنط'), '12', 'an Arabic category name finds products titled in either language');
select is(pg_temp.found('الشنطة'), '12', 'the article and ta marbuta make no difference');
select is(pg_temp.found('شَنْطـة جلد'), '2', 'vowel marks and stretching make no difference, and every word must match');
select is(pg_temp.found('نيل'), '12', 'the Arabic brand name finds its products');
select is(pg_temp.found('HOODIES'), '3', 'case and plurals make no difference');
select is(pg_temp.found('%'), '4', 'a percent sign is matched literally');
select is(pg_temp.found('_'), '', 'an underscore is not a wildcard');
select is(pg_temp.found('draft'), '', 'unpublished products are not found');
select is(pg_temp.found('  '), '1234', 'a blank query finds everything published');
select is((select array_agg(price) from search_products(p_sort => 'price_asc')), array[500,900,1500,3000]::numeric[], 'sorts by price');
select is((select count(*) from search_products(p_min_price => 900, p_max_price => 1500))::int, 2, 'price range is inclusive');
select is((select count(*) from search_products(p_min_price => 1, p_currency => 'USD'))::int, 0, 'a price range never compares currencies');
select is((select count(*) from search_products(p_origin => 'EG', p_category => 'bags', p_brand => 'nile'))::int, 2, 'filters combine');
select is((select array_agg(right(id::text, 1)) from search_products(p_new_only => true)), array['1'], 'new means a stated release date in the last 30 days');
select is((select array_agg(slug) from list_brands('النيل')), array['nile'], 'brands are found by Arabic name');
select is((select product_count from list_brands('delta'))::int, 2, 'the product count covers published products only');
update brands set name = 'Aswan' where slug = 'nile';
select is(pg_temp.found('aswan'), '12', 'renaming a brand updates search');

-- Shopper A
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
select is((select right(id::text, 1) from home_feed() limit 1), '1', 'with no signals the feed starts with the newest');
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000002');
select is((select brand_slug from home_feed(clock_timestamp()) limit 1), 'delta', 'a followed brand comes first');
insert into saved_products (user_id, product_id) values
  ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000002');
select is((select count(*) from home_feed(clock_timestamp()))::int, 4, 'the feed never shows unpublished products');
select isnt((select right(id::text, 1) from home_feed(clock_timestamp()) limit 1), '3', 'what is already saved steps back');
select is((select count(*) from home_feed() where is_saved)::int, 2, 'cards know what the shopper saved');
select is((select array_agg(slug) from suggested_brands()), array['nile'], 'suggestions leave out followed and unpublished brands');
select is((select array_agg(slug) from my_brands()), array['delta'], 'my brands lists follows');
select is((select count(*) from my_saved('شنطه'))::int, 1, 'saved products can be searched');
select is((select count(*) from my_saved(p_brand => '10000000-0000-0000-0000-000000000002'))::int, 1, 'and filtered by brand');
select is((select array_agg(distinct kind) from my_saved_facets()), array['brand','category'], 'filters offer what is there');
select is((select array_agg(price) from my_saved(p_sort => 'price_asc')), array[900, 1500]::numeric[], 'saved products can be put cheapest first');
select is((select array_agg(price) from my_saved(p_sort => 'price_desc')), array[1500, 900]::numeric[], 'or dearest first');
insert into collections (id, user_id, name) values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Summer');
insert into collection_products (collection_id, user_id, product_id) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000003');
select is((select item_count from my_collections())::int, 1, 'collections count their products');
select is((select count(*) from my_saved(p_collection => '40000000-0000-0000-0000-000000000001'))::int, 1, 'a collection lists its products');
delete from saved_products where product_id = '30000000-0000-0000-0000-000000000003';
select is((select item_count from my_collections())::int, 0, 'removing a save removes it from collections');
select is((select count(*) from popular_products())::int, 0, 'a couple of saves is not popularity');
select throws_ok($$select admin_overview()$$, '42501', null, 'shoppers cannot open the overview');
select throws_ok($$select admin_save_brand('{"slug":"x","name":"X"}')$$, '42501', null, 'shoppers cannot save brands');
select throws_ok($$select admin_save_product('{}')$$, '42501', null, 'shoppers cannot save products');
select throws_ok($$select admin_set_role('a@test.example', 'admin', true)$$, '42501', null, 'shoppers cannot grant roles');
select is((select count(*) from product_observations)::int, 0, 'shoppers cannot read price readings');

-- Whose clothes
select is(my_shop_for(), 'all', 'everyone sees everything until they say otherwise');
insert into user_interests (user_id, category_id) select '00000000-0000-0000-0000-00000000000a', id from product_categories where slug = 'men' on conflict do nothing;
select is(my_shop_for(), 'men', 'an interest in men''s clothes alone answers for them');
insert into user_interests (user_id, category_id) select '00000000-0000-0000-0000-00000000000a', id from product_categories where slug = 'women' on conflict do nothing;
select is(my_shop_for(), 'all', 'an interest in both does not narrow it');
update user_profiles set shop_for = 'men';
select is(my_shop_for(), 'men', 'a choice wins over interests');
reset role;
insert into product_category_links (product_id, category_id) select ('30000000-0000-0000-0000-00000000000' || n)::uuid, id
  from product_categories, (values (1, 'women'), (2, 'women'), (2, 'men'), (3, 'men')) as v (n, s) where slug = s;
set local role lamma_shopper;
select is((select string_agg(right(id::text, 1), '' order by id) from home_feed()), '234', 'the feed leaves out what is for women only');
select throws_ok($$update user_profiles set shop_for = 'cats'$$, '23514', null, 'and there are three choices');

-- Stores and saved links
select is((select count(*) from my_brand_stores())::int, 0, 'a brand without a site has no store');
reset role;
update brands set website_url = 'https://' || slug || '.example/', website_domain = slug || '.example';
set local role lamma_shopper;
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000002') on conflict do nothing;
select is((select array_agg(domain) from my_brand_stores()), array['delta.example'], 'followed brands list their stores, and no others');
insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001') on conflict do nothing;
select is((select array_agg(canonical_url) from my_saved_links(array['https://shop.example/1', 'https://shop.example/4'])), array['https://shop.example/1'], 'only what was saved is found by its link');

-- Shopper B
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000b';
select is((select count(*) from my_saved()) + (select count(*) from my_collections()) + (select count(*) from my_brands()), 0::bigint, 'B sees nothing of A''s library');
select is((select count(*) from my_saved(p_collection => '40000000-0000-0000-0000-000000000001'))::int, 0, 'nor A''s collection by its id');

-- An archived brand takes its products along
create function pg_temp.shown() returns text language sql as $$
  select concat_ws(' ', (select count(*) from home_feed() where merchant_name = 'Shop'), (select count(*) from search_products()),
    (select count(*) from search_products(p_brand => 'delta')), (select count(*) from shop_categories() where slug in ('streetwear', 'sneakers')),
    (select count(*) from products), (select count(*) from product_images)) $$;
select is(pg_temp.shown(), '4 4 2 2 4 0', 'B sees four products of two brands');
reset role;
update brands set status = 'archived' where slug = 'delta';
set local role lamma_shopper;
select is(pg_temp.shown(), '2 2 0 0 2 0', 'and two once a brand is archived');
select throws_ok($$insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000003')$$, '42501', null, 'the others cannot be saved');
set local role lamma_visitor;
set local lamma.viewer_id = '';
select is((select count(*) from products) + (select count(*) from search_products()), 4::bigint, 'visitors see the same two');
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001') on conflict do nothing;
reset role;
update brands set status = 'archived' where slug = 'nile';
set local role lamma_shopper;
select results_eq($$select title, brand_name from my_saved() where id = '30000000-0000-0000-0000-000000000001'$$, $$values ('Canvas tote'::text, null::text)$$, 'whoever saved one keeps it');
reset role;
update brands set status = 'published' where slug in ('nile', 'delta');
set local role lamma_shopper;

-- Moderator
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000c';
create temp table draft as select jsonb_build_object(
  'merchant_name', 'Shop', 'merchant_domain', 'shop.example', 'brand_id', '10000000-0000-0000-0000-000000000001',
  'title', 'Linen shirt', 'product_url', 'https://shop.example/new?utm_source=x', 'canonical_url', 'https://shop.example/new',
  'price', 700, 'currency_code', 'EGP', 'availability', 'in_stock', 'status', 'published', 'is_featured', false,
  'category_ids', '[]'::jsonb, 'image_urls', '["https://shop.example/a.jpg","https://shop.example/b.jpg"]'::jsonb) as p;
select throws_ok($$select admin_save_product(p) from draft$$, 'P0001', 'price and stock must be checked', 'a price needs someone to vouch for it');
select lives_ok($$select admin_save_product(p || '{"checked_now":true}') from draft$$, 'a checked product is stored');
select is((select count(*) from product_observations where price = 700)::int, 1, 'with a reading behind its price');
select throws_ok($$select admin_save_product(p || jsonb_build_object('price', 650, 'id',
  (select id from products where canonical_url = 'https://shop.example/new'))) from draft$$, 'P0001', null, 'a new price needs a new check');
select throws_ok($$select admin_set_role('b@test.example', 'moderator', true)$$, '42501', null, 'moderators cannot grant roles');
create temp table nile as select jsonb_build_object('id', id, 'slug', slug, 'name', name, 'status', status, 'verification', verification,
  'is_featured', false, 'category_ids', '[]'::jsonb) as p from brands where slug = 'nile';
select lives_ok($$select admin_save_brand(p, 'first') from nile$$, 'a brand can be given a logo');
create temp table logo as select logo from list_brands('aswan');
select lives_ok($$select admin_save_brand(p) from nile$$, 'which stays when something else changes');
select is((select logo from list_brands('aswan')), (select logo from logo), 'at the same address');
select admin_save_brand(p, 'second') from nile;
select isnt((select logo from list_brands('aswan')), (select logo from logo), 'a new logo gets a new address');
select admin_save_brand(p || '{"remove_logo":true}') from nile;
select is((select logo from list_brands('aswan')), null, 'and a logo can be removed');

-- Administrator
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000d';
select lives_ok($$select admin_set_role(' B@test.example ', 'moderator', true)$$, 'administrators grant roles by email');
select throws_ok($$select admin_set_role('unconfirmed@test.example', 'moderator', true)$$, 'P0002', null, 'but not to an unconfirmed address');
select throws_ok($$select admin_set_role('admin@test.example', 'admin', false)$$, 'P0001', 'last admin', 'the last administrator cannot be removed');

-- Visitors
set local role lamma_visitor;
set local lamma.viewer_id = '';
select throws_ok($$select * from home_feed()$$, '42501', null, 'visitors have no feed');
create function pg_temp.open_pages() returns text language sql as $$ select concat_ws(' ',
  (select count(*) from products p left join brands b on b.id = p.brand_id where b.slug = 'delta' and p.updated_at is not null),
  (select count(*) from product_images i join products p on p.id = i.product_id join brands b on b.id = p.brand_id where b.slug = 'delta'),
  (select count(*) from search_products(p_brand => 'delta')),
  (select count(*) from brands where slug = 'delta' and updated_at is not null)) $$;
select is(pg_temp.open_pages(), '2 0 2 1', 'they open a public brand and its products');
reset role;
update brands set listing = 'private' where slug = 'delta';
set local role lamma_visitor;
select is(pg_temp.open_pages(), '0 0 0 0', 'and nothing of a private one');
select is((select count(*) from products where status <> 'published')::int, 0, 'or of what nobody has published');
select throws_ok($$select * from saved_products$$, '42501', null, 'or of anybody''s library');

select finish();
