-- Catalogue: categories, merchants, brands, products and where each fact came from.

create type public.source_type as enum (
  'user_submitted',   -- saved directly by a shopper
  'merchant_feed',    -- authorised merchant feed or API
  'public_metadata',  -- read from a public product page
  'admin',            -- entered by LAMMA staff
  'merchant'          -- supplied by a participating merchant
);
create type public.record_status as enum ('pending', 'published', 'rejected', 'archived');
create type public.verification_status as enum ('unverified', 'verified');
create type public.availability as enum ('unknown', 'in_stock', 'out_of_stock');

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  parent_id uuid references public.product_categories (id) on delete restrict,
  name_en text not null,
  name_ar text not null,
  sort_order smallint not null default 0,
  is_interest boolean not null default false
);
create index on public.product_categories (parent_id);
comment on column public.product_categories.is_interest is 'Offered during onboarding.';

insert into public.product_categories (slug, name_en, name_ar, sort_order, is_interest) values
  ('women',       'Women''s Fashion',  'أزياء نسائية',     10, true),
  ('men',         'Men''s Fashion',    'أزياء رجالية',     20, true),
  ('sneakers',    'Shoes & Sneakers',  'أحذية وسنيكرز',    30, true),
  ('streetwear',  'Streetwear',        'ستريت وير',        40, true),
  ('sportswear',  'Sportswear',        'ملابس رياضية',     50, true),
  ('bags',        'Bags',              'شنط',              60, true),
  ('accessories', 'Accessories',       'إكسسوارات',        70, true),
  ('luxury',      'Luxury Fashion',    'أزياء فاخرة',      80, true);

-- A merchant sells; a brand makes. One shop can carry many brands.
create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  domain text not null unique check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+\.[a-z0-9-]+$'),
  country_code text references public.countries (code),
  verification public.verification_status not null default 'unverified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  name_ar text,
  description_en text,
  description_ar text,
  website_url text check (website_url ~ '^https?://'),
  website_domain text unique check (website_domain = lower(website_domain)),
  origin_country_code text references public.countries (code),
  status public.record_status not null default 'pending',
  verification public.verification_status not null default 'unverified',
  is_featured boolean not null default false,
  submitted_by uuid references accounts.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.brands (status, is_featured desc, name);
create index on public.brands (origin_country_code) where status = 'published';
create index on public.brands (submitted_by);

-- Official logos, redrawn as small WebPs. A new logo gets a new id, so that
-- everyone can keep the one they have.
create table public.brand_logos (
  brand_id uuid primary key references public.brands (id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  photo bytea not null check (octet_length(photo) between 1 and 262144)
);

create table public.brand_categories (
  brand_id uuid not null references public.brands (id) on delete cascade,
  category_id uuid not null references public.product_categories (id) on delete cascade,
  primary key (brand_id, category_id)
);
create index on public.brand_categories (category_id);

create table public.brand_sources (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  source public.source_type not null,
  source_url text,
  retrieved_at timestamptz not null default now()
);
create index on public.brand_sources (brand_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands (id) on delete set null,
  merchant_id uuid not null references public.merchants (id) on delete restrict,
  title text check (char_length(title) between 1 and 300),
  description text,
  product_url text not null check (product_url ~ '^https?://'),
  canonical_url text not null unique check (canonical_url ~ '^https?://'),
  price numeric(12, 2) check (price >= 0),
  original_price numeric(12, 2),
  currency_code text check (currency_code ~ '^[A-Z]{3}$'),
  availability public.availability not null default 'unknown',
  source public.source_type not null,
  status public.record_status not null default 'pending',
  is_featured boolean not null default false,
  last_verified_at timestamptz,
  submitted_by uuid references accounts.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (price is null or currency_code is not null),
  check (original_price is null or (price is not null and original_price > price)),
  -- A shared product needs a title, and may only state a price or stock level
  -- that somebody or something actually checked.
  check (status <> 'published' or (title is not null and published_at is not null)),
  check ((price is null and availability = 'unknown') or last_verified_at is not null)
);
comment on table public.products is
  'Shared facts only. A shopper''s corrections belong in saved_products and never change this row.';
comment on column public.products.product_url is 'The link exactly as received. Used for attribution.';
comment on column public.products.canonical_url is 'Normalised link, used to recognise the same product twice.';
create index on public.products (published_at desc, id) where status = 'published';
create index on public.products (brand_id, published_at desc) where status = 'published';
create index on public.products (merchant_id);
create index on public.products (submitted_by);

create table public.product_category_links (
  product_id uuid not null references public.products (id) on delete cascade,
  category_id uuid not null references public.product_categories (id) on delete cascade,
  primary key (product_id, category_id)
);
create index on public.product_category_links (category_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url text not null check (url ~ '^https://'),
  position smallint not null default 0,
  width integer check (width > 0),
  height integer check (height > 0),
  unique (product_id, position)
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null,
  size text,
  color text,
  availability public.availability not null default 'unknown',
  unique (product_id, label)
);

create table public.product_sources (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  source public.source_type not null,
  source_url text,
  payload jsonb,
  retrieved_at timestamptz not null default now()
);
create index on public.product_sources (product_id, retrieved_at desc);

-- Append-only price and stock readings. This is the evidence behind any
-- "price changed" or "back in stock" message.
create table public.product_observations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  product_source_id uuid not null references public.product_sources (id) on delete cascade,
  price numeric(12, 2) check (price >= 0),
  currency_code text check (currency_code ~ '^[A-Z]{3}$'),
  availability public.availability not null default 'unknown',
  observed_at timestamptz not null default now(),
  check (price is null or currency_code is not null)
);
create index on public.product_observations (product_id, observed_at desc);
create index on public.product_observations (product_source_id);

create trigger merchants_touch before update on public.merchants
  for each row execute function private.touch_updated_at();
create trigger brands_touch before update on public.brands
  for each row execute function private.touch_updated_at();
create trigger products_touch before update on public.products
  for each row execute function private.touch_updated_at();
