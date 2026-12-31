-- Reviewing the catalogue: one way to record what a store said, a record of who
-- checked each brand, products listed twice, and the brands that Discover shows.
-- Nothing here holds a shopper up: staff look at what is already there.

-- ---------------------------------------------------------------------------
-- Prices read again from the store
-- ---------------------------------------------------------------------------

-- The only place that writes a reading somebody did not type. Returns the
-- observation that now stands for the product, or null when nothing was read.
-- It checks no role, so it is granted to nobody: each caller wraps it.
create function private.record_reading(
  p_product uuid, p_source public.source_type, p_price numeric, p_original numeric, p_currency text, p_availability public.availability
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_product public.products;
  v_last public.product_observations;
  v_source uuid;
  v_price numeric := case when p_currency is not null then p_price end;
  v_currency text := case when p_price is not null then p_currency end;
begin
  select * into v_product from public.products where id = p_product for update;
  if not found then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if v_price is null and p_availability = 'unknown' then
    return null;
  end if;

  select * into v_last from public.product_observations where product_id = p_product order by observed_at desc, id limit 1;
  -- The same answer again only moves the date, or a daily check would add a row a day.
  if v_last.id is null or (v_last.price, v_last.currency_code, v_last.availability) is distinct from (v_price, v_currency, p_availability) then
    insert into public.product_sources (product_id, source, source_url)
      values (p_product, p_source, v_product.product_url) returning id into v_source;
    insert into public.product_observations (product_id, product_source_id, price, currency_code, availability, observed_at)
      values (p_product, v_source, v_price, v_currency, p_availability, clock_timestamp()) returning * into v_last;
  end if;

  if v_price is not null or v_product.price is null then
    update public.products set
      price = v_price, currency_code = v_currency,
      original_price = case when p_original > v_price then p_original end,
      availability = p_availability, last_verified_at = now()
    where id = p_product;
  else
    -- The store no longer names one price. The known one stays, with the date it was really checked.
    update public.products set availability = p_availability where id = p_product;
  end if;
  return v_last.id;
end $$;
revoke execute on function private.record_reading(uuid, public.source_type, numeric, numeric, text, public.availability) from public;

create function public.admin_record_reading(
  p_product uuid, p_price numeric, p_original numeric, p_currency text, p_availability public.availability
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return private.record_reading(p_product, 'public_metadata', p_price, p_original, p_currency, p_availability);
end $$;
grant execute on function public.admin_record_reading(uuid, numeric, numeric, text, public.availability) to lamma_shopper;

-- ---------------------------------------------------------------------------
-- Who checked a brand
-- ---------------------------------------------------------------------------

-- Every decision staff make about a brand. A verified badge without a row here
-- was given before anybody kept count, and waits to be checked again.
create table public.brand_reviews (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  reviewer_id uuid references accounts.users (id) on delete set null,
  decision text not null check (decision in ('verified', 'unverified', 'held', 'rejected', 'archived')),
  reviewed_at timestamptz not null default clock_timestamp()
);
create index on public.brand_reviews (brand_id, reviewed_at desc);
create index on public.brand_reviews (reviewer_id);
alter table public.brand_reviews enable row level security;

-- Written by the change itself, whichever screen it came from. Going public
-- because of followers is nobody's decision, so it is not one of these.
create function private.note_brand_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_decision text := case
    when new.status <> old.status and new.status in ('rejected', 'archived') then new.status::text
    when new.listing <> old.listing and new.listing = 'held' then 'held'
    when new.verification <> old.verification then new.verification::text end;
begin
  if v_decision is not null then
    insert into public.brand_reviews (brand_id, reviewer_id, decision) values (new.id, private.viewer_id(), v_decision);
  end if;
  return null;
end $$;
create trigger brands_reviewed after update of status, listing, verification on public.brands
  for each row execute function private.note_brand_review();

create function private.brands_to_review() returns setof public.brands
language sql stable security definer set search_path = '' as $$
  select b.* from public.brands b
  where b.status = 'published' and not exists (select 1 from public.brand_reviews r where r.brand_id = b.id);
$$;
revoke execute on function private.brands_to_review() from public;

-- What everybody already sees comes first, then what most people follow, then the newest.
create function public.admin_brand_queue(p_limit integer default 20)
returns table (id uuid, slug text, name text, name_ar text, website_url text, is_public boolean, verification public.verification_status,
  name_confirmed boolean, followers bigint, created_at timestamptz, same_name text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
    select b.id, b.slug, b.name, b.name_ar, b.website_url, b.listing = 'public', b.verification, b.name_confirmed, f.n, b.created_at,
      array(select other.website_domain from public.brands other
        where other.id <> b.id and other.website_domain is not null
          and private.normalize_search(b.name) in (private.normalize_search(other.name), private.normalize_search(other.name_ar))
        order by other.website_domain limit 5)
    from private.brands_to_review() b
    cross join lateral (select count(*) as n from public.user_followed_brands u where u.brand_id = b.id) f
    order by b.listing = 'public' desc, f.n desc, b.created_at desc, b.id
    limit least(greatest(p_limit, 0), 100);
end $$;

-- Verified: the badge, and in front of everybody. Held: only for the people who follow it.
create function public.admin_review_brand(p_brand uuid, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_before public.brands;
begin
  perform private.require_staff();
  select * into v_before from public.brands where id = p_brand and status = 'published' for update;
  if not found then
    raise exception 'brand not found' using errcode = 'P0002';
  end if;
  if p_decision = 'verified' and v_before.website_url is not null then
    update public.brands set verification = 'verified', listing = 'public' where id = p_brand;
    if v_before.verification = 'verified' then
      -- Checked again, which changes nothing for the trigger to see.
      insert into public.brand_reviews (brand_id, reviewer_id, decision) values (p_brand, private.viewer_id(), 'verified');
    end if;
  elsif p_decision = 'held' then
    update public.brands set verification = 'unverified', listing = 'held' where id = p_brand;
  else
    raise exception 'not a decision' using errcode = '22023';
  end if;
end $$;

create function public.admin_brand_reviews(p_brand uuid)
returns table (decision text, reviewer text, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
    select r.decision, u.email, r.reviewed_at from public.brand_reviews r
    left join accounts.users u on u.id = r.reviewer_id
    where r.brand_id = p_brand order by r.reviewed_at desc limit 10;
end $$;

-- ---------------------------------------------------------------------------
-- The same product twice
-- ---------------------------------------------------------------------------

-- Two links to one page: another first label, a language or a collection in
-- front. On Shopify what follows the question mark only picks a size or colour.
create function private.link_key(p_url text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select private.site_base(private.link_domain(p_url)) || path || case when path ~ '^/products/' then '' else coalesce(substring(p_url from '\?[^#]*'), '') end
  from (select regexp_replace(regexp_replace(regexp_replace(lower(coalesce(substring(p_url from '^https?://[^/?#]+([^?#]*)'), '')),
    '/+$', ''), '^/(ar|en)(-[a-z]{2})?(?=/)', ''), '^/collections/[^/]+(?=/products/)', '') as path) as cleaned;
$$;

-- Pairs that somebody looked at and found to be two different products.
create table public.distinct_products (
  first_id uuid not null references public.products (id) on delete cascade,
  second_id uuid not null references public.products (id) on delete cascade,
  reviewer_id uuid references accounts.users (id) on delete set null,
  reviewed_at timestamptz not null default now(),
  primary key (first_id, second_id),
  check (first_id < second_id)
);
create index on public.distinct_products (second_id);
create index on public.distinct_products (reviewer_id);
alter table public.distinct_products enable row level security;

-- Likely, not certain, so a person decides. Only pairs that shoppers could meet:
-- at least one of the two is published.
create function private.product_pairs() returns table (first_id uuid, second_id uuid, reason text)
language sql stable security definer set search_path = '' as $$
  with listed as materialized (
    select p.id, p.status = 'published' as published, p.brand_id, p.merchant_id, private.link_key(p.canonical_url) as link,
      nullif(private.normalize_search(p.title), '') as title,
      (select regexp_replace(i.url, '\?.*$', '') from public.product_images i where i.product_id = p.id order by i.position limit 1) as photo
    from public.products p where p.status in ('published', 'pending')
  ),
  signs as (
    select 1 as strength, 'link' as reason, link as sign, id, published from listed
    union all select 2, 'photo', photo, id, published from listed where photo is not null
    union all select 3, 'title', coalesce(brand_id, merchant_id) || ' ' || title, id, published from listed where title is not null
  )
  select distinct on (a.id, b.id) a.id, b.id, a.reason
  from signs a join signs b on b.reason = a.reason and b.sign = a.sign and a.id < b.id
  where (a.published or b.published)
    and not exists (select 1 from public.distinct_products d where d.first_id = a.id and d.second_id = b.id)
  order by a.id, b.id, a.strength;
$$;
revoke execute on function private.product_pairs() from public;

create function public.admin_duplicates(p_limit integer default 20) returns table (first_id uuid, second_id uuid, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query select d.first_id, d.second_id, d.reason from private.product_pairs() d
    order by d.reason = 'link' desc, d.reason = 'photo' desc, d.first_id, d.second_id limit least(greatest(p_limit, 0), 100);
end $$;

-- Keeps one of the two. Whoever saved the other has the kept one instead, in
-- the same collections, unless they described it themselves: that copy is theirs.
create function public.admin_merge_products(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  perform 1 from public.products where id in (p_keep, p_drop) order by id for update;
  if p_keep = p_drop or not exists (select 1 from public.products where id = p_keep and status = 'published')
    or not exists (select 1 from public.products where id = p_drop and status in ('published', 'pending')) then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  insert into public.saved_products (user_id, product_id, note, created_at)
    select user_id, p_keep, note, created_at from public.saved_products where product_id = p_drop and custom_title is null
    on conflict do nothing;
  insert into public.collection_products (collection_id, user_id, product_id, created_at)
    select c.collection_id, c.user_id, p_keep, c.created_at from public.collection_products c
    join public.saved_products s on s.user_id = c.user_id and s.product_id = c.product_id and s.custom_title is null
    where c.product_id = p_drop
    on conflict do nothing;
  delete from public.saved_products where product_id = p_drop and custom_title is null;
  update public.products set status = 'archived' where id = p_drop;
end $$;

create function public.admin_keep_both(p_one uuid, p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  insert into public.distinct_products (first_id, second_id, reviewer_id)
    values (least(p_one, p_other), greatest(p_one, p_other), private.viewer_id()) on conflict do nothing;
end $$;

-- For a product whose page is gone from its store.
create function public.admin_archive_product(p_product uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  update public.products set status = 'archived' where id = p_product and status = 'published';
end $$;

create function public.admin_review_counts() returns table (brands integer, duplicates integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query select (select count(*) from private.brands_to_review())::integer, (select count(*) from private.product_pairs())::integer;
end $$;

-- ---------------------------------------------------------------------------
-- Saving a product keeps its photos
-- ---------------------------------------------------------------------------

-- The same as before, except that a photo still listed keeps its id. The id is
-- its address, so everyone's copy used to be thrown away on every save.
create or replace function public.admin_save_product(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_merchant uuid;
  v_source uuid;
  v_before public.products;
  v_price numeric := (p ->> 'price')::numeric;
  v_currency text := case when p ->> 'price' is null then null else p ->> 'currency_code' end;
  v_availability public.availability := (p ->> 'availability')::public.availability;
  v_status public.record_status := (p ->> 'status')::public.record_status;
  v_checked boolean := coalesce((p ->> 'checked_now')::boolean, false);
  v_states_facts boolean := v_price is not null or v_availability <> 'unknown';
  v_photos text[] := array(select value from jsonb_array_elements_text(p -> 'image_urls') with ordinality order by ordinality);
begin
  perform private.require_staff();

  insert into public.merchants (name, domain) values (p ->> 'merchant_name', p ->> 'merchant_domain')
    on conflict (domain) do update set name = excluded.name returning id into v_merchant;

  if v_id is not null then
    select * into v_before from public.products where id = v_id for update;
    if not found then
      raise exception 'product not found' using errcode = 'P0002';
    end if;
  end if;

  -- A new or changed price or stock level needs someone to vouch for it.
  if v_states_facts and not v_checked and (
    v_id is null
    or v_before.price is distinct from v_price
    or v_before.original_price is distinct from (p ->> 'original_price')::numeric
    or v_before.currency_code is distinct from v_currency
    or v_before.availability is distinct from v_availability
  ) then
    raise exception 'price and stock must be checked' using errcode = 'P0001', hint = 'check_required';
  end if;

  if v_id is null then
    insert into public.products (merchant_id, product_url, canonical_url, source)
    values (v_merchant, p ->> 'product_url', p ->> 'canonical_url', 'admin') returning id into v_id;
  end if;

  update public.products set
    merchant_id = v_merchant,
    brand_id = (p ->> 'brand_id')::uuid,
    title = p ->> 'title',
    description = p ->> 'description',
    product_url = p ->> 'product_url',
    canonical_url = p ->> 'canonical_url',
    price = v_price,
    original_price = (p ->> 'original_price')::numeric,
    currency_code = v_currency,
    availability = v_availability,
    released_at = (p ->> 'released_at')::timestamptz,
    is_featured = (p ->> 'is_featured')::boolean,
    last_verified_at = case
      when not v_states_facts then null
      when v_checked then now()
      else last_verified_at end,
    published_at = case when v_status = 'published' then coalesce(published_at, now()) else published_at end,
    status = v_status
  where id = v_id;

  delete from public.product_category_links where product_id = v_id;
  insert into public.product_category_links (product_id, category_id)
    select v_id, value::uuid from jsonb_array_elements_text(p -> 'category_ids') on conflict do nothing;

  delete from public.product_images where product_id = v_id and url <> all (v_photos);
  -- Out of the way first, because two photos can never share a place.
  update public.product_images set position = -1 - position where product_id = v_id;
  update public.product_images i set position = array_position(v_photos, i.url) - 1
    where i.id in (select distinct on (url) id from public.product_images where product_id = v_id order by url, position desc);
  delete from public.product_images where product_id = v_id and position < 0;
  insert into public.product_images (product_id, url, position)
    select v_id, wanted.url, wanted.place - 1 from unnest(v_photos) with ordinality as wanted (url, place)
    where not exists (select 1 from public.product_images i where i.product_id = v_id and i.url = wanted.url);

  if v_states_facts and v_checked then
    insert into public.product_sources (product_id, source, source_url)
      values (v_id, 'admin', p ->> 'product_url') returning id into v_source;
    insert into public.product_observations (product_id, product_source_id, price, currency_code, availability)
      values (v_id, v_source, v_price, v_currency, v_availability);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Discover
-- ---------------------------------------------------------------------------

-- The brands whose products this viewer may meet in Discover: the public ones,
-- and those they follow. Light enough to fill a menu, unlike list_brands.
create function public.discover_brands()
returns table (id uuid, slug text, name text, name_ar text, website_url text, origin_country_code text, has_products boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, b.slug, b.name, b.name_ar, b.website_url, b.origin_country_code,
    exists (select 1 from public.products p where p.brand_id = b.id and p.status = 'published')
  from public.brands b
  where b.status = 'published' and (b.listing = 'public' or private.follows_brand(b.id))
  order by b.is_featured desc, b.name, b.id limit 500;
$$;

grant execute on function public.discover_brands() to lamma_visitor, lamma_shopper;
grant execute on function
  public.admin_brand_queue(integer), public.admin_review_brand(uuid, text), public.admin_brand_reviews(uuid),
  public.admin_duplicates(integer), public.admin_merge_products(uuid, uuid), public.admin_keep_both(uuid, uuid),
  public.admin_archive_product(uuid), public.admin_review_counts()
  to lamma_shopper;
