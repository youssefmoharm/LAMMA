select plan(35);

delete from products; delete from brands; delete from merchants;

insert into accounts.users (id, email, name, email_verified) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', 'A', true),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', 'B', true);
insert into brands (id, slug, name, status, listing) values
  ('10000000-0000-0000-0000-000000000001', 'nile', 'Nile', 'published', 'public'),
  ('10000000-0000-0000-0000-000000000002', 'quiet', 'Quiet', 'published', 'private');
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'shop.example', 'shop.example');
insert into products (id, brand_id, merchant_id, title, product_url, canonical_url, source, status, published_at)
select ('30000000-0000-0000-0000-00000000000' || n)::uuid, brand::uuid, '20000000-0000-0000-0000-000000000001', title,
  'https://shop.example/' || n || '?me=secret', 'https://shop.example/' || n, 'admin', status::record_status, now()
from (values
  (1, '10000000-0000-0000-0000-000000000001', 'Tote', 'published'),
  (2, '10000000-0000-0000-0000-000000000002', 'Quiet hoodie', 'published'),
  (3, null, null, 'pending'),
  (4, null, 'Taken down', 'rejected'),
  (5, null, 'Loose scarf', 'published')
) as v (n, brand, title, status);
insert into product_images (id, product_id, url) values
  ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'https://shop.example/1.jpg');
-- A holds all five. Nobody but A has described the third and the fourth.
insert into saved_products (user_id, product_id) select '00000000-0000-0000-0000-00000000000a', id from products;
update saved_products set custom_title = 'My find ' || right(product_id::text, 1), custom_image_url = 'https://shop.example/mine.jpg',
  custom_price = 900, custom_currency_code = 'EGP', custom_price_at = now(), custom_url = 'https://shop.example/3?me=secret',
  custom_description = 'secret', note = 'secret', custom_brand_name = 'Typed', custom_brand_id = '10000000-0000-0000-0000-000000000002'
  where right(product_id::text, 1) in ('3', '4');
insert into collections (id, user_id, name) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Summer'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Gifts');
insert into collection_products (collection_id, user_id, product_id)
  select '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', id from products;

-- What a link shows, written as "listed / own"
create temp table link (key uuid);
grant all on link to lamma_visitor, lamma_shopper;
create function pg_temp.shown() returns text language sql as $$
  select concat(
    (select string_agg(right(id::text, 1), '' order by id) from shared_products((select key from link))), ' / ',
    (select string_agg(right(product_id::text, 1), '' order by product_id) from shared_finds((select key from link)))) $$;
grant execute on function pg_temp.shown() to lamma_visitor, lamma_shopper;

-- The owner
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
select results_eq($$select * from my_collection_sharing('40000000-0000-0000-0000-000000000001')$$,
  $$values (null::uuid, false, 2::bigint, 1::bigint, 2::bigint)$$, 'a collection starts private, and says what a link would show');
select throws_ok($$insert into collection_shares (collection_id, user_id, key) values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', gen_random_uuid())$$,
  '42501', null, 'nobody chooses a key');
