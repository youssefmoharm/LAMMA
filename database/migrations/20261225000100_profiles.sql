-- Profiles, roles and preferences.
-- Authorisation lives here, in the database. Every table has RLS enabled and
-- every privilege is granted explicitly; nothing is exposed by default.

create type public.app_role as enum ('moderator', 'admin');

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
  id uuid primary key references accounts.users (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text check (char_length(display_name) between 1 and 60),
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  country_code text not null default 'EG' references public.countries (code),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.user_profiles.onboarded_at is 'Set when onboarding is finished or skipped.';

create trigger user_profiles_touch before update on public.user_profiles
  for each row execute function private.touch_updated_at();

-- Redrawn as a small WebP before it gets here. Each photo gets a new id, so
-- that a browser can keep the one it has.
create table public.user_avatars (
  user_id uuid primary key references accounts.users (id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  photo bytea not null check (octet_length(photo) between 1 and 262144)
);

create table public.user_roles (
  user_id uuid not null references accounts.users (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
comment on table public.user_roles is 'Written only by admin_set_role. Shoppers can read their own rows.';

create table public.user_preferences (
  user_id uuid primary key references accounts.users (id) on delete cascade,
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
  select exists (select 1 from public.user_roles where user_id = (select private.viewer_id()));
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select private.viewer_id()) and role = 'admin'
  );
$$;

grant execute on function private.is_staff(), private.is_admin() to lamma_visitor, lamma_shopper;

-- Every account gets a profile and preferences in the same transaction as sign-up.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_profiles (id, display_name, locale)
    values (new.id, nullif(left(btrim(new.name), 60), ''), new.locale);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;
create trigger users_profile after insert on accounts.users
  for each row execute function private.handle_new_user();

alter table public.countries enable row level security;
alter table public.user_profiles enable row level security;
alter table public.user_avatars enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_preferences enable row level security;

grant select on public.countries to lamma_visitor, lamma_shopper;
grant select on public.user_profiles to lamma_shopper;
grant update (username, display_name, locale, country_code, onboarded_at)
  on public.user_profiles to lamma_shopper;
grant select, delete, insert (user_id, photo), update (id, photo) on public.user_avatars to lamma_shopper;
grant select on public.user_roles to lamma_shopper;
grant select on public.user_preferences to lamma_shopper;
grant update (notify_new_products, notify_price_changes, notify_availability, notify_promotions)
  on public.user_preferences to lamma_shopper;

create policy "Countries are public" on public.countries for select using (true);

create policy "Read own profile" on public.user_profiles for select to lamma_shopper
  using (id = (select private.viewer_id()));
create policy "Update own profile" on public.user_profiles for update to lamma_shopper
  using (id = (select private.viewer_id())) with check (id = (select private.viewer_id()));

create policy "Own avatar" on public.user_avatars for all to lamma_shopper
  using (user_id = (select private.viewer_id())) with check (user_id = (select private.viewer_id()));

create policy "Read own roles" on public.user_roles for select to lamma_shopper
  using (user_id = (select private.viewer_id()));

create policy "Read own preferences" on public.user_preferences for select to lamma_shopper
  using (user_id = (select private.viewer_id()));
create policy "Update own preferences" on public.user_preferences for update to lamma_shopper
  using (user_id = (select private.viewer_id())) with check (user_id = (select private.viewer_id()));
