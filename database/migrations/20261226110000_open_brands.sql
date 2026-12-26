-- Brands without staff: whoever adds a brand has it at once. It stays out of
-- everybody else's lists until LAMMA's own checks pass, so that no one person
-- can put a shop in front of everyone.

-- private: for the people who follow it. public: in Discover and suggestions.
-- held: staff keep it off the public lists.
create type public.brand_listing as enum ('private', 'public', 'held');

alter table public.brands
  add column listing public.brand_listing not null default 'public',
  -- The name is the one the brand's own site states.
  add column name_confirmed boolean not null default false;
grant select (listing) on public.brands to lamma_visitor, lamma_shopper;

-- What people sent and nobody has looked at yet. my_pending_brands() is empty
-- from here on, and goes once no running version of the site calls it.
update public.brands set status = 'published', listing = 'private'
  where status = 'pending' and submitted_by is not null;

alter policy "Published brands are public" on public.brands using (status = 'published' and listing = 'public');

create function private.follows_brand(p_brand uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_followed_brands
    where brand_id = p_brand and user_id = (select private.viewer_id()));
$$;

-- A brand goes public by itself once three people with confirmed accounts
-- follow it, its site states its name, and no public brand has that name.
create function private.list_brand_if_ready(p_brand uuid) returns void
language sql security definer set search_path = '' as $$
  update public.brands b set listing = 'public'
  where b.id = p_brand and b.status = 'published' and b.listing = 'private' and b.name_confirmed
    and not exists (
      select 1 from public.brands other
      where other.id <> b.id and other.status = 'published' and other.listing = 'public'
        and private.normalize_search(other.name) = private.normalize_search(b.name))
    and (
      select count(*) from public.user_followed_brands f
      join accounts.users u on u.id = f.user_id and u.email_verified
      where f.brand_id = b.id) >= 3;
$$;
revoke execute on function private.list_brand_if_ready(uuid) from public;

create function private.brand_followed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.list_brand_if_ready(new.brand_id);
  return null;
end $$;
create trigger user_followed_brands_listing after insert on public.user_followed_brands
  for each row execute function private.brand_followed();

-- ---------------------------------------------------------------------------
-- Adding
-- ---------------------------------------------------------------------------

