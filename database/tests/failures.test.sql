select plan(13);

insert into accounts.users (id, email, name) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', 'Amina'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', 'Basma');
insert into user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000b', 'moderator');
delete from operations.failures;

-- The app counts failures.
set local role lamma_app;
select lives_ok($$insert into operations.failures (key, place, route, message, times, last_at) values ('one', 'page', '/[locale]/home', 'Broken', 2, now())$$, 'the app records a failure');
select lives_ok($$insert into operations.failures (key, hour, place, route, message, times, last_at) values
  ('one', date_trunc('hour', now(), 'UTC') - interval '5 hours', 'page', '/[locale]/home', 'Broken', 3, now() - interval '5 hours'),
  ('old', now() - interval '40 days', 'email', null, 'Forgotten', 1, now() - interval '40 days')$$, 'and older ones');
select throws_ok($$insert into operations.failures (key, place, message) values ('one', 'page', 'Again')$$, '23505', null, 'once an hour for each kind');
select throws_ok($$insert into operations.failures (key, place, message) values ('two', 'elsewhere', 'x')$$, '23514', null, 'in a place that is known');
select throws_ok($$insert into operations.failures (key, place, message) values ('two', 'page', repeat('x', 301))$$, '23514', null, 'and in few words');

-- Nobody reads the table itself.
set local role lamma_visitor;
select throws_ok($$select * from operations.failures$$, '42501', null, 'visitors cannot read failures');
select throws_ok($$select * from admin_failures()$$, '42501', null, 'or ask for them');
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
select throws_ok($$select * from operations.failures$$, '42501', null, 'neither can shoppers');
select throws_ok($$select * from admin_failures()$$, '42501', 'staff only', 'or ask for them');
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000b';
select throws_ok($$select * from operations.failures$$, '42501', null, 'staff cannot read the table either');
select is((select count(*) from admin_failures())::int, 1, 'they see each failure once, from the last 30 days');
select is((select times from admin_failures()), 5::bigint, 'counted over every hour');
select is((select last_at from admin_failures()), now(), 'with the last time it happened');

select finish();
