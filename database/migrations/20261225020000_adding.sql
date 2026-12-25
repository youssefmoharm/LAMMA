-- Phase 3: adding products and brands by link, personal details, reports.

-- ---------------------------------------------------------------------------
-- Personal details
--
-- Whatever a shopper's link says reaches the database under that shopper's own
-- account, so it is a claim and not a fact. It stays on their saved copy, seen
-- by nobody else, until staff check it and publish the product.
-- ---------------------------------------------------------------------------

alter table public.saved_products
  add column custom_url text check (custom_url ~ '^https?://'),
  add column custom_description text check (char_length(custom_description) <= 5000),
  add column custom_brand_id uuid references public.brands (id) on delete set null,
  add column custom_price_at timestamptz,
  add constraint saved_products_price_dated check ((custom_price is null) = (custom_price_at is null));
create index on public.saved_products (custom_brand_id);

-- These are written by save_submission only.
revoke insert, update on public.saved_products from lamma_shopper;
grant insert (user_id, product_id) on public.saved_products to lamma_shopper;
grant update (note) on public.saved_products to lamma_shopper;

alter table public.url_submissions
  add column kind text not null default 'product' check (kind in ('product', 'brand')),
  add column domain text not null default '',
  add column canonical_url text check (canonical_url ~ '^https://' and char_length(canonical_url) <= 2048),
  -- Where the link led, when that was another site.
  add column final_url text check (final_url ~ '^https?://' and char_length(final_url) <= 2048),
  -- What the page said, then what the shopper confirmed.
  add column extracted jsonb check (pg_column_size(extracted) <= 65536),
  add column details jsonb check (pg_column_size(details) <= 65536),
  add column details_at timestamptz,
  add constraint url_submissions_public_link check (submitted_url ~ '^https?://');
create index on public.url_submissions (domain, created_at desc);
create index on public.url_submissions (user_id, product_id, details_at desc);

-- ---------------------------------------------------------------------------
-- Who may see a product nobody has published
-- ---------------------------------------------------------------------------

create or replace function private.can_view_product(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.products where id = p_product and status = 'published')
    or exists (select 1 from public.url_submissions where product_id = p_product and user_id = (select private.viewer_id()));
$$;

drop policy "Published, submitted and saved products" on public.products;
create policy "Published, submitted and saved products" on public.products for select to lamma_shopper
  using (
    status = 'published'
    or (select private.is_staff())
    or private.has_saved(id)
    or private.can_view_product(id)
  );

-- A shop only one shopper has pasted is nobody else's business.
drop policy "Merchants are public" on public.merchants;
create policy "Merchants of visible products" on public.merchants for select
  using (exists (select 1 from public.products p where p.merchant_id = merchants.id));

-- ---------------------------------------------------------------------------
-- Cards
-- ---------------------------------------------------------------------------

-- A photo is now a key for LAMMA's own /photo address, not a merchant's link:
-- the id of a product image, or 'saved-' and the product for a personal one.
alter type public.product_card rename attribute image_url to photo;
alter type public.product_card add attribute is_personal boolean;

