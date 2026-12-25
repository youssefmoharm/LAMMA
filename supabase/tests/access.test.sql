begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(35);

-- Fixtures: two shoppers and one admin.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', '{"locale":"en","display_name":"  Amina  ","role":"admin"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', '{"locale":"xx"}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.example', '{}');
insert into user_roles values ('00000000-0000-0000-0000-00000000000c', 'admin');

insert into brands (id, slug, name, status, submitted_by) values
  ('10000000-0000-0000-0000-000000000001', 't-public', 'Public', 'published', null),
  ('10000000-0000-0000-0000-000000000002', 't-pending', 'Pending', 'pending', '00000000-0000-0000-0000-00000000000a');
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'Shop', 'shop.example');
insert into products (id, merchant_id, title, product_url, canonical_url, source, status, published_at, submitted_by) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Shared', 'https://shop.example/1', 'https://shop.example/1', 'admin', 'published', now(), null),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Private to A', 'https://shop.example/2', 'https://shop.example/2', 'user_submitted', 'pending', null, '00000000-0000-0000-0000-00000000000a');
insert into product_images (product_id, url) values ('30000000-0000-0000-0000-000000000002', 'https://shop.example/2.jpg');
insert into url_submissions (user_id, submitted_url, canonical_url, domain, channel, status, product_id, details, details_at) values
  ('00000000-0000-0000-0000-00000000000a', 'https://shop.example/2', 'https://shop.example/2', 'shop.example', 'paste', 'extracted',
   '30000000-0000-0000-0000-000000000002', '{"title":"Private to A"}', now());

select is((select display_name from user_profiles where id = '00000000-0000-0000-0000-00000000000a'), 'Amina', 'sign-up creates a trimmed profile');
select is((select locale from user_profiles where id = '00000000-0000-0000-0000-00000000000b'), 'ar', 'an unknown locale falls back to Arabic');
select is((select count(*) from user_preferences where user_id::text like '00000000-0000-0000-0000-00000000000_')::int, 3, 'sign-up creates preferences');
select is((select count(*) from user_roles where user_id = '00000000-0000-0000-0000-00000000000a')::int, 0, 'sign-up metadata cannot grant a role');

select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity)::int, 0, 'every public table has RLS enabled');

-- Shopper A
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is((select count(*) from user_profiles)::int, 1, 'A sees only their own profile');
select lives_ok($$select complete_onboarding(
  array(select id from product_categories where slug in ('men','bags')),
  array['10000000-0000-0000-0000-000000000001']::uuid[])$$, 'A completes onboarding');
select is((select count(*) from user_interests)::int, 2, 'onboarding stores interests');
select is((select count(*) from user_followed_brands)::int, 1, 'onboarding stores follows');
select isnt((select onboarded_at from user_profiles), null, 'onboarding is marked complete');
select throws_ok($$insert into user_followed_brands values ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000002')$$, '42501', null, 'a pending brand cannot be followed');
select throws_ok($$insert into user_roles values ('00000000-0000-0000-0000-00000000000a','admin')$$, '42501', null, 'A cannot make themselves an admin');
select throws_ok($$update user_profiles set created_at = now()$$, '42501', null, 'system columns are not writable');
select throws_ok($$update user_profiles set avatar_path = '00000000-0000-0000-0000-00000000000b/x.png'$$, '23514', null, 'an avatar must be in the owner''s folder');
select throws_ok($$select submitted_by from products$$, '42501', null, 'who submitted a product is not readable');
select is((select count(*) from products where canonical_url like 'https://shop.example/%')::int, 2, 'A sees published and own submitted products');
select throws_ok($$insert into saved_products (user_id, product_id, custom_price, custom_currency_code) values
  ('00000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000002', 950, 'EGP')$$, '42501', null, 'personal details are written by the pipeline only');
select lives_ok($$insert into saved_products (user_id, product_id) values
  ('00000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000002')$$, 'A saves their product');
select lives_ok($$insert into collections (id, user_id, name) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','Summer')$$, 'A creates a collection');
select lives_ok($$insert into collection_products (collection_id, user_id, product_id) values
  ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000002')$$, 'A files the saved product');
select throws_ok($$insert into collection_products (collection_id, user_id, product_id) values
  ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000001')$$, '23503', null, 'an unsaved product cannot be filed');
select throws_ok($$insert into products (merchant_id, title, product_url, canonical_url, source) values
  ('20000000-0000-0000-0000-000000000001','x','https://shop.example/9','https://shop.example/9','admin')$$, '42501', null, 'clients cannot write catalogue products');

-- Shopper B
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*) from saved_products)::int, 0, 'B cannot see A''s saves');
select is((select count(*) from collections)::int, 0, 'B cannot see A''s collections');
select is((select count(*) from user_interests)::int, 0, 'B cannot see A''s interests');
select is((select count(*) from products where canonical_url like 'https://shop.example/%')::int, 1, 'B cannot see A''s unpublished product');
select is((select count(*) from product_images where product_id = '30000000-0000-0000-0000-000000000002')::int, 0, 'nor its image');
select throws_ok($$insert into saved_products (user_id, product_id) values
  ('00000000-0000-0000-0000-00000000000b','30000000-0000-0000-0000-000000000002')$$, '42501', null, 'B cannot save a product they cannot see');
select throws_ok($$insert into collection_products (collection_id, user_id, product_id) values
  ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','30000000-0000-0000-0000-000000000001')$$, '23503', null, 'B cannot add to A''s collection');
select throws_ok($$insert into user_followed_brands values ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000001')$$, '42501', null, 'B cannot follow on behalf of A');

-- Admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
select is((select count(*) from brands where slug like 't-%')::int, 2, 'staff see pending brands');

-- Signed out
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*) from brands where slug like 't-%')::int, 1, 'visitors see published brands only');
select throws_ok($$select * from user_profiles$$, '42501', null, 'visitors cannot read profiles');
select throws_ok($$select complete_onboarding('{}','{}')$$, '42501', null, 'visitors cannot run onboarding');

-- Evidence rule
reset role;
select throws_ok($$insert into notifications (user_id, type, product_id) values
  ('00000000-0000-0000-0000-00000000000a','price_change','30000000-0000-0000-0000-000000000001')$$, '23514', null, 'a price notice needs a recorded reading');

select * from finish();
rollback;
