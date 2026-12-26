-- A shopper's own library: interests, follows, saves, collections, activity.

create table public.user_interests (
  user_id uuid not null references accounts.users (id) on delete cascade,
  category_id uuid not null references public.product_categories (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, category_id)
);
create index on public.user_interests (category_id);

create table public.user_followed_brands (
  user_id uuid not null references accounts.users (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, brand_id)
);
create index on public.user_followed_brands (brand_id);
create index on public.user_followed_brands (user_id, created_at desc);

create table public.saved_products (
  user_id uuid not null references accounts.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  -- Personal corrections, shown only to this shopper.
  custom_title text check (char_length(custom_title) between 1 and 300),
  custom_image_url text check (custom_image_url ~ '^https://'),
  custom_price numeric(12, 2) check (custom_price >= 0),
  custom_currency_code text check (custom_currency_code ~ '^[A-Z]{3}$'),
  custom_brand_name text check (char_length(custom_brand_name) between 1 and 120),
  custom_category_id uuid references public.product_categories (id) on delete set null,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id),
  check (custom_price is null or custom_currency_code is not null)
);
create index on public.saved_products (user_id, created_at desc);
create index on public.saved_products (product_id);
create index on public.saved_products (custom_category_id);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references accounts.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index collections_name_per_user on public.collections (user_id, lower(btrim(name)));

-- The two composite keys make it impossible to put someone else's saved
-- product, or an unsaved product, into a collection.
create table public.collection_products (
  collection_id uuid not null,
  user_id uuid not null,
  product_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (collection_id, product_id),
  foreign key (collection_id, user_id) references public.collections (id, user_id) on delete cascade,
  foreign key (user_id, product_id) references public.saved_products (user_id, product_id) on delete cascade
);
create index on public.collection_products (user_id, product_id);
create index on public.collection_products (collection_id, created_at desc);

create type public.product_event_type as enum ('view', 'outbound_click', 'share');
create table public.product_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references accounts.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  event public.product_event_type not null,
  created_at timestamptz not null default now()
);
create index on public.product_events (user_id, created_at desc);
create index on public.product_events (product_id, created_at desc);

-- Every pasted or shared link, including those that could not be read.
create type public.submission_status as enum ('received', 'extracted', 'partial', 'unsupported', 'failed');
create table public.url_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references accounts.users (id) on delete cascade,
  submitted_url text not null check (char_length(submitted_url) <= 2048),
  channel text not null check (channel in ('paste', 'web_share', 'ios_share', 'android_share')),
  status public.submission_status not null default 'received',
  failure_reason text,
  product_id uuid references public.products (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.url_submissions (user_id, created_at desc);
create index on public.url_submissions (status, created_at desc);
create index on public.url_submissions (product_id);

create type public.notification_type as enum
  ('new_product', 'new_collection', 'price_change', 'unavailable', 'promotion');
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references accounts.users (id) on delete cascade,
  type public.notification_type not null,
  brand_id uuid references public.brands (id) on delete cascade,
  product_id uuid references public.products (id) on delete cascade,
  observation_id uuid references public.product_observations (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (brand_id is not null or product_id is not null),
  -- No price or stock message can exist without a recorded reading behind it.
  check (type not in ('price_change', 'unavailable')
         or (product_id is not null and observation_id is not null))
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (brand_id);
create index on public.notifications (product_id);
create index on public.notifications (observation_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references accounts.users (id) on delete set null,
  brand_id uuid references public.brands (id) on delete cascade,
  product_id uuid references public.products (id) on delete cascade,
  reason text not null check (reason in ('wrong_info', 'broken_link', 'counterfeit', 'inappropriate', 'other')),
  details text check (char_length(details) <= 1000),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(brand_id, product_id) = 1)
);
create index on public.reports (created_at desc) where resolved_at is null;
create index on public.reports (reporter_id);
create index on public.reports (brand_id);
create index on public.reports (product_id);

-- Phase 5 and 6 foundations. Nobody but the owner can reach these tables.
create table public.merchant_integrations (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants (id) on delete cascade,
  kind text not null check (kind in ('api', 'feed', 'affiliate')),
  endpoint_url text check (endpoint_url ~ '^https://'),
  secret_name text,
  is_active boolean not null default false,
  authorised_at timestamptz,
  created_at timestamptz not null default now(),
  check (not is_active or authorised_at is not null)
);
comment on column public.merchant_integrations.secret_name is
  'Name of the setting that holds the secret. Never store the credential itself here.';
create index on public.merchant_integrations (merchant_id);

create table public.affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.merchant_integrations (id) on delete restrict,
  product_id uuid references public.products (id) on delete set null,
  user_id uuid references accounts.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.affiliate_clicks (integration_id, created_at desc);
create index on public.affiliate_clicks (product_id);
create index on public.affiliate_clicks (user_id);

create trigger saved_products_touch before update on public.saved_products
  for each row execute function private.touch_updated_at();
create trigger collections_touch before update on public.collections
  for each row execute function private.touch_updated_at();
