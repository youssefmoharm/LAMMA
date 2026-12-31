-- Who may see a brand, in one place: a public one, everybody; a private or held
-- one, the people who follow it or sent its site; an archived one, nobody. Its
-- products follow the same rule, except for whoever saved them.

-- ---------------------------------------------------------------------------
-- One site, one brand
-- ---------------------------------------------------------------------------

-- shop.brand.com and brand.com are one site. x.platform.com and y.platform.com
-- are not, and neither are two names under com.eg, so only a first label that
-- never names a shop is dropped, and never down to a public ending.
create function private.site_base(p_domain text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case
    when rest ~ '\.' and rest !~ '^(com|net|org|edu|gov|mil|co|ac|me|info|tv|name|sport|eun|sci)\.[a-z]{2}$' then rest
    else lower(p_domain) end
  from (select substring(lower(p_domain) from '^(?:www|m|shop|store|eshop|online|eg|egypt|ar|en|sa|ae|uk|us|eu)\.(.+)$') as rest) as stripped;
$$;

-- ---------------------------------------------------------------------------
-- Who may see it
-- ---------------------------------------------------------------------------

-- Whoever sent a brand's site may open and follow it, also after unfollowing.
create function private.can_view_brand(p_brand uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.brands b
    where b.id = p_brand and b.status = 'published' and (
      b.listing = 'public'
      or private.follows_brand(b.id)
      or b.submitted_by = (select private.viewer_id())
      or private.is_staff()
      or exists (
        select 1 from public.url_submissions s
        where s.user_id = (select private.viewer_id()) and s.kind = 'brand' and s.status <> 'received'
          and private.site_base(s.domain) = private.site_base(b.website_domain))));
$$;
grant execute on function private.can_view_brand(uuid) to lamma_visitor, lamma_shopper;

alter policy "Published and own submitted brands" on public.brands
  using ((status = 'published' and listing = 'public') or submitted_by = (select private.viewer_id())
    or (select private.is_staff()) or private.can_view_brand(id));

alter policy "Follow published brands" on public.user_followed_brands
  with check (user_id = (select private.viewer_id()) and private.can_view_brand(brand_id));

alter policy "Report what is published" on public.reports
  with check (
    reporter_id = (select private.viewer_id())
    and (brand_id is null or private.can_view_brand(brand_id))
    and (product_id is null or exists (select 1 from public.products p where p.id = product_id and p.status = 'published')));

-- can_view_brand takes its place.
drop function private.is_published_brand(uuid);

create or replace function private.can_view_product(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.products
      where id = p_product and status = 'published' and (brand_id is null or private.can_view_brand(brand_id)))
    or exists (select 1 from public.url_submissions where product_id = p_product and user_id = (select private.viewer_id()));
$$;

alter policy "Published products are public" on public.products
  using (status = 'published' and (brand_id is null or private.can_view_brand(brand_id)));
-- can_view_product covers the published ones.
alter policy "Published, submitted and saved products" on public.products
  using ((select private.is_staff()) or private.has_saved(id) or private.can_view_product(id));

-- Names the brand only to people who may see it. The site's own name for
-- itself is no secret from somebody holding its link.
create or replace function public.find_brand(p_domain text)
returns table (id uuid, status public.record_status, slug text, name text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.status, case when seen then b.slug end, case when seen or (b.status = 'published' and b.name_confirmed) then b.name end
  from public.brands b
  cross join lateral (select private.can_view_brand(b.id) as seen) as viewer
  where lower(p_domain) ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and private.site_base(b.website_domain) = private.site_base(p_domain)
  order by b.website_domain = lower(p_domain) desc, b.status = 'published' desc, b.id limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Going public without staff
-- ---------------------------------------------------------------------------

-- When three followers, and not staff, put a brand on the public lists. Staff
-- look at these afterwards; nobody waits for them.
alter table public.brands add column auto_listed_at timestamptz;
grant select (auto_listed_at) on public.brands to lamma_shopper;

-- One mailbox can have many spellings: me+1@, me+2@, and dots at Gmail.
create function private.mailbox(p_email text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case when host in ('gmail.com', 'googlemail.com') then replace(name, '.', '') || '@gmail.com' else name || '@' || host end
  from (select split_part(split_part(lower(p_email), '@', 1), '+', 1) as name, split_part(lower(p_email), '@', 2) as host) as parts;
$$;

-- Three different mailboxes, each with an account at least a day old. The name
-- must be free too, also of brands that staff held back or took down.
create or replace function private.list_brand_if_ready(p_brand uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time, or two brands with one name could both get in. Whatever is
  -- passed over here is looked at again on the next follow.
  if not pg_try_advisory_xact_lock(hashtextextended('list brands', 0)) then
    return;
  end if;
  update public.brands b set listing = 'public', auto_listed_at = now()
  where b.id = p_brand and b.status = 'published' and b.listing = 'private' and b.name_confirmed
    and not exists (
      select 1 from public.brands other
      where other.id <> b.id and (other.listing in ('public', 'held') or other.status in ('rejected', 'archived'))
        and private.normalize_search(b.name) in (private.normalize_search(other.name), private.normalize_search(other.name_ar)))
    and (
      select count(distinct private.mailbox(u.email)) from public.user_followed_brands f
      join accounts.users u on u.id = f.user_id and u.email_verified and u.created_at <= now() - interval '1 day'
      where f.brand_id = b.id) >= 3;
end $$;

-- Accounts grow old enough without anybody pressing anything, so each follow
-- looks at every brand that is waiting, not only its own.
create or replace function private.brand_followed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_brand uuid;
begin
  for v_brand in
    select b.id from public.brands b
    where b.status = 'published' and b.listing = 'private' and b.name_confirmed
      and (select count(*) from public.user_followed_brands f where f.brand_id = b.id) >= 3
    order by b.created_at, b.id
  loop
    perform private.list_brand_if_ready(v_brand);
  end loop;
  return null;
end $$;
drop trigger user_followed_brands_listing on public.user_followed_brands;
create trigger user_followed_brands_listing after insert on public.user_followed_brands
  for each statement execute function private.brand_followed();
create index brands_waiting on public.brands (created_at, id) where status = 'published' and listing = 'private' and name_confirmed;

-- ---------------------------------------------------------------------------
-- Lists and cards: the same as before, without what the rule above hides
-- ---------------------------------------------------------------------------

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
  left join public.brands b on b.id = case when mine then s.custom_brand_id else p.brand_id end and private.can_view_brand(b.id)
  where s.product_id is not null or (p.status = 'published' and (p.brand_id is null or private.can_view_brand(p.brand_id)))
  order by wanted.position;
$$;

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
    left join public.brands b on b.id = p.brand_id
    where p.status = 'published'
      and (b.id is null or (b.status = 'published' and (b.listing = 'public' or private.follows_brand(b.id)
        or (b.slug = p_brand and private.can_view_brand(b.id)))))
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
    where s.created_at > now() - interval '30 days' and (b.id is null or (b.status = 'published' and b.listing = 'public'))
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
      where l.category_id = shop_categories.id and (b.id is null or (b.status = 'published' and (b.listing = 'public' or private.follows_brand(b.id))))
      order by i.url is null, i.url = any (used), p.published_at desc
      limit 1;
    if found then
      used := used || v_url;
      return next;
    end if;
  end loop;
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
        where b.id = products.brand_id and (b.status <> 'published' or (b.listing <> 'public' and not private.follows_brand(b.id))))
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

-- The same as before, but a name is matched only to a brand this shopper may see.
create or replace function public.save_submission(p_id uuid, p jsonb) returns uuid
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
      where status = 'published' and (listing = 'public' or private.follows_brand(id)) and private.normalize_search(p ->> 'brand') <> ''
        and private.normalize_search(p ->> 'brand') in (private.normalize_search(name), private.normalize_search(name_ar))
      order by listing = 'public' desc, is_featured desc, id limit 1;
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