-- Personal details stand in until the product is published. From then on
-- everybody sees the same checked facts.
create function private.is_personal(p_status public.record_status, p_custom_title text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select p_status <> 'published' and p_custom_title is not null;
$$;
grant execute on function private.is_personal(public.record_status, text) to lamma_shopper;

create or replace function private.product_cards(p_ids uuid[]) returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  select
    p.id,
    case when mine then s.custom_title else p.title end,
    case when mine then case when s.custom_image_url is not null then 'saved-' || p.id end
      else (select i.id::text from public.product_images i where i.product_id = p.id order by i.position limit 1) end,
    case when mine then s.custom_price else p.price end,
    case when mine then null else p.original_price end,
    case when mine then s.custom_currency_code else p.currency_code end,
    case when mine then 'unknown' else p.availability end,
    case when mine then s.custom_price_at else p.last_verified_at end,
    not mine and coalesce(p.released_at between now() - interval '30 days' and now(), false),
    b.id, b.slug,
    coalesce(b.name, case when mine then s.custom_brand_name end), b.name_ar, m.name,
    mine or p.status in ('published', 'pending'),
    s.product_id is not null,
    mine
  from unnest(p_ids) with ordinality as wanted (id, position)
  join public.products p on p.id = wanted.id
  join public.merchants m on m.id = p.merchant_id
  left join public.saved_products s on s.product_id = p.id and s.user_id = (select private.viewer_id())
  cross join lateral (select private.is_personal(p.status, s.custom_title) as mine) as personal
  left join public.brands b on b.status = 'published' and b.id = case when mine then s.custom_brand_id else p.brand_id end
  where p.status = 'published' or s.product_id is not null
  order by wanted.position;
$$;

create or replace function public.shop_categories()
returns table (id uuid, slug text, name_en text, name_ar text, cover text)
language plpgsql stable security definer set search_path = '' as $$
declare
  used text[] := '{}';
  v_url text;
begin
  for id, slug, name_en, name_ar in
    select c.id, c.slug, c.name_en, c.name_ar from public.product_categories c order by c.sort_order, c.slug
  loop
    select i.id::text, i.url into cover, v_url
      from public.product_category_links l
      join public.products p on p.id = l.product_id and p.status = 'published'
      left join public.product_images i on i.product_id = p.id and i.position = 0
      where l.category_id = shop_categories.id
      order by i.url is null, i.url = any (used), p.published_at desc
      limit 1;
    if found then
      used := used || v_url;
      return next;
    end if;
  end loop;
end $$;

create or replace function private.brand_cards(p_ids uuid[]) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select
    b.id, b.slug, b.name, b.name_ar,
    (select 'logo-' || l.id from public.brand_logos l where l.brand_id = b.id),
    b.origin_country_code, b.verification,
    (select count(*) from public.products p where p.brand_id = b.id and p.status = 'published'),
    array(
      select i.id::text from public.products p
      join lateral (
        select id from public.product_images where product_id = p.id order by position limit 1
      ) i on true
      where p.brand_id = b.id and p.status = 'published'
      order by p.published_at desc limit 3
    ),
    f.brand_id is not null
  from unnest(p_ids) with ordinality as wanted (id, position)
  join public.brands b on b.id = wanted.id and b.status = 'published'
  left join public.user_followed_brands f on f.brand_id = b.id and f.user_id = (select private.viewer_id())
  order by wanted.position;
$$;

create or replace function public.my_saved(
  p_query text default null,
  p_brand uuid default null,
  p_category uuid default null,
  p_collection uuid default null,
  p_sort text default 'newest',
  p_limit integer default 24
) returns setof public.product_card
language sql stable security invoker set search_path = '' as $$
  select * from private.product_cards(array(
    select s.product_id
    from public.saved_products s
    join public.products p on p.id = s.product_id
    cross join lateral (select private.is_personal(p.status, s.custom_title) as mine) as personal
    left join public.brands b on b.id = s.custom_brand_id
    left join public.product_categories c on c.id = s.custom_category_id
    left join public.collection_products cp
      on cp.product_id = s.product_id and cp.collection_id = p_collection and cp.user_id = s.user_id
    where s.user_id = (select private.viewer_id())
      and (p_collection is null or cp.product_id is not null)
      and case when mine
          then private.normalize_search(concat_ws(' ', s.custom_title, s.custom_brand_name, b.name, b.name_ar, c.name_en, c.name_ar))
          else p.search_text end
        like all (private.search_patterns(p_query))
      and (p_brand is null or p_brand = case when mine then s.custom_brand_id else p.brand_id end)
      and (p_category is null
        or (mine and s.custom_category_id = p_category)
        or (not mine and exists (
          select 1 from public.product_category_links l
          where l.product_id = p.id and l.category_id = p_category)))
    order by
      case when p_sort = 'oldest' then coalesce(cp.created_at, s.created_at) end asc,
      coalesce(cp.created_at, s.created_at) desc, s.product_id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;

create or replace function public.my_saved_facets()
returns table (kind text, id uuid, name text, name_ar text, item_count bigint)
language sql stable security invoker set search_path = '' as $$
  with mine as (
    select s.product_id, s.custom_brand_id, s.custom_category_id, p.brand_id,
      private.is_personal(p.status, s.custom_title) as personal
    from public.saved_products s join public.products p on p.id = s.product_id
    where s.user_id = (select private.viewer_id())
  )
  select 'brand', b.id, b.name, b.name_ar, count(*)
    from mine join public.brands b on b.id = case when personal then custom_brand_id else brand_id end
    group by b.id, b.name, b.name_ar
  union all
  select 'category', c.id, c.name_en, c.name_ar, count(*)
    from (
      select custom_category_id as category_id from mine where personal
      union all
      select l.category_id from mine join public.product_category_links l using (product_id) where not personal
    ) as filed
    join public.product_categories c on c.id = filed.category_id
    group by c.id, c.name_en, c.name_ar
  order by 1, 3;
$$;

create or replace function public.my_collections(p_id uuid default null)
returns table (id uuid, name text, item_count bigint, covers text[])
language sql stable security invoker set search_path = '' as $$
  select c.id, c.name,
    (select count(*) from public.collection_products cp where cp.collection_id = c.id),
    array(
      select card.photo from private.product_cards(array(
        select cp.product_id from public.collection_products cp
        where cp.collection_id = c.id order by cp.created_at desc limit 9
      )) with ordinality as card
      where card.photo is not null order by card.ordinality limit 3
    )
  from public.collections c
  where c.user_id = (select private.viewer_id()) and (p_id is null or c.id = p_id)
  order by c.updated_at desc, c.id;
$$;

-- ---------------------------------------------------------------------------
-- The pipeline: begin, finish, save
-- ---------------------------------------------------------------------------

create function private.link_domain(p_url text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(lower(substring(p_url from '^https?://([^/?#:@]+)(?:[/?#]|$)')), '^www\.', '');
$$;

-- Called before anything is fetched, so that the limits come first.
create function public.begin_submission(p_url text, p_canonical text, p_channel text, p_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.viewer_id();
  v_domain text := private.link_domain(p_url);
  v_id uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if v_domain is null or private.link_domain(p_canonical) is distinct from v_domain then
    raise exception 'not a public link' using errcode = '22023';
  end if;
  -- One at a time per person, or parallel requests would each see room left.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if (select count(*) from public.url_submissions where user_id = uid and created_at > now() - interval '10 minutes') >= 20
    or (select count(*) from public.url_submissions where user_id = uid and created_at > now() - interval '1 day') >= 100
    -- And no shop gets a rush of visits because it is popular here.
    or (select count(*) from public.url_submissions where domain = v_domain and created_at > now() - interval '1 minute') >= 30
  then
    raise exception 'too many links' using errcode = 'P0001', hint = 'rate_limit';
  end if;
  insert into public.url_submissions (user_id, submitted_url, canonical_url, domain, channel, kind)
    values (uid, p_url, p_canonical, v_domain, p_channel, p_kind) returning id into v_id;
  return v_id;
end $$;

create function public.finish_submission(
  p_id uuid, p_status public.submission_status, p_reason text, p_extracted jsonb, p_canonical text default null, p_final text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.url_submissions set
    status = p_status,
    failure_reason = left(p_reason, 40),
    extracted = p_extracted,
    final_url = p_final,
    domain = coalesce(private.link_domain(p_final), domain),
    -- A page may name its own main address, but only on its own site.
    canonical_url = case
      when private.link_domain(p_canonical) = coalesce(private.link_domain(p_final), domain) then p_canonical
      else canonical_url end
  where id = p_id and user_id = (select private.viewer_id()) and status = 'received';
  if not found then
    raise exception 'submission not found' using errcode = 'P0002';
  end if;
end $$;

-- A photo link pasted while reviewing, already fetched and checked. Returns its place in the list.
create function public.add_submission_photo(p_id uuid, p_url text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_photos jsonb;
begin
  if p_url !~ '^https://' or char_length(p_url) > 2048 then
    raise exception 'not a photo link' using errcode = '22023';
  end if;
  select coalesce(extracted -> 'images', '[]') into v_photos from public.url_submissions
    where id = p_id and user_id = (select private.viewer_id()) for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002';
  end if;
  if jsonb_array_length(v_photos) >= 24 then
    raise exception 'too many photos' using errcode = 'P0001', hint = 'rate_limit';
  end if;
  update public.url_submissions
    set extracted = jsonb_set(coalesce(extracted, '{}'), '{images}', v_photos || to_jsonb(p_url)) where id = p_id;
  return jsonb_array_length(v_photos);
end $$;

-- Fills a saved product from the details this shopper last confirmed, also
-- when Undo puts it back.
create function private.fill_saved_details() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb;
  v_url text;
begin
  select details, coalesce(final_url, submitted_url) into d, v_url from public.url_submissions
    where user_id = new.user_id and product_id = new.product_id and details is not null
    order by details_at desc limit 1;
  if found then
    new.custom_url := v_url;
    new.custom_title := d ->> 'title';
    new.custom_description := d ->> 'description';
    new.custom_image_url := d ->> 'image_url';
    new.custom_price := (d ->> 'price')::numeric;
    new.custom_currency_code := d ->> 'currency_code';
    new.custom_price_at := (d ->> 'price_at')::timestamptz;
    new.custom_brand_name := d ->> 'brand_name';
    new.custom_brand_id := (select id from public.brands where id = (d ->> 'brand_id')::uuid);
    new.custom_category_id := (select id from public.product_categories where id = (d ->> 'category_id')::uuid);
  end if;
  return new;
end $$;
create trigger saved_products_details before insert on public.saved_products
  for each row execute function private.fill_saved_details();

create function public.save_submission(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.viewer_id();
  sub public.url_submissions;
  v_product uuid;
  v_status public.record_status;
  v_merchant uuid;
  v_brand uuid;
  v_details jsonb;
  v_price numeric := (p ->> 'price')::numeric;
  v_currency text := case when p ->> 'price' is null then null else p ->> 'currency_code' end;
  v_collection uuid := (p ->> 'collection_id')::uuid;
begin
  select * into sub from public.url_submissions
    where id = p_id and user_id = uid and kind = 'product' and status <> 'received' for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002';
  end if;

  select id, status into v_product, v_status from public.products where canonical_url = sub.canonical_url;
  if v_product is null then
    -- Named after its address until staff know better. A shopper's word for a
    -- shop would otherwise become everyone's.
    insert into public.merchants (name, domain) values (left(sub.domain, 120), sub.domain) on conflict (domain) do nothing;
    select id into v_merchant from public.merchants where domain = sub.domain;
    insert into public.products (merchant_id, product_url, canonical_url, source, submitted_by)
      values (v_merchant, coalesce(sub.final_url, sub.submitted_url), sub.canonical_url, 'user_submitted', uid)
      on conflict (canonical_url) do nothing;
    select id, status into v_product, v_status from public.products where canonical_url = sub.canonical_url;
  end if;

  if v_status = 'published' then
    update public.url_submissions set product_id = v_product where id = p_id;
  else
    select id into v_brand from public.brands
      where status = 'published' and private.normalize_search(p ->> 'brand') <> ''
        and private.normalize_search(p ->> 'brand') in (private.normalize_search(name), private.normalize_search(name_ar))
      order by is_featured desc, id limit 1;
    v_details := jsonb_strip_nulls(jsonb_build_object(
      'title', btrim(p ->> 'title'),
      'description', sub.extracted ->> 'description',
      -- Chosen by its place in the list, so only a photo LAMMA has seen can be used.
      'image_url', sub.extracted -> 'images' ->> (p ->> 'photo')::integer,
      'price', v_price,
      'currency_code', v_currency,
      'price_at', case
        when v_price is null then null
        when (sub.details ->> 'price')::numeric = v_price and sub.details ->> 'currency_code' = v_currency then sub.details ->> 'price_at'
        else now()::text end,
      'brand_name', nullif(btrim(p ->> 'brand'), ''),
      'brand_id', v_brand,
      'category_id', p ->> 'category_id'));
    if coalesce(v_details ->> 'title', '') = '' then
      raise exception 'a title is needed' using errcode = '22023';
    end if;
    if sub.details is null then
      -- What staff will review. Nobody else can read it.
      insert into public.product_sources (product_id, source, source_url, payload)
        values (v_product, case when sub.status in ('extracted', 'partial') then 'public_metadata' else 'user_submitted' end::public.source_type,
          sub.submitted_url, coalesce(sub.extracted, '{}') || v_details);
    end if;
    update public.url_submissions set product_id = v_product, details = v_details, details_at = clock_timestamp() where id = p_id;
  end if;

  insert into public.saved_products (user_id, product_id) values (uid, v_product)
    on conflict (user_id, product_id) do update set
      custom_url = excluded.custom_url,
      custom_title = excluded.custom_title,
      custom_description = excluded.custom_description,
      custom_image_url = excluded.custom_image_url,
      custom_price = excluded.custom_price,
      custom_currency_code = excluded.custom_currency_code,
      custom_price_at = excluded.custom_price_at,
      custom_brand_name = excluded.custom_brand_name,
      custom_brand_id = excluded.custom_brand_id,
      custom_category_id = excluded.custom_category_id;
  if v_collection is not null then
    -- The composite key refuses a collection that belongs to someone else.
    insert into public.collection_products (collection_id, user_id, product_id)
      values (v_collection, uid, v_product) on conflict do nothing;
  end if;
  return v_product;
end $$;

-- ---------------------------------------------------------------------------
-- Brands by link
-- ---------------------------------------------------------------------------

-- The brand behind a site, counting shop.brand.com and brand.com as one.
create function public.find_brand(p_domain text)
returns table (id uuid, status public.record_status, slug text, name text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.status, case when b.status = 'published' then b.slug end, case when b.status = 'published' then b.name end
  from public.brands b
  where lower(p_domain) ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and (
    b.website_domain = lower(p_domain)
    or lower(p_domain) like '%.' || b.website_domain
    or b.website_domain like '%.' || lower(p_domain))
  order by b.website_domain = lower(p_domain) desc, b.status = 'published' desc, b.id limit 1;
$$;

-- Returns the brand's status. The shopper follows it from now on, which starts
-- to show once staff publish it.
create function public.submit_brand(p_id uuid, p_name text) returns public.record_status
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.viewer_id();
  sub public.url_submissions;
  v_id uuid;
  v_status public.record_status;
  v_slug text;
begin
  select * into sub from public.url_submissions
    where id = p_id and user_id = uid and kind = 'brand' and status <> 'received' for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('brand ' || sub.domain, 0));
  select id, status into v_id, v_status from public.find_brand(sub.domain);
  if v_id is null then
    v_slug := btrim(left(regexp_replace(sub.domain, '[^a-z0-9]+', '-', 'g'), 60), '-');
    if exists (select 1 from public.brands where slug = v_slug) then
      v_slug := v_slug || '-' || left(gen_random_uuid()::text, 8);
    end if;
    insert into public.brands (slug, name, website_url, website_domain, submitted_by)
      values (v_slug, btrim(p_name), substring(coalesce(sub.final_url, sub.submitted_url) from '^https?://[^/?#]+') || '/', sub.domain, uid)
      returning id, status into v_id, v_status;
    insert into public.brand_sources (brand_id, source, source_url) values (v_id, 'user_submitted', sub.submitted_url);
  end if;
  if v_status in ('pending', 'published') then
    insert into public.user_followed_brands (user_id, brand_id) values (uid, v_id) on conflict do nothing;
  end if;
  return v_status;
end $$;

create function public.my_pending_brands() returns table (id uuid, name text, domain text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, b.website_domain from public.user_followed_brands f
  join public.brands b on b.id = f.brand_id and b.status = 'pending'
  where f.user_id = (select private.viewer_id()) order by f.created_at desc limit 50;
$$;

-- ---------------------------------------------------------------------------
-- Reports and the staff side
-- ---------------------------------------------------------------------------

-- One open report per person and item.
create unique index reports_open_product on public.reports (reporter_id, product_id) where resolved_at is null and product_id is not null;
create unique index reports_open_brand on public.reports (reporter_id, brand_id) where resolved_at is null and brand_id is not null;

drop policy "File a report" on public.reports;
create policy "Report what is published" on public.reports for insert to lamma_shopper
  with check (
    reporter_id = (select private.viewer_id())
    and (brand_id is null or private.is_published_brand(brand_id))
    and (product_id is null or exists (select 1 from public.products p where p.id = product_id and p.status = 'published'))
  );

create function public.admin_reports()
returns table (id uuid, reason text, details text, created_at timestamptz, kind text, target_id uuid, target_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
    select r.id, r.reason, r.details, r.created_at,
      case when r.brand_id is null then 'product' else 'brand' end,
      coalesce(r.brand_id, r.product_id), coalesce(b.name, p.title)
    from public.reports r
    left join public.brands b on b.id = r.brand_id
    left join public.products p on p.id = r.product_id
    where r.resolved_at is null order by r.created_at limit 100;
end $$;

create function public.admin_resolve_report(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  update public.reports set resolved_at = now() where reports.id = p_id and resolved_at is null;
end $$;

-- Which shops LAMMA cannot read, and why. No links and no people: what somebody
-- pasted is theirs.
create function public.admin_failed_links()
returns table (domain text, reason text, attempts bigint, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
    select s.domain, coalesce(s.failure_reason, 'incomplete'), count(*), max(s.created_at)
    from public.url_submissions s
    where s.created_at > now() - interval '30 days' and s.status in ('partial', 'unsupported', 'failed')
    group by 1, 2 order by 3 desc, 4 desc limit 100;
end $$;

alter function public.admin_overview() rename to admin_catalogue_counts;
alter function public.admin_catalogue_counts() set schema private;
revoke execute on function private.admin_catalogue_counts() from lamma_shopper;
create function public.admin_overview() returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.admin_catalogue_counts() || jsonb_build_object(
    'open_reports', (select count(*) from public.reports where resolved_at is null),
    'links_added', (select count(*) from public.url_submissions where created_at > now() - interval '7 days'),
    'failed_links', (select count(*) from public.url_submissions
      where created_at > now() - interval '30 days' and status in ('partial', 'unsupported', 'failed')));
$$;

grant execute on function
  public.begin_submission(text, text, text, text),
  public.finish_submission(uuid, public.submission_status, text, jsonb, text, text),
  public.add_submission_photo(uuid, text),
  public.save_submission(uuid, jsonb),
  public.find_brand(text), public.submit_brand(uuid, text), public.my_pending_brands(),
  public.admin_reports(), public.admin_resolve_report(uuid), public.admin_failed_links(), public.admin_overview()
  to lamma_shopper;
