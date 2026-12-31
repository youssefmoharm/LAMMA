select plan(41);

delete from products; delete from brands; delete from merchants; delete from user_roles;
insert into accounts.users (id, email, name, email_verified) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', 'A', true),
  ('00000000-0000-0000-0000-00000000000c', 'mod@test.example', 'Mod', true);
insert into user_roles values ('00000000-0000-0000-0000-00000000000c', 'moderator');
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'Shop', 'shop.example');
insert into products (id, merchant_id, title, product_url, canonical_url, price, original_price, currency_code, availability, source, status, published_at, last_verified_at) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Tote', 'https://shop.example/1', 'https://shop.example/1',
    500, 700, 'EGP', 'in_stock', 'admin', 'published', now(), now() - interval '20 days');
insert into products (id, merchant_id, product_url, canonical_url, source) values
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'https://shop.example/2', 'https://shop.example/2', 'user_submitted');

-- Recording what a store said
create function pg_temp.record(price numeric, stock availability, original numeric default null, n integer default 1) returns uuid language sql as $$
  select admin_record_reading(('30000000-0000-0000-0000-00000000000' || n)::uuid, price, original, case when price is not null then 'EGP' end, stock)
$$;
create function pg_temp.age() returns integer language sql as $$
  select extract(day from now() - last_verified_at)::int from products where id::text like '%01'
$$;
grant execute on all functions in schema pg_temp to public;
set local role lamma_shopper;
select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000a', true);
select throws_ok('select pg_temp.record(1, ''in_stock'')', '42501', null, 'shoppers cannot record a price');
select ok(not has_function_privilege('lamma_shopper', 'private.record_reading(uuid, source_type, numeric, numeric, text, availability)', 'execute'), 'nor reach the function behind it');
select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000c', true);
select is(pg_temp.record(null, 'unknown'), null, 'an answer that says nothing leaves no trace');
select isnt(pg_temp.record(null, 'out_of_stock'), null, 'stock alone is worth recording');
select results_eq('select price, availability::text, pg_temp.age() from products where id::text like ''%01''', $$values (500::numeric, 'out_of_stock'::text, 20)$$, 'the known price stays, and keeps the date it was checked');
select isnt(pg_temp.record(450, 'in_stock', 600), null, 'a new price is recorded');
select results_eq('select price, original_price, pg_temp.age() from products where id::text like ''%01''', 'values (450::numeric, 600::numeric, 0)', 'and shown with today''s date');
select is(pg_temp.record(450, 'in_stock', 400), (select id from product_observations where price = 450), 'the same answer again returns the same reading');
select is((select count(*) from product_observations)::int, 2, 'and adds no row');
select is((select original_price from products where id::text like '%01'), null, 'a price before the discount must be higher');
select isnt(pg_temp.record(300, 'in_stock', null, 2), null, 'works for a product nobody reviewed yet');
select is((select status::text from products where id::text like '%02'), 'pending', 'which stays unpublished');
select throws_ok('select pg_temp.record(1, ''in_stock'', null, 9)', 'P0002', null, 'a product that is gone is an error');

-- Reviewing brands
reset role;
insert into brands (id, slug, name, website_url, website_domain, status, listing, verification) values
  ('10000000-0000-0000-0000-000000000001', 'nile', 'Nile', 'https://nile.example', 'nile.example', 'published', 'private', 'unverified'),
  ('10000000-0000-0000-0000-000000000002', 'nile-two', 'NILE', 'https://nile-two.example', 'nile-two.example', 'published', 'public', 'unverified'),
  ('10000000-0000-0000-0000-000000000003', 'old', 'Old', 'https://old.example', 'old.example', 'published', 'public', 'verified'),
  ('10000000-0000-0000-0000-000000000004', 'gone', 'Gone', 'https://gone.example', 'gone.example', 'archived', 'public', 'unverified');
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001');
create function pg_temp.queue() returns text language sql as $$ select string_agg(slug, ' ') from admin_brand_queue() $$;
create function pg_temp.discover() returns text language sql as $$ select string_agg(slug, ' ' order by slug) from discover_brands() $$;
grant execute on all functions in schema pg_temp to public;
set local role lamma_visitor;
select set_config('lamma.viewer_id', '', true);
select is(pg_temp.discover(), 'nile-two old', 'visitors meet public brands only');
set local role lamma_shopper;
select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000a', true);
select is(pg_temp.discover(), 'nile nile-two old', 'a follower meets their own brand too');
select throws_ok('select * from admin_brand_queue()', '42501', null, 'shoppers cannot open the queue');
select throws_ok($$select admin_review_brand('10000000-0000-0000-0000-000000000001', 'verified')$$, '42501', null, 'or give a badge');
select throws_ok('select * from admin_brand_reviews(null)', '42501', null, 'or read who checked what');
select throws_ok('select * from brand_reviews', '42501', null, 'not from the table either');
select throws_ok('select * from admin_duplicates()', '42501', null, 'or see duplicates');
select throws_ok('select admin_merge_products(null, null)', '42501', null, 'or merge');
select throws_ok('select admin_keep_both(null, null)', '42501', null, 'or settle a pair');
select throws_ok('select admin_archive_product(null)', '42501', null, 'or archive');
select throws_ok('select * from admin_review_counts()', '42501', null, 'or count');
select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000c', true);
select is(pg_temp.queue(), 'nile-two old nile', 'staff see public brands first, also a badge nobody can account for');
select is((select same_name from admin_brand_queue() where slug = 'nile'), array['nile-two.example'], 'with others of the same name');
select throws_ok($$select admin_review_brand('10000000-0000-0000-0000-000000000001', 'great')$$, '22023', null, 'only known decisions');
select admin_review_brand('10000000-0000-0000-0000-000000000001', 'verified');
select admin_review_brand('10000000-0000-0000-0000-000000000002', 'held');
select admin_review_brand('10000000-0000-0000-0000-000000000003', 'verified');
select is(pg_temp.queue(), null, 'a decision takes a brand off the queue');
select results_eq($$select slug, listing::text, verification::text from brands where slug in ('nile', 'nile-two') order by slug$$,
  $$values ('nile', 'public', 'verified'), ('nile-two', 'held', 'unverified')$$, 'verified goes public with a badge, held does neither');
