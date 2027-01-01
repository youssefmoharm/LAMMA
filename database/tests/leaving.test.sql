select plan(35);

delete from products; delete from brands; delete from merchants; delete from user_roles; delete from url_submissions; delete from reports;

-- A leaves. B stays. C moderates, D administers.
insert into accounts.users (id, email, email_verified, name) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', true, 'Amina'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', true, 'Basma'),
  ('00000000-0000-0000-0000-00000000000c', 'mod@test.example', true, 'Mod'),
  ('00000000-0000-0000-0000-00000000000d', 'admin@test.example', true, 'Admin');
insert into user_roles values ('00000000-0000-0000-0000-00000000000c', 'moderator'), ('00000000-0000-0000-0000-00000000000d', 'admin');
insert into accounts.sessions (user_id, token, expires_at, user_agent) values
  ('00000000-0000-0000-0000-00000000000a', 'secret-token', now() + interval '1 day', 'Test Browser'),
  ('00000000-0000-0000-0000-00000000000b', 'other-token', now() + interval '1 day', 'Other Browser');
insert into accounts.logins (user_id, provider_id, account_id, password) values ('00000000-0000-0000-0000-00000000000a', 'credential', 'a', 'secret-hash');
insert into accounts.codes (identifier, value, expires_at) values ('hashed', '00000000-0000-0000-0000-00000000000a', now() + interval '1 hour');
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'Known Shop', 'known.example');
insert into products (id, merchant_id, title, price, currency_code, last_verified_at, product_url, canonical_url, source, status, published_at) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Checked coat', 900, 'EGP', now(),
   'https://known.example/coat', 'https://known.example/coat', 'admin', 'published', now());

create function pg_temp.become(p text) returns void language sql as $$
  select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000' || p, true);
$$;
-- Adds a product by link as whoever is asking.
create function pg_temp.add(p_path text, p_title text) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := begin_submission('https://www.shop.example/' || p_path || '?utm_source=amina', 'https://shop.example/' || p_path, 'paste', 'product');
  perform finish_submission(v, 'extracted', '', '{"title":"From the page","images":["https://shop.example/1.jpg"]}');
  return save_submission(v, jsonb_build_object('title', p_title, 'brand', 'Typed brand', 'price', 10, 'currency_code', 'EGP', 'photo', 0));
end $$;
create function pg_temp.add_brand(p_site text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  v := begin_submission('https://' || p_site || '/?utm_source=amina', 'https://' || p_site || '/', 'paste', 'brand');
  perform finish_submission(v, 'partial', '', '{}');
  perform submit_brand(v, p_name);
end $$;
grant execute on function pg_temp.become(text), pg_temp.add(text, text), pg_temp.add_brand(text, text) to lamma_shopper;

set local role lamma_shopper;
select pg_temp.become('a');
select pg_temp.add('mine', 'Amina typed this');
select pg_temp.add('both', 'Amina typed this too');
select pg_temp.add('checked', 'Amina typed this as well');
select pg_temp.add_brand('alone.example', 'Amina''s name for it');
select pg_temp.add_brand('followed.example', 'Followed');
insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001');
insert into collections (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'Summer');
insert into collection_products (collection_id, user_id, product_id) select id, user_id, '30000000-0000-0000-0000-000000000001' from collections;
insert into collection_shares (collection_id, user_id) select id, user_id from collections;
insert into product_events (user_id, product_id, event) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'view');
insert into reports (reporter_id, product_id, reason, details) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'wrong_info', 'Call me, Amina');

select pg_temp.become('b');
select pg_temp.add('both', 'Basma typed this');
insert into reports (reporter_id, product_id, reason, details) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', 'other', 'Basma says');
reset role;
insert into user_followed_brands (user_id, brand_id) select '00000000-0000-0000-0000-00000000000b', id from brands where website_domain = 'followed.example';
-- Staff looked at one of A's products and published it.
update products set title = 'Staff title', status = 'published', published_at = now() where canonical_url = 'https://shop.example/checked';

