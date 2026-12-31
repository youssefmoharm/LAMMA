select plan(87);

delete from products; delete from brands; delete from merchants; delete from user_roles; delete from url_submissions; delete from reports;

insert into accounts.users (id, email, name) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', 'A'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', 'B'),
  ('00000000-0000-0000-0000-00000000000c', 'mod@test.example', 'Mod');
insert into user_roles values ('00000000-0000-0000-0000-00000000000c', 'moderator');
insert into brands (id, slug, name, name_ar, website_domain, status) values
  ('10000000-0000-0000-0000-000000000001', 'nile', 'Nile', 'النيل', 'nile.example', 'published'),
  ('10000000-0000-0000-0000-000000000002', 'gone', 'Gone', null, 'gone.example', 'rejected');
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'Known Shop', 'known.example');
insert into products (id, merchant_id, title, price, currency_code, last_verified_at, product_url, canonical_url, source, status, published_at) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Checked coat', 900, 'EGP', now(),
   'https://known.example/coat', 'https://known.example/coat', 'admin', 'published', now());

create temp table ids (name text primary key, id uuid);
grant all on ids to lamma_shopper;
create function pg_temp.id(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.become(p text) returns void language sql as $$
  select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000' || p, true);
$$;

grant execute on function pg_temp.id(text), pg_temp.become(text) to lamma_shopper;

select ok(not has_function_privilege('lamma_visitor', 'public.begin_submission(text, text, text, text)', 'execute'), 'visitors cannot submit links');
select ok(not has_function_privilege('lamma_visitor', 'public.save_submission(uuid, jsonb)', 'execute'), 'visitors cannot save submissions');
select ok(not has_function_privilege('lamma_shopper', 'private.admin_catalogue_counts()', 'execute'), 'the inner count stays private');

-- Shopper A reads and saves a link
set local role lamma_shopper;
select pg_temp.become('a');
insert into ids select 'coat', begin_submission('https://www.shop.example/coat?utm_source=x', 'https://shop.example/coat', 'paste', 'product');
select is((select domain from url_submissions where id = pg_temp.id('coat')), 'shop.example', 'the domain comes from the link itself');
select throws_ok($$select begin_submission('https://shop.example/a', 'https://other.example/a', 'paste', 'product')$$, '22023', null, 'a link cannot pose as another site');
select throws_ok($$select begin_submission('https://user:pw@shop.example/a', 'https://shop.example/a', 'paste', 'product')$$, '22023', null, 'links with a login are refused');
select throws_ok($$select begin_submission('javascript:alert(1)', 'https://shop.example/a', 'paste', 'product')$$, '22023', null, 'only web links are accepted');
select throws_ok($$insert into url_submissions (user_id, submitted_url, channel) values ('00000000-0000-0000-0000-00000000000a', 'https://x.example', 'paste')$$, '42501', null, 'submissions cannot be written directly');
select throws_ok($$select save_submission(pg_temp.id('coat'), '{"title":"Early"}')$$, 'P0002', null, 'a link cannot be saved before it is read');
select lives_ok($$select finish_submission(pg_temp.id('coat'), 'extracted', null,
  '{"title":"Wool coat","description":"Warm","images":["https://shop.example/1.jpg","https://shop.example/2.jpg"]}', 'https://evil.example/coat')$$, 'reading is recorded');
select is((select canonical_url from url_submissions where id = pg_temp.id('coat')), 'https://shop.example/coat', 'a page cannot claim an address on another site');
select throws_ok($$select finish_submission(pg_temp.id('coat'), 'extracted', null, '{}')$$, 'P0002', null, 'a reading is recorded once');
select throws_ok($$select save_submission(pg_temp.id('coat'), '{"title":"  "}')$$, '22023', null, 'a title is needed');
insert into collections (id, user_id, name) values ('40000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Winter');
insert into ids select 'product', save_submission(pg_temp.id('coat'), jsonb_build_object('title', 'My coat', 'price', 1200, 'currency_code', 'EGP',
  'photo', 1, 'brand', 'النيل', 'category_id', (select id from product_categories where slug = 'women'), 'collection_id', '40000000-0000-0000-0000-00000000000a'));
select results_eq($$select title, photo, price, brand_slug, is_personal, is_new, is_listed, merchant_name from my_saved()$$,
  $$values ('My coat'::text, 'saved-' || pg_temp.id('product'), 1200::numeric, 'nile'::text, true, false, true, 'shop.example'::text)$$, 'the card shows the personal details');
select is((select custom_image_url from saved_products), 'https://shop.example/2.jpg', 'the chosen photo is kept');
select is((select custom_url from saved_products), 'https://www.shop.example/coat?utm_source=x', 'the original link is kept');
select isnt((select custom_price_at from saved_products), null, 'the price has a date');
select is((select count(*) from products where id = pg_temp.id('product') and title is null and price is null and status = 'pending')::int, 1, 'the shared product states nothing a shopper claimed');
select is((select count(*) from my_saved('النيل'))::int, 1, 'personal details can be searched');
select is((select count(*) from my_saved(p_brand => '10000000-0000-0000-0000-000000000001'))::int, 1, 'and filtered by brand');
select is((select array_agg(name order by name) from my_saved_facets()), array['Nile', 'Women''s Fashion'], 'and counted in the filters');
select is((select covers from my_collections()), array['saved-' || pg_temp.id('product')], 'and shown on the collection');
select is((select count(*) from product_sources)::int, 0, 'shoppers cannot read what others sent');
select throws_ok($$update saved_products set custom_image_url = 'https://x.example/y.jpg'$$, '42501', null, 'details cannot be written around the pipeline');

-- Correcting, removing and putting back
select lives_ok($$select save_submission(pg_temp.id('coat'), '{"title":"Better title","price":1200,"currency_code":"EGP","brand":"Unknown Label"}')$$, 'details can be corrected');
select results_eq($$select title, photo, brand_slug, brand_name from my_saved()$$, $$values ('Better title'::text, null::text, null::text, 'Unknown Label'::text)$$, 'the correction replaces the first version');
delete from saved_products;
insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000a', pg_temp.id('product'));
select is((select title from my_saved()), 'Better title', 'undoing a removal brings the details back');
select is(add_submission_photo(pg_temp.id('coat'), 'https://cdn.example/3.jpg'), 2, 'a photo can be added');
select throws_ok($$select add_submission_photo(pg_temp.id('coat'), 'http://cdn.example/3.jpg')$$, '22023', null, 'photos need https');

-- A short link that leads to a shop
insert into ids select 'short', begin_submission('https://short.example/x', 'https://short.example/x', 'paste', 'product');
select finish_submission(pg_temp.id('short'), 'partial', 'incomplete', '{"title":"Hat"}', 'https://shop.example/hat', 'https://shop.example/hat?ref=1');
select save_submission(pg_temp.id('short'), '{"title":"Hat"}');
select is((select custom_url from saved_products where custom_title = 'Hat'), 'https://shop.example/hat?ref=1', 'a short link is saved as the shop it leads to');
select is((select merchant_name from my_saved('hat')), 'shop.example', 'under that shop''s name');

-- A link to something LAMMA already lists
insert into ids select 'known', begin_submission('https://known.example/coat', 'https://known.example/coat', 'paste', 'product');
select finish_submission(pg_temp.id('known'), 'extracted', null, '{"title":"Fake"}');
select is(save_submission(pg_temp.id('known'), '{"title":"Fake","price":1,"currency_code":"EGP"}'), '30000000-0000-0000-0000-000000000001', 'a listed product is recognised');
select is((select price from my_saved() where id = '30000000-0000-0000-0000-000000000001'), 900::numeric, 'and keeps its checked price');

-- Shopper B
select pg_temp.become('b');
select is((select count(*) from url_submissions)::int, 0, 'B cannot see A''s links');
select is((select count(*) from products where status = 'pending')::int, 0, 'B cannot see A''s product');
select is((select count(*) from merchants where domain = 'shop.example')::int, 0, 'or the shop only A has used');
select throws_ok($$insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000b', pg_temp.id('product'))$$, '42501', null, 'B cannot save it by its id');
select throws_ok($$select save_submission(pg_temp.id('coat'), '{"title":"Mine now"}')$$, 'P0002', null, 'B cannot use A''s submission');
insert into ids select 'b-coat', begin_submission('https://shop.example/coat', 'https://shop.example/coat', 'web_share', 'product');
select finish_submission(pg_temp.id('b-coat'), 'failed', 'blocked', null);
select is(save_submission(pg_temp.id('b-coat'), '{"title":"B''s coat"}'), pg_temp.id('product'), 'the same page is one product');
select is((select title from my_saved()), 'B''s coat', 'with B''s own details');
select throws_ok(format($$select save_submission(%L, '{"title":"x","collection_id":"40000000-0000-0000-0000-00000000000a"}')$$, pg_temp.id('b-coat')), '23503', null, 'B cannot file into A''s collection');

-- Brands
select is((select slug from find_brand('shop.nile.example')), 'nile', 'a shop address finds its brand');
select is((select count(*) from find_brand('%'))::int, 0, 'wildcards find nothing');
reset role;
insert into brands (id, slug, name, website_domain, status) values
  ('10000000-0000-0000-0000-0000000000a1', 'platform', 'Platform', 'platform.example', 'published'),
  ('10000000-0000-0000-0000-0000000000a2', 'one-seller', 'One seller', 'one.seller.example', 'published'),
  ('10000000-0000-0000-0000-0000000000a3', 'com-eg', 'Everything Egyptian', 'com.eg', 'published'),
  ('10000000-0000-0000-0000-0000000000a4', 'cotton', 'Cotton', 'cotton.com.eg', 'published');
set local role lamma_shopper;
select is((select count(*) from find_brand('another.platform.example')) + (select count(*) from find_brand('seller.example')), 0::bigint, 'a platform does not stand for its shops, nor a shop for its platform');
select is((select count(*) from find_brand('linen.com.eg')) + (select count(*) from find_brand('shop.com.eg')), 0::bigint, 'nobody can claim every address under com.eg');
select is((select slug from find_brand('eg.cotton.com.eg')), 'cotton', 'a brand under it is still one brand');
reset role;
delete from brands where id::text like '%-0000000000a_';
set local role lamma_shopper;
select is((select slug from find_brand('gone.example')), null, 'an unpublished brand is not named');
insert into ids select 'brand', begin_submission('https://www.delta.example/about', 'https://delta.example/about', 'paste', 'brand');
select finish_submission(pg_temp.id('brand'), 'extracted', null, '{"title":"Delta"}');
select is(submit_brand(pg_temp.id('brand'), 'Dleta'), 'published', 'a new brand needs nobody''s approval');
select results_eq('select name from my_brands()', $$values ('Dleta'::text)$$, 'and is followed at once');
select is((select count(*) from list_brands('Dleta'))::int, 1, 'whoever added it finds it');
select pg_temp.become('a');
select results_eq($$select status::text, slug, name from find_brand('delta.example')$$, $$values ('published'::text, null::text, null::text)$$, 'a name nobody checked is not shown to others');
select is((select count(*) from brands where slug = 'delta-example')::int, 0, 'nor is the brand by its address');
select throws_ok($$insert into user_followed_brands (user_id, brand_id) select '00000000-0000-0000-0000-00000000000a', id from find_brand('delta.example')$$, '42501', null, 'or followed by its id');
select throws_ok($$insert into reports (reporter_id, brand_id, reason) select '00000000-0000-0000-0000-00000000000a', id, 'other' from find_brand('delta.example')$$, '42501', null, 'or reported');
reset role;
insert into products (id, brand_id, merchant_id, title, product_url, canonical_url, source, status, published_at)
  select '30000000-0000-0000-0000-0000000000dd', b.id, m.id, 'Dleta scarf', 'https://delta.example/s', 'https://delta.example/s', 'admin', 'published', now()
  from brands b, merchants m where b.slug = 'delta-example' limit 1;
set local role lamma_shopper;
select is((select count(*) from products where title = 'Dleta scarf') + (select count(*) from search_products(p_brand => 'delta-example')), 0::bigint, 'its products have no page either');
insert into ids select 'guess', begin_submission('https://shop.example/guess', 'https://shop.example/guess', 'paste', 'product');
select finish_submission(pg_temp.id('guess'), 'partial', 'incomplete', '{}');
select save_submission(pg_temp.id('guess'), '{"title":"Guess","brand":"dleta"}');
select results_eq($$select brand_name, brand_slug from my_saved('guess')$$, $$values ('dleta'::text, null::text)$$, 'typing its name does not lead to it');
delete from saved_products where custom_title = 'Guess';
insert into ids select 'brand-a', begin_submission('https://delta.example/', 'https://delta.example/', 'paste', 'brand');
select finish_submission(pg_temp.id('brand-a'), 'failed', 'blocked', null);
select is((select count(*) from list_brands('Dleta'))::int, 0, 'and the brand is not in their lists');
select is((select count(*) from suggested_brands(24) where name = 'Dleta')::int, 0, 'or suggestions');
select is((select count(*) from home_feed(p_limit => 240) where title = 'Dleta scarf') + (select count(*) from search_products('Dleta scarf')), 0::bigint, 'and neither are its products');
select is((select count(*) from search_products(p_brand => 'delta-example'))::int, 1, 'except on the brand''s own page, once they send its site too');
select is((select count(*) from shop_categories() where cover like '%://%')::int, 0, 'category photos are keys, not shop addresses');
select pg_temp.become('b');
select is((select count(*) from home_feed(p_limit => 240) where title = 'Dleta scarf') + (select count(*) from search_products('Dleta scarf')), 2::bigint, 'its followers have them');
select pg_temp.become('a');
select is(submit_brand(pg_temp.id('brand-a'), 'Rude name'), 'published', 'a second person joins the same brand');
select results_eq($$select name from my_brands() where slug = 'delta-example'$$, $$values ('Dleta'::text)$$, 'and cannot rename it');
insert into ids select 'brand-named', begin_submission('https://delta.example/', 'https://delta.example/', 'paste', 'brand');
select finish_submission(pg_temp.id('brand-named'), 'extracted', null, '{"title":"Delta","siteName":"Delta"}');
select submit_brand(pg_temp.id('brand-named'), '-');
select results_eq($$select name from my_brands() where slug = 'delta-example'$$, $$values ('Delta'::text)$$, 'the site''s own word can');

-- Going public without staff
reset role;
create function pg_temp.listing() returns text language sql as $$ select listing::text from public.brands where slug = 'delta-example' $$;
create function pg_temp.follow(who text) returns void language sql as $$
  insert into public.user_followed_brands (user_id, brand_id)
    select ('00000000-0000-0000-0000-00000000000' || who)::uuid, id from public.brands where slug = 'delta-example' $$;
create function pg_temp.person(who text, address text, confirmed boolean, age interval) returns void language sql as $$
  insert into accounts.users (id, email, name, email_verified, created_at)
    values (('00000000-0000-0000-0000-00000000000' || who)::uuid, address, who, confirmed, now() - age) $$;
update accounts.users set email_verified = true, created_at = now() - interval '2 days' where id::text like '00000000-0000-0000-0000-00000000000_';
update accounts.users set email = 'nour.ali@gmail.com' where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.person('d', 'd@test.example', false, '2 days'), pg_temp.person('e', 'nourali+2@googlemail.com', true, '2 days'),
  pg_temp.person('f', 'f@test.example', true, '1 hour'), pg_temp.person('1', 'g@test.example', true, '2 days');
select is(pg_temp.listing(), 'private', 'two followers are not enough');
select pg_temp.follow('d');
select is(pg_temp.listing(), 'private', 'an unconfirmed account does not count');
select pg_temp.follow('e');
select is(pg_temp.listing(), 'private', 'nor does a second spelling of one mailbox');
select pg_temp.follow('f');
select is(pg_temp.listing(), 'private', 'nor an account opened today');
insert into brands (id, slug, name, name_ar, status) values ('10000000-0000-0000-0000-00000000000f', 'real-delta', 'Real', 'DELTA', 'published');
update accounts.users set created_at = now() - interval '2 days' where id = '00000000-0000-0000-0000-00000000000f';
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000f');
select is(pg_temp.listing(), 'private', 'a copy of a public brand''s name stays out');
update brands set status = 'archived' where slug = 'real-delta';
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001');
select is(pg_temp.listing(), 'private', 'also when staff took that brand down');
delete from brands where slug = 'real-delta';
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-00000000000f', '10000000-0000-0000-0000-000000000001');
select is(pg_temp.listing(), 'public', 'three confirmed people put it in front of everyone, at the next follow of any brand');
select isnt((select auto_listed_at from brands where slug = 'delta-example'), null, 'and staff can tell that nobody checked it');
set local role lamma_visitor;
set local lamma.viewer_id = '';
select is((select count(*) from list_brands('Delta'))::int, 1, 'visitors included');
reset role;
update brands set listing = 'held' where slug = 'delta-example';
set local role lamma_visitor;
select is((select count(*) from brands where slug = 'delta-example')::int, 0, 'staff can take it off again');
reset role;
delete from user_followed_brands where user_id = '00000000-0000-0000-0000-00000000000f' and brand_id = (select id from brands where slug = 'delta-example');
select pg_temp.follow('f');
select is(pg_temp.listing(), 'held', 'and followers do not undo that');
delete from user_followed_brands where user_id = '00000000-0000-0000-0000-00000000000b';
set local role lamma_shopper;
select pg_temp.become('b');
select lives_ok($$insert into user_followed_brands (user_id, brand_id) select '00000000-0000-0000-0000-00000000000b', id from brands where slug = 'delta-example'$$, 'whoever sent its site can follow it again');
reset role;
set local role lamma_shopper;
select pg_temp.become('a');

-- Reports
select lives_ok($$insert into reports (reporter_id, product_id, reason) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'wrong_info')$$, 'a product can be reported');
select throws_ok($$insert into reports (reporter_id, product_id, reason) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'other')$$, '23505', null, 'once per person while it is open');
select throws_ok($$select * from admin_reports()$$, '42501', null, 'shoppers cannot read reports');
select throws_ok($$select * from admin_failed_links()$$, '42501', null, 'or failed links');

-- Limits
select throws_ok($$select begin_submission('https://many.example/' || n, 'https://many.example/' || n, 'paste', 'product') from generate_series(1, 30) as n$$, 'P0001', 'too many links', 'one person cannot flood a shop');

-- Staff
select pg_temp.become('c');
select is((select array_agg(payload ->> 'title' order by payload ->> 'title') from product_sources), array['B''s coat', 'Guess', 'Hat', 'My coat'], 'staff see what each shopper first sent');
select results_eq('select target_name, reason from admin_reports()', $$values ('Checked coat'::text, 'wrong_info'::text)$$, 'staff see the report');
select admin_resolve_report((select id from admin_reports()));
select is((admin_overview() ->> 'open_reports')::int, 0, 'and can close it');
select is((select sum(attempts) from admin_failed_links())::int, 4, 'staff see which shops could not be read');
reset role;
update products set title = 'Wool coat', status = 'published', published_at = now() where id = pg_temp.id('product');
set local role lamma_shopper;
select pg_temp.become('a');
select results_eq($$select title, is_personal from my_saved(p_query => 'wool')$$, $$values ('Wool coat'::text, false)$$, 'once published, everyone sees the shared facts');

select finish();