select lives_ok($$insert into collection_shares (collection_id, user_id) values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a')$$, 'the owner makes a link');
insert into link select key from my_collection_sharing('40000000-0000-0000-0000-000000000001');
select isnt((select key from link), null, 'and gets its key');
select throws_ok($$update collection_shares set key = gen_random_uuid()$$, '42501', null, 'which cannot be changed');
select is((select key from my_collection_sharing('40000000-0000-0000-0000-000000000002')), null, 'the other collection stays private');

-- A visitor
set local role lamma_visitor;
set local lamma.viewer_id = '';
select is(pg_temp.shown(), '15 / ', 'a visitor sees only what LAMMA shows to everybody');
select results_eq($$select * from shared_collection((select key from link))$$,
  $$values ('Summer'::text, 2::bigint, '50000000-0000-0000-0000-000000000001'::text)$$, 'with a count that hides nothing behind it');
select is(shared_photo((select key from link), '30000000-0000-0000-0000-000000000003'), null, 'and no photo of the owner''s');
select throws_ok($$select * from collection_shares$$, '42501', null, 'visitors cannot list links');
select throws_ok($$select * from my_collection_sharing('40000000-0000-0000-0000-000000000001')$$, '42501', null, 'or ask what a link hides');
select throws_ok($$select * from private.shared_items((select key from link))$$, '42501', null, 'or reach the rule behind it');
select is((select count(*) from shared_collection(gen_random_uuid()))::int, 0, 'a guessed key opens nothing');
select is((select count(*) from shared_collection('40000000-0000-0000-0000-000000000001'))::int, 0, 'nor does the collection''s own id');
select is((select count(*) from shared_collection(null))::int, 0, 'nor does no key at all');

-- Another shopper, who follows the private brand
reset role;
insert into user_followed_brands (user_id, brand_id) values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000002');
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000b';
select is(pg_temp.shown(), '15 / ', 'a shopper sees the same as a visitor');
select is((select count(*) from collection_shares)::int, 0, 'and not the link itself');
select is((select count(*) from my_collection_sharing('40000000-0000-0000-0000-000000000001'))::int, 0, 'nor what it hides');
select throws_ok($$insert into collection_shares (collection_id, user_id) values ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'B cannot share A''s collection as A');
select throws_ok($$insert into collection_shares (collection_id, user_id) values ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b')$$,
  '23503', null, 'or as B');
update collection_shares set includes_own = true;
delete from collection_shares;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
select results_eq($$select key, includes_own from collection_shares$$, $$select key, false from link$$, 'and changes nothing about it');

-- The owner adds their own finds
update collection_shares set includes_own = true;
set local role lamma_visitor;
set local lamma.viewer_id = '';
select is(pg_temp.shown(), '15 / 3', 'the owner''s finds show once they say so, but not what staff took down');
select results_eq($$select title, has_photo, brand_slug, brand_name, url from shared_finds((select key from link))$$,
  $$values ('My find 3'::text, true, null::text, 'Typed'::text, 'https://shop.example/3'::text)$$, 'with the plain link, and without naming a private brand''s page');
select is((select f::text from shared_finds((select key from link)) f) ~ 'secret|900', false, 'and without price, note or description');
select is(shared_photo((select key from link), '30000000-0000-0000-0000-000000000003'), 'https://shop.example/mine.jpg', 'their photo opens');
select is(shared_photo((select key from link), '30000000-0000-0000-0000-000000000004'), null, 'and no other');
select is((select item_count from shared_collection((select key from link)))::int, 3, 'the count follows');

-- What staff take down leaves the link too
reset role;
update brands set status = 'archived' where slug = 'nile';
update products set status = 'rejected' where right(id::text, 1) = '3';
set local role lamma_visitor;
select is(pg_temp.shown(), '5 / ', 'an archived brand and a rejected product are gone from it');
reset role;
update brands set status = 'published' where slug = 'nile';

-- Stopping
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
delete from collection_shares;
set local role lamma_visitor;
set local lamma.viewer_id = '';
select is((select count(*) from shared_collection((select key from link)))::int, 0, 'a link stops when its owner says so');
select is(pg_temp.shown(), ' / ', 'with everything it showed');
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
insert into collection_shares (collection_id, user_id) values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a');
select isnt((select key from collection_shares), (select key from link), 'sharing again makes a new link');
update link set key = (select key from collection_shares);
select is(pg_temp.shown(), '15 / ', 'which starts without the owner''s finds');
delete from collections where id = '40000000-0000-0000-0000-000000000001';
select is((select count(*) from shared_collection((select key from link)))::int, 0, 'deleting the collection stops its link');
insert into collection_shares (collection_id, user_id) values ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a');
update link set key = (select key from collection_shares);
select is((select count(*) from shared_collection((select key from link)))::int, 1, 'an empty collection can be shared');
reset role;
delete from accounts.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*) from shared_collection((select key from link)))::int, 0, 'and deleting the account stops them all');

select finish();