-- A name that only its sender vouches for is shown to followers, not to others.
create or replace function public.find_brand(p_domain text)
returns table (id uuid, status public.record_status, slug text, name text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.status, case when known then b.slug end, case when known then b.name end
  from public.brands b
  cross join lateral (
    select b.status = 'published' and (b.name_confirmed or (b.listing = 'public' or private.follows_brand(b.id))) as known) k
  where lower(p_domain) ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and (
    b.website_domain = lower(p_domain)
    or lower(p_domain) like '%.' || b.website_domain
    or b.website_domain like '%.' || lower(p_domain))
  order by b.website_domain = lower(p_domain) desc, b.status = 'published' desc, b.id limit 1;
$$;

-- Adds the brand and follows it. Returns its status: anything but published
-- means that staff turned it down.
create or replace function public.submit_brand(p_id uuid, p_name text) returns public.record_status
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.viewer_id();
  sub public.url_submissions;
  v_id uuid;
  v_status public.record_status;
  v_slug text;
  v_site_name text;
begin
  select * into sub from public.url_submissions
    where id = p_id and user_id = uid and kind = 'brand' and status <> 'received' for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002';
  end if;
  v_site_name := nullif(left(btrim(sub.extracted ->> 'siteName'), 120), '');
  perform pg_advisory_xact_lock(hashtextextended('brand ' || sub.domain, 0));
  select id, status into v_id, v_status from public.find_brand(sub.domain);
  if v_id is null then
    v_slug := btrim(left(regexp_replace(sub.domain, '[^a-z0-9]+', '-', 'g'), 60), '-');
    if exists (select 1 from public.brands where slug = v_slug) then
      v_slug := v_slug || '-' || left(gen_random_uuid()::text, 8);
    end if;
    insert into public.brands (slug, name, website_url, website_domain, submitted_by, status, listing, name_confirmed)
      values (v_slug, btrim(p_name), substring(coalesce(sub.final_url, sub.submitted_url) from '^https?://[^/?#]+') || '/', sub.domain, uid,
        'published', 'private', coalesce(lower(btrim(p_name)) = lower(v_site_name), false))
      returning id, status into v_id, v_status;
    insert into public.brand_sources (brand_id, source, source_url) values (v_id, 'user_submitted', sub.submitted_url);
  elsif v_site_name is not null then
    -- The site's own word replaces what the first person typed.
    update public.brands set name = v_site_name, name_confirmed = true
      where id = v_id and status = 'published' and listing = 'private' and not name_confirmed and website_domain = sub.domain;
  end if;
  if v_status = 'published' then
    insert into public.user_followed_brands (user_id, brand_id) values (uid, v_id) on conflict do nothing;
    perform private.list_brand_if_ready(v_id);
  end if;
  return v_status;
end $$;

-- ---------------------------------------------------------------------------
-- Lists: the same as before, without brands that are only for their followers
-- ---------------------------------------------------------------------------

create or replace function public.search_products(
  p_query text default null,
  p_category text default null,
  p_brand text default null,
  p_origin text default null,
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_currency text default 'EGP',
  p_new_only boolean default false,
  p_sort text default 'relevance',
  p_limit integer default 24
) returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  select * from private.product_cards(array(
    select p.id
    from public.products p
    left join public.brands b on b.id = p.brand_id and b.status = 'published'
    where p.status = 'published'
      and (b.id is null or b.slug = p_brand or b.listing = 'public' or private.follows_brand(b.id))
      and p.search_text like all (private.search_patterns(p_query))
      and (p_category is null or exists (
        select 1 from public.product_category_links l
        join public.product_categories c on c.id = l.category_id
        where l.product_id = p.id and c.slug = p_category))
      and (p_brand is null or b.slug = p_brand)
      and (p_origin is null or b.origin_country_code = p_origin)
      and (not p_new_only or p.released_at between now() - interval '30 days' and now())
      and ((p_min_price is null and p_max_price is null) or (
        p.currency_code = p_currency
        and p.price >= coalesce(p_min_price, 0)
        and (p_max_price is null or p.price <= p_max_price)))
    order by
      case when p_sort = 'price_asc' then p.price end asc nulls last,
      case when p_sort = 'price_desc' then p.price end desc nulls last,
      case when p_sort = 'relevance' and p_query is not null
        then extensions.word_similarity(private.normalize_search(p_query), private.normalize_search(p.title)) end desc nulls last,
      p.published_at desc, p.id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;

create or replace function public.popular_products(p_limit integer default 8) returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  select * from private.product_cards(array(
    select s.product_id from public.saved_products s
    join public.products p on p.id = s.product_id and p.status = 'published'
    left join public.brands b on b.id = p.brand_id
    where s.created_at > now() - interval '30 days' and (b.id is null or b.listing = 'public')
    group by s.product_id having count(*) >= 5
    order by count(*) desc, s.product_id
    limit least(greatest(p_limit, 0), 48)
  ));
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
      left join public.brands b on b.id = p.brand_id
      where l.category_id = shop_categories.id and (b.id is null or (b.listing = 'public' or private.follows_brand(b.id)))
      order by i.url is null, i.url = any (used), p.published_at desc
      limit 1;
    if found then
      used := used || v_url;
      return next;
    end if;
  end loop;
end $$;

create or replace function public.list_brands(
  p_query text default null,
  p_category text default null,
  p_origin text default null,
  p_limit integer default 24
) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select b.id from public.brands b
    where b.status = 'published' and (b.listing = 'public' or private.follows_brand(b.id))
      and b.search_text like all (private.search_patterns(p_query))
      and (p_origin is null or b.origin_country_code = p_origin)
      and (p_category is null or exists (
        select 1 from public.brand_categories l
        join public.product_categories c on c.id = l.category_id
        where l.brand_id = b.id and c.slug = p_category))
    order by b.is_featured desc, b.name, b.id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;

create or replace function public.suggested_brands(p_limit integer default 6) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select b.id from public.brands b
    where b.status = 'published' and b.listing = 'public' and not exists (
      select 1 from public.user_followed_brands f
      where f.brand_id = b.id and f.user_id = (select private.viewer_id()))
    order by (
      select count(*) from public.brand_categories l
      join public.user_interests i on i.category_id = l.category_id and i.user_id = (select private.viewer_id())
      where l.brand_id = b.id) desc, b.is_featured desc, b.name, b.id
    limit least(greatest(p_limit, 0), 24)
  ));
$$;

create or replace function public.popular_brands(p_limit integer default 6) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select f.brand_id from public.user_followed_brands f
    join public.brands b on b.id = f.brand_id and b.status = 'published' and b.listing = 'public'
    where f.created_at > now() - interval '30 days'
    group by f.brand_id having count(*) >= 5
    order by count(*) desc, f.brand_id
    limit least(greatest(p_limit, 0), 24)
  ));
$$;

