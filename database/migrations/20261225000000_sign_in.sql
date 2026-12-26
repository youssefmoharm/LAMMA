-- Who connects to the database, and the tables behind signing in.

-- The app connects as lamma_app, which can reach the accounts schema and
-- nothing else. To read or write anything of LAMMA's it steps into one of the
-- other two roles, inside a transaction that says who is asking. Code that
-- forgets to do so gets nothing, rather than everything.
--
-- lamma_app cannot log in until it is given a password. That happens outside
-- the migrations, so that no password is ever written down here.
do $$
declare r text;
begin
  -- Roles belong to the whole server, so another database may have made them.
  foreach r in array array['lamma_visitor', 'lamma_shopper', 'lamma_app'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin', r);
    end if;
  end loop;
end $$;
grant lamma_visitor, lamma_shopper to lamma_app with inherit false, set true;
alter role lamma_app set statement_timeout = '10s';
alter role lamma_app set idle_in_transaction_session_timeout = '30s';

create schema extensions;
create schema private;
create schema accounts;
revoke all on schema public from public;
grant usage on schema public, private to lamma_visitor, lamma_shopper;
grant usage on schema accounts to lamma_app;

-- Nothing is open by default, functions included.
alter default privileges revoke execute on functions from public;

-- The signed-in shopper, or null for a visitor.
create function private.viewer_id() returns uuid
language sql stable parallel safe set search_path = '' as $$
  select nullif(current_setting('lamma.viewer_id', true), '')::uuid;
$$;
grant execute on function private.viewer_id() to lamma_visitor, lamma_shopper;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Written by the sign-in library (apps/web/src/lib/auth). No shopper, visitor
-- or member of staff can read these tables.
-- ---------------------------------------------------------------------------

create table accounts.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) <= 254),
  -- Until this is true the address may belong to somebody else.
  email_verified boolean not null default false,
  name text not null,
  image text,
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column accounts.users.locale is 'The language the account was opened in. The profile holds the current one.';

create table accounts.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references accounts.users (id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on accounts.sessions (user_id);
create index on accounts.sessions (expires_at);

-- The ways into one account: a password, Google, or both.
create table accounts.logins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references accounts.users (id) on delete cascade,
  provider_id text not null,
  account_id text not null,
  password text,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index on accounts.logins (user_id);
comment on column accounts.logins.password is 'A salted scrypt hash.';

-- One-time codes: password links, and sign-ins on their way back from Google.
create table accounts.codes (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on accounts.codes (identifier);
create index on accounts.codes (expires_at);

-- How often something was tried lately. The key is a keyed hash of an address
-- or a network, so this table names nobody.
create table accounts.attempts (
  key text primary key,
  count integer not null,
  resets_at timestamptz not null
);
create index on accounts.attempts (resets_at);

grant select, insert, update, delete on all tables in schema accounts to lamma_app;
