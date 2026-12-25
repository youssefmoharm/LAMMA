-- Accounts: profiles, roles, preferences.
-- Authorisation lives here, in the database. Every table has RLS enabled and
-- every privilege is granted explicitly; nothing is exposed by default.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

create type public.app_role as enum ('moderator', 'admin');

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Countries keep market assumptions in data rather than in code.
create table public.countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name_en text not null,
  name_ar text not null,
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  is_market boolean not null default false
);
comment on column public.countries.is_market is 'True where LAMMA is offered to shoppers. Brands may originate anywhere.';

insert into public.countries (code, name_en, name_ar, currency_code, is_market)
values ('EG', 'Egypt', 'مصر', 'EGP', true);

create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text check (char_length(display_name) between 1 and 60),
  avatar_path text,
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  country_code text not null default 'EG' references public.countries (code),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The avatar must live in the owner's own storage folder.
  check (avatar_path is null or avatar_path like id::text || '/%')
);
comment on column public.user_profiles.onboarded_at is 'Set when onboarding is finished or skipped.';

create trigger user_profiles_touch before update on public.user_profiles
  for each row execute function private.touch_updated_at();

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
comment on table public.user_roles is 'Written only with the service role. Clients can read their own rows.';

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  notify_new_products boolean not null default true,
  notify_price_changes boolean not null default true,
  notify_availability boolean not null default true,
  notify_promotions boolean not null default false,
  updated_at timestamptz not null default now()
);

create trigger user_preferences_touch before update on public.user_preferences
  for each row execute function private.touch_updated_at();

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()));
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

grant execute on function private.is_staff(), private.is_admin() to anon, authenticated;

-- Every account gets a profile and preferences in the same transaction as sign-up.
-- Sign-up metadata is user-controlled, so it is validated and never trusted for roles.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.user_profiles (id, display_name, locale)
  values (
    new.id,
    nullif(left(btrim(coalesce(meta ->> 'display_name', meta ->> 'full_name', '')), 60), ''),
    case when meta ->> 'locale' in ('ar', 'en') then meta ->> 'locale' else 'ar' end
  );
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

alter table public.countries enable row level security;
alter table public.user_profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_preferences enable row level security;

grant select on public.countries to anon, authenticated;
grant select on public.user_profiles to authenticated;
grant update (username, display_name, avatar_path, locale, country_code, onboarded_at)
  on public.user_profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.user_preferences to authenticated;
grant update (notify_new_products, notify_price_changes, notify_availability, notify_promotions)
  on public.user_preferences to authenticated;

create policy "Countries are public" on public.countries for select using (true);

create policy "Read own profile" on public.user_profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "Update own profile" on public.user_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Read own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own preferences" on public.user_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Update own preferences" on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
