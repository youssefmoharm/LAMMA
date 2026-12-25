select plan(20);

-- The app's own login reaches the sign-in tables and nothing else.
select ok(not pg_has_role('lamma_app', 'lamma_shopper', 'usage'), 'the app does not have a shopper''s rights by default');
select ok(pg_has_role('lamma_app', 'lamma_shopper', 'set') and pg_has_role('lamma_app', 'lamma_visitor', 'set'), 'it can step into a shopper''s or a visitor''s role');
select ok(not pg_has_role('lamma_app', current_user, 'set'), 'but not into the owner''s');
select is((select count(*) from pg_roles where rolname like 'lamma\_%' and rolname <> current_user
  and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb))::int, 0, 'none of the three roles has special powers');
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private', 'migrations') and c.relkind in ('r', 'v', 'S')
    and has_table_privilege('lamma_app', c.oid, 'select, insert, update, delete'))::int, 0, 'it has no rights to LAMMA''s own tables');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('lamma_app', p.oid, 'execute'))::int, 0, 'or functions');

set local role lamma_app;
select throws_ok($$select * from public.products$$, '42501', null, 'forgetting to say who is asking reads nothing');
select lives_ok($$insert into accounts.users (id, email, name, locale) values ('00000000-0000-0000-0000-00000000000a', 'a@test.example', 'Amina', 'en')$$, 'the app opens an account');
select throws_ok($$insert into accounts.users (email, name) values ('A@test.example', 'Copy')$$, '23514', null, 'an address is stored one way only');
select throws_ok($$insert into accounts.users (email, name) values ('a@test.example', 'Copy')$$, '23505', null, 'and once');
select throws_ok($$insert into accounts.users (email, name, locale) values ('b@test.example', 'B', 'fr')$$, '23514', null, 'in a language LAMMA speaks');
insert into accounts.sessions (user_id, token, expires_at) values ('00000000-0000-0000-0000-00000000000a', 'secret', now() + interval '1 day');

-- Nobody else reaches them.
set local role lamma_shopper;
set local lamma.viewer_id = '00000000-0000-0000-0000-00000000000a';
select is((select display_name || ' ' || locale from user_profiles), 'Amina en', 'the new account has its profile');
select throws_ok($$select * from accounts.users$$, '42501', null, 'shoppers cannot read accounts');
select throws_ok($$select * from accounts.sessions$$, '42501', null, 'or sessions');
set local lamma.viewer_id = '';
select is(private.viewer_id(), null, 'an empty viewer is nobody');
select is((select count(*) from user_profiles)::int, 0, 'and sees no profile');
set local role lamma_visitor;
select throws_ok($$select * from accounts.users$$, '42501', null, 'visitors cannot read accounts');
select throws_ok($$select count(*) from saved_products$$, '42501', null, 'or anybody''s library');

-- Closing an account
set local role lamma_app;
select lives_ok($$delete from accounts.users where id = '00000000-0000-0000-0000-00000000000a'$$, 'an account can be deleted');
reset role;
select is((select count(*) from user_profiles where id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*) from accounts.sessions where token = 'secret'), 0::bigint, 'and takes its profile and sessions with it');

select finish();