create or replace function public.admin_save_brand(p jsonb, p_logo bytea default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
begin
  perform private.require_staff();
  if v_id is null then
    insert into public.brands (slug, name) values (p ->> 'slug', p ->> 'name') returning id into v_id;
    insert into public.brand_sources (brand_id, source, source_url) values (v_id, 'admin', p ->> 'website_url');
  end if;
  update public.brands set
    slug = p ->> 'slug',
    name = p ->> 'name',
    name_ar = p ->> 'name_ar',
    description_en = p ->> 'description_en',
    description_ar = p ->> 'description_ar',
    website_url = p ->> 'website_url',
    website_domain = p ->> 'website_domain',
    origin_country_code = p ->> 'origin_country_code',
    status = (p ->> 'status')::public.record_status,
    verification = (p ->> 'verification')::public.verification_status,
    is_featured = (p ->> 'is_featured')::boolean,
    -- Taking a brand off the public lists keeps it off, however many follow it.
    listing = case
      when p ->> 'is_listed' is null then listing
      when (p ->> 'is_listed')::boolean then 'public'
      when listing = 'public' then 'held'
      else listing end
  where id = v_id;
  if not found then
    raise exception 'brand not found' using errcode = 'P0002';
  end if;
  delete from public.brand_categories where brand_id = v_id;
  insert into public.brand_categories (brand_id, category_id)
    select v_id, value::uuid from jsonb_array_elements_text(p -> 'category_ids') on conflict do nothing;
  if p_logo is not null then
    insert into public.brand_logos (brand_id, photo) values (v_id, p_logo)
      on conflict (brand_id) do update set id = excluded.id, photo = excluded.photo;
  elsif (p ->> 'remove_logo')::boolean then
    delete from public.brand_logos where brand_id = v_id;
  end if;
  return v_id;
end $$;

create or replace function public.home_feed(p_at timestamptz default now(), p_limit integer default 24)
returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  with
  candidates as (
    select id, brand_id, published_at from public.products
    where status = 'published' and published_at <= p_at
      and not exists (
        select 1 from public.brands b
        where b.id = products.brand_id and b.listing <> 'public' and not private.follows_brand(b.id))
      -- Leaves out what is only for the other side. A product filed under
      -- neither, or both, is for everyone.
      and ((select public.my_shop_for()) = 'all' or not exists (
        select 1 from public.product_category_links l
        join public.product_categories c on c.id = l.category_id
        where l.product_id = products.id and c.slug in ('men', 'women')
        having bool_and(c.slug <> (select public.my_shop_for()))))
    order by published_at desc limit 2000
  ),
  saves as (
    select s.product_id, p.brand_id from public.saved_products s
    join public.products p on p.id = s.product_id
    where s.user_id = (select private.viewer_id()) and s.created_at <= p_at
    order by s.created_at desc limit 200
  ),
  brand_saves as (select brand_id, count(*) as n from saves where brand_id is not null group by brand_id),
  category_signals as (
    select category_id, max(weight) as weight from (
      select category_id, 2.0 as weight from public.user_interests
        where user_id = (select private.viewer_id()) and created_at <= p_at
      union all
      select l.category_id, 1.0 from saves join public.product_category_links l using (product_id)
      union all
      select l.category_id, 0.5 from public.product_events e
        join public.product_category_links l using (product_id)
        where e.user_id = (select private.viewer_id()) and e.created_at between p_at - interval '30 days' and p_at
    ) as signals group by category_id
  ),
  popularity as (
    select product_id, count(*) as n from public.saved_products
    where created_at between p_at - interval '30 days' and p_at group by product_id
  ),
  scored as (
    select c.id, c.brand_id, c.published_at,
      case when f.brand_id is not null then 4.0 else 0 end
      + coalesce((select max(cs.weight) from public.product_category_links l
          join category_signals cs using (category_id) where l.product_id = c.id), 0)
      + 0.5 * least(coalesce(bs.n, 0), 3)
      + 0.4 * ln(1 + coalesce(pop.n, 0))
      + 2.0 * exp(-extract(epoch from p_at - c.published_at) / (21 * 86400))
      - case when exists (select 1 from saves where saves.product_id = c.id) then 5.0 else 0 end
      as score
    from candidates c
    left join public.user_followed_brands f
      on f.brand_id = c.brand_id and f.user_id = (select private.viewer_id()) and f.created_at <= p_at
    left join brand_saves bs on bs.brand_id = c.brand_id
    left join popularity pop on pop.product_id = c.id
  ),
  -- Each further product from one brand counts a little less, which is what
  -- keeps the feed mixed.
  mixed as (
    select id, published_at,
      score - 0.75 * (row_number() over (
        partition by coalesce(brand_id, id) order by score desc, published_at desc, id) - 1) as score
    from scored
  )
  select * from private.product_cards(array(
    select id from mixed order by score desc, published_at desc, id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;
