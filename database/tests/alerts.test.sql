select plan(34);

delete from products; delete from brands; delete from merchants; delete from user_roles; delete from url_submissions; delete from reports;

insert into accounts.users (id, email, email_verified, name, locale) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', true, 'Amina', 'en'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', true, 'Basma', 'ar'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.example', false, 'Camal', 'ar');
insert into merchants (id, name, domain) values ('20000000-0000-0000-0000-000000000001', 'Shop', 'shop.example');
insert into products (id, merchant_id, title, price, currency_code, last_verified_at, product_url, canonical_url, source, status, published_at) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Coat', 1000, 'EGP', now(), 'https://shop.example/coat', 'https://shop.example/coat', 'admin', 'published', now()),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Nobody saved it', 500, 'EGP', now(), 'https://shop.example/hat', 'https://shop.example/hat', 'admin', 'published', now()),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Has no price', null, null, null, 'https://shop.example/bag', 'https://shop.example/bag', 'admin', 'published', now());

create function pg_temp.become(p text) returns void language sql as $$
  select set_config('lamma.viewer_id', '00000000-0000-0000-0000-00000000000' || p, true);
$$;
grant execute on function pg_temp.become(text) to lamma_shopper;
-- Everything in a test happens at one moment, so earlier days are made by moving what is there back.
create function pg_temp.a_day_passes() returns void language sql as $$
  update product_observations set observed_at = observed_at - interval '1 day';
  update notifications set created_at = created_at - interval '1 day';
  update saved_products set created_at = created_at - interval '1 day';
  update price_checks set next_at = next_at - interval '1 day';
$$;
create function pg_temp.price(p numeric, p_product text default '1', p_stock availability default 'in_stock', p_currency text default 'EGP') returns integer
language sql as $$ select keeper_record_price(('30000000-0000-0000-0000-00000000000' || p_product)::uuid, p, null, p_currency, p_stock); $$;

-- Who may do what
select ok(not has_function_privilege('lamma_shopper', 'keeper_record_price(uuid, numeric, numeric, text, availability)', 'execute'), 'shoppers cannot record prices');
select ok(not has_function_privilege('lamma_shopper', 'keeper_unsent_alerts(integer)', 'execute'), 'shoppers cannot list addresses');
select ok(not has_function_privilege('lamma_visitor', 'my_alerts(integer)', 'execute'), 'visitors have no alerts');
select ok(not has_table_privilege('lamma_shopper', 'price_checks', 'select'), 'shoppers cannot see the checks');
set local role lamma_keeper;
select throws_ok('select * from saved_products', '42501', null, 'the job cannot read a library');
select throws_ok('select * from my_alerts()', '42501', null, 'or anybody''s alerts');
reset role;

-- What is due
insert into saved_products (user_id, product_id) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001');
set local role lamma_keeper;
select results_eq('select url from keeper_take_products(10, 10)', $$values ('https://shop.example/coat'), ('https://shop.example/hat')$$, 'saved products come first, and those without a price wait for a shopper');
select is((select count(*) from keeper_take_products(10, 10))::int, 0, 'a second run gets nothing');
reset role;
select pg_temp.a_day_passes();
select is((select count(*) from keeper_take_products(10, 1))::int, 1, 'no store gets more than its share');

-- Drops
select is(pg_temp.price(1000), 0, 'the first reading is only a start');
select pg_temp.a_day_passes();
select is(pg_temp.price(960), 0, 'four percent is not news');
select pg_temp.a_day_passes();
select is(pg_temp.price(700, p_stock => 'out_of_stock'), 0, 'neither is a price nobody can buy at');
select pg_temp.a_day_passes();
select is(pg_temp.price(100), 0, 'or one too low to believe');
select pg_temp.a_day_passes();
select is(pg_temp.price(900, p_currency => 'USD'), 0, 'or one in another currency');
select pg_temp.a_day_passes();
select is(pg_temp.price(800), 1, 'twenty percent is');
select is((select old_price from notifications), 1000::numeric, 'compared with the price when it was saved');
select pg_temp.a_day_passes();
select is(pg_temp.price(800), 0, 'and is told once');
select pg_temp.a_day_passes();
select is(pg_temp.price(780), 0, 'a little more is not news again');
select pg_temp.a_day_passes();
select is(pg_temp.price(700), 1, 'a lot more is');
select is((select max(old_price) from notifications where old_price < 1000), 800::numeric, 'compared with what they were told last');
select pg_temp.a_day_passes();
select pg_temp.price(2000);
select pg_temp.a_day_passes();
select is(pg_temp.price(1000), 0, 'raising a price first does not make a sale');
select pg_temp.a_day_passes();
select is(pg_temp.price(700), 1, 'a price that comes back down is news again');

-- What the shopper sees
set local role lamma_shopper;
select pg_temp.become('a');
select results_eq('select title, old_price, new_price, later_price, is_new from my_alerts(1)', $$values ('Coat'::text, 1000::numeric, 700::numeric, null::numeric, true)$$, 'the alert states both prices');
select pg_temp.become('b');
select is((select count(*) from my_alerts())::int, 0, 'nobody else sees it');
reset role;
select pg_temp.a_day_passes();
select pg_temp.price(950);
select pg_temp.become('a');
select is((select later_price from my_alerts(1)), 950::numeric, 'it says when the price has changed since');

-- Personal products
create function pg_temp.add(p_who text, p_price numeric) returns uuid language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.become(p_who);
  v := begin_submission('https://shop.example/dress', 'https://shop.example/dress', 'paste', 'product');
  perform finish_submission(v, 'extracted', '', '{"title":"Dress","price":600,"currency":"EGP","images":[]}');
  return save_submission(v, jsonb_build_object('title', 'My dress', 'price', p_price, 'currency_code', 'EGP'));
end $$;
create temp table dress as select pg_temp.add('b', 600) as id;
select pg_temp.add('c', 450);
select pg_temp.a_day_passes();
select is(keeper_record_price((select id from dress), 480, null, 'EGP', 'in_stock'), 2, 'the page''s own price is where a pasted link starts');
select is((select custom_price from saved_products where user_id = '00000000-0000-0000-0000-00000000000b'), 480::numeric, 'a price read from the page follows the store');
select is((select custom_price from saved_products where user_id = '00000000-0000-0000-0000-00000000000c'), 450::numeric, 'a price the shopper typed stays');

-- The email
select results_eq('select email, locale, title, old_price, new_price from keeper_unsent_alerts(10)',
  $$values ('b@test.example'::text, 'ar'::text, 'My dress'::text, 600::numeric, 480::numeric)$$, 'only fresh alerts go out, to confirmed addresses');
select keeper_alerts_emailed(array(select alert_id from keeper_unsent_alerts(10)));
select is((select count(*) from keeper_unsent_alerts(10))::int, 0, 'and only once');

-- Choices
update user_preferences set notify_price_changes = false where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.a_day_passes();
select is(keeper_record_price((select id from dress), 300, null, 'EGP', 'in_stock'), 1, 'whoever turned them off is not told');
delete from saved_products where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.become('b');
select is((select count(*) from my_alerts())::int, 0, 'an alert goes when the product is no longer saved');

-- Stores that do not answer
select keeper_price_failed((select id from dress), 'blocked');
select ok((select next_at from price_checks where product_id = (select id from dress)) between now() + interval '40 hours' and now() + interval '15 days', 'a failure waits longer');
delete from accounts.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000000a')::int, 0, 'alerts leave with the account');