select results_eq($$select decision, reviewer from admin_brand_reviews('10000000-0000-0000-0000-000000000003')$$, $$values ('verified', 'mod@test.example')$$, 'and says who decided, once');
select is((select count(*) from admin_brand_reviews('10000000-0000-0000-0000-000000000002'))::int, 1, 'one decision is one row');

-- The same product twice
reset role;
insert into products (id, brand_id, merchant_id, title, product_url, canonical_url, source, status, published_at)
select ('30000000-0000-0000-0000-00000000001' || n)::uuid, brand::uuid, '20000000-0000-0000-0000-000000000001', title, url, url, 'admin', status::record_status, now()
from (values
  (1, null, 'Tee A', 'https://shop.example/products/tee', 'published'),
  (2, null, 'Tee B', 'https://eg.shop.example/en/collections/new/products/tee?variant=5', 'published'),
  (3, null, null, 'https://shop.example/ar/products/tee', 'pending'),
  (4, '10000000-0000-0000-0000-000000000001', 'أحمد شنطة', 'https://shop.example/a?id=1', 'published'),
  (5, '10000000-0000-0000-0000-000000000001', 'احمد شنطه', 'https://shop.example/a?id=2', 'published'),
  (6, '10000000-0000-0000-0000-000000000002', 'احمد شنطه', 'https://shop.example/b', 'published')) as v (n, brand, title, url, status);
create function pg_temp.pairs() returns text language sql as $$
  select string_agg(right(first_id::text, 1) || right(second_id::text, 1) || ' ' || reason, ', ' order by first_id, second_id) from admin_duplicates()
$$;
create function pg_temp.product(n integer) returns uuid language sql as $$ select ('30000000-0000-0000-0000-00000000001' || n)::uuid $$;
insert into saved_products (user_id, product_id, custom_title) values
  ('00000000-0000-0000-0000-00000000000a', pg_temp.product(2), null), ('00000000-0000-0000-0000-00000000000c', pg_temp.product(2), 'Mine');
insert into collections (id, user_id, name) values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Trip');
insert into collection_products (collection_id, user_id, product_id) values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', pg_temp.product(2));
grant execute on all functions in schema pg_temp to public;
set local role lamma_shopper;
select is(pg_temp.pairs(), '12 link, 13 link, 23 link, 45 title', 'finds one page behind several links, and one name within a brand');
select admin_keep_both(pg_temp.product(5), pg_temp.product(4));
select is(pg_temp.pairs(), '12 link, 13 link, 23 link', 'two different products are not offered again');
select throws_ok('select admin_merge_products(pg_temp.product(3), pg_temp.product(1))', 'P0002', null, 'an unpublished product cannot replace a published one');
select admin_merge_products(pg_temp.product(1), pg_temp.product(2));
select admin_merge_products(pg_temp.product(1), pg_temp.product(3));
select is(pg_temp.pairs(), null, 'merging settles the pair');
select results_eq('select duplicates from admin_review_counts()', 'values (0)', 'and the count follows');
reset role;
select is((select status::text from products where id = pg_temp.product(2)), 'archived', 'the other one is archived, not deleted');
select results_eq($$select right(product_id::text, 1), custom_title from saved_products where product_id::text like '%01_' order by 1$$,
  $$values ('1', null), ('2', 'Mine')$$, 'whoever saved it has the kept one, and personal copies stay');
select is((select product_id from collection_products), pg_temp.product(1), 'in the same collection');

-- Saving a product keeps its photos
set local role lamma_shopper;
create function pg_temp.save(photos jsonb) returns text language plpgsql as $$
begin
  perform admin_save_product(jsonb_build_object('id', pg_temp.product(6), 'title', 'Bag', 'product_url', 'https://shop.example/b', 'canonical_url', 'https://shop.example/b',
    'merchant_name', 'Shop', 'merchant_domain', 'shop.example', 'availability', 'unknown', 'status', 'published', 'is_featured', false, 'category_ids', '[]'::jsonb, 'image_urls', photos));
  return (select string_agg(right(url, 1), '' order by position) from product_images where product_id = pg_temp.product(6));
end $$;
select is(pg_temp.save('["https://p.example/a", "https://p.example/b"]'), 'ab', 'photos are stored in order');
create temp table before on commit drop as select id from product_images where url = 'https://p.example/b';
select is(pg_temp.save('["https://p.example/b", "https://p.example/c"]') || (select count(*) from before join product_images using (id)), 'bc1', 'and keep their address through a change');
select finish();