-- A copy of everything
set local role lamma_shopper;
select pg_temp.become('a');
create temp table copy as select export_my_data() as d;
select is((select d -> 'account' ->> 'email' from copy), 'a@test.example', 'the copy names the account');
select is((select d -> 'account' -> 'sign_in_methods' from copy), '["password"]'::jsonb, 'and how it signs in');
select is((select d -> 'account' -> 'signed_in_devices' -> 0 ->> 'device' from copy), 'Test Browser', 'and where');
select is((select jsonb_array_length(d -> 'saved_products') from copy), 4, 'every saved product is in it');
select is((select d -> 'collections' -> 0 -> 'products' -> 0 ->> 'title' from copy), 'Checked coat', 'collections come with what is in them');
select is((select d -> 'collections' -> 0 -> 'shared_by_link' ->> 'shows_what_you_added' from copy), 'false', 'and say whether a link shares them');
select is((select d::text like '%' || h.key || '%' from copy, lateral (select key from collection_shares) h), false, 'without the key that opens them');
select is((select jsonb_array_length(d -> 'added_links') from copy), 5, 'so are the links');
select is((select jsonb_array_length(d -> 'followed_brands') from copy), 2, 'followed brands');
select is((select d -> 'reports' -> 0 ->> 'details' from copy), 'Call me, Amina', 'and reports, which cannot be read any other way');
select ok((select d::text !~ 'secret-token|secret-hash' from copy), 'no key to the account is in it');
select ok((select d::text !~ 'Basma|b@test.example|Other Browser' from copy), 'and nothing of anybody else''s');
select pg_temp.become('9');
select is(export_my_data(), null, 'somebody without an account gets nothing');
set local role lamma_visitor;
select throws_ok($$select export_my_data()$$, '42501', null, 'visitors cannot ask');

-- Staff see a suggestion, and not whose it is.
set local role lamma_shopper;
select pg_temp.become('c');
select throws_ok($$select submitted_by from product_sources$$, '42501', null, 'staff cannot read who sent a suggestion');
select is((select count(*) from product_sources)::int, 4, 'though they see all of them');

-- Leaving
set local role lamma_app;
select lives_ok($$delete from accounts.users where id = '00000000-0000-0000-0000-00000000000a'$$, 'the app deletes an account');
reset role;
select is((select count(*) from saved_products where user_id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*) from collections where user_id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*) from url_submissions where user_id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*) from product_events where user_id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*) from user_followed_brands where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint, 'the library goes');
select is((select count(*) from accounts.sessions where token = 'secret-token') + (select count(*) from accounts.logins where password = 'secret-hash')
  + (select count(*) from accounts.codes where value = '00000000-0000-0000-0000-00000000000a'), 0::bigint, 'so does every way in');
select is((select count(*) from product_sources where payload::text like '%Amina%')::int, 0, 'and what they typed about products');
select is((select count(*) from products where canonical_url = 'https://shop.example/mine')::int, 0, 'a page only they sent goes too');
select is((select count(*) from products where canonical_url = 'https://shop.example/both')::int, 1, 'one that somebody else saved stays');
select is((select product_url from products where canonical_url = 'https://shop.example/both'), 'https://shop.example/both', 'under its plain link');
select is((select title || ' ' || status from products where canonical_url = 'https://shop.example/checked'), 'Staff title published', 'so does one that staff published');
select is((select count(*) from products where id = '30000000-0000-0000-0000-000000000001')::int, 1, 'and everything LAMMA added');
select is((select count(*) from products where submitted_by is not null) + (select count(*) from brands where submitted_by is not null), 0::bigint, 'nothing says who added it');
select is((select name from brands where website_domain = 'alone.example'), 'alone.example', 'a brand''s name only they typed is dropped, and the brand stays');
select is((select name from brands where website_domain = 'followed.example'), 'Followed', 'a name others already see stays');
select is((select count(*) from brand_sources where source_url like '%amina%')::int, 0, 'pasted links are not kept as they were');
select results_eq($$select reason, details from reports order by reason$$, $$values ('other', 'Basma says'), ('wrong_info', null)$$, 'a report stays without its words, and others are untouched');
select is((select custom_title from saved_products where user_id = '00000000-0000-0000-0000-00000000000b'), 'Basma typed this', 'nobody else''s library changes');
select is((select count(*) from product_sources where payload ->> 'title' = 'Basma typed this')::int, 1, 'or suggestions');

-- LAMMA always has an administrator
set local role lamma_app;
select throws_ok($$delete from accounts.users where id = '00000000-0000-0000-0000-00000000000d'$$, 'P0001', 'last admin', 'the last administrator cannot leave');
reset role;
insert into user_roles values ('00000000-0000-0000-0000-00000000000b', 'admin');
set local role lamma_app;
select lives_ok($$delete from accounts.users where id = '00000000-0000-0000-0000-00000000000d'$$, 'with another one, they can');
select lives_ok($$delete from accounts.users where id = '00000000-0000-0000-0000-00000000000c'$$, 'and a moderator always can');

select finish();
