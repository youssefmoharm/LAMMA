select plan(13);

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
select finish();
