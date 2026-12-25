-- Phase 2: search, feed ranking, and the lists behind Saved and Collections.

-- ---------------------------------------------------------------------------
-- Search text
-- ---------------------------------------------------------------------------

-- Folds the spelling differences people don't think about when typing Arabic:
-- vowel marks, stretched letters, hamza forms, final ya and ta marbuta, and
-- Arabic digits. The shopper's own query is never changed on screen.
create function private.normalize_search(p_text text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(
    translate(
      regexp_replace(lower(coalesce(p_text, '')), '[\u064B-\u0652\u0670\u0640]', '', 'g'),
      'أإآٱىةؤئ٠١٢٣٤٥٦٧٨٩',
      'اااايهوي0123456789'
    ),
    '\s+', ' ', 'g'
  ));
$$;

-- Trims the endings and the article that most often differ between a query and
-- a title: "الشنط" and "شنطة" both find "شنط", "hoodies" finds "hoodie".
create function private.search_stem(p_word text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case
    when p_word like 'ال%' and char_length(p_word) > 4 then private.search_stem(substr(p_word, 3))
    when p_word like '%ات' and char_length(p_word) > 5 then left(p_word, -2)
    when p_word like '%ه' and char_length(p_word) > 3 then left(p_word, -1)
    when p_word ~ '^[a-z]{3,}(ss|sh|ch|x)es$' then left(p_word, -2)
    when p_word ~ '^[a-z]{2,}[^s]s$' then left(p_word, -1)
    else p_word
  end;
$$;

-- LIKE patterns for a query, one per word. No words means no restriction.
create function private.search_patterns(p_query text) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(array_agg('%' || regexp_replace(private.search_stem(word), '([\\%_])', '\\\1', 'g') || '%'), '{}')
  from (
    select word from unnest(string_to_array(private.normalize_search(left(p_query, 100)), ' ')) as word
    where word <> '' limit 8
  ) as words;
$$;
grant execute on function
  private.normalize_search(text), private.search_stem(text), private.search_patterns(text)
  to lamma_visitor, lamma_shopper;

create extension if not exists pg_trgm with schema extensions;

alter table public.brands add column search_text text
  generated always as (private.normalize_search(name || ' ' || coalesce(name_ar, ''))) stored;
create index brands_search on public.brands using gin (search_text extensions.gin_trgm_ops);

alter table public.products
  add column search_text text not null default '',
  -- When the merchant released it, if the source says so. "New" is only ever
  -- shown from this date, never from the day LAMMA happened to list it.
  add column released_at timestamptz;
create index products_search on public.products using gin (search_text extensions.gin_trgm_ops);

-- Title, brand and category names in both languages, so that "sneakers" and
-- "سنيكرز" find the same shoes.
create function private.product_search_text(p_product uuid, p_title text, p_brand uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.normalize_search(concat_ws(' ',
    p_title,
    (select concat_ws(' ', b.name, b.name_ar) from public.brands b where b.id = p_brand),
    (select string_agg(c.name_en || ' ' || c.name_ar, ' ')
       from public.product_category_links l
       join public.product_categories c on c.id = l.category_id
      where l.product_id = p_product)
  ));
$$;

create function private.set_product_search() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.search_text := private.product_search_text(new.id, new.title, new.brand_id);
  return new;
end $$;
create trigger products_search_text before insert or update of title, brand_id, search_text on public.products
  for each row execute function private.set_product_search();

create function private.refresh_product_search() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'brands' then
    update public.products set search_text = '' where brand_id = new.id;
  elsif tg_table_name = 'product_categories' then
    update public.products set search_text = ''
      where id in (select product_id from public.product_category_links where category_id = new.id);
  elsif tg_op = 'DELETE' then
    update public.products set search_text = '' where id = old.product_id;
  else
    update public.products set search_text = '' where id = new.product_id;
  end if;
  return null;
end $$;
create trigger brands_refresh_search after update of name, name_ar on public.brands
  for each row execute function private.refresh_product_search();
create trigger categories_refresh_search after update of name_en, name_ar on public.product_categories
  for each row execute function private.refresh_product_search();
create trigger links_refresh_search after insert or delete on public.product_category_links
  for each row execute function private.refresh_product_search();

grant select (released_at) on public.products to lamma_visitor, lamma_shopper;

-- ---------------------------------------------------------------------------
-- Product cards: the one shape every grid uses
-- ---------------------------------------------------------------------------

create type public.product_card as (
  id uuid,
  title text,
  image_url text,
  price numeric,
  original_price numeric,
  currency_code text,
  availability public.availability,
  last_verified_at timestamptz,
  is_new boolean,
  brand_id uuid,
  brand_slug text,
  brand_name text,
  brand_name_ar text,
  merchant_name text,
  -- False once a saved product has been taken off LAMMA.
  is_listed boolean,
  is_saved boolean
);

-- Keeps the order of p_ids, and drops anything the caller may not see.
create function private.product_cards(p_ids uuid[]) returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  select
    p.id, p.title,
    (select i.url from public.product_images i where i.product_id = p.id order by i.position limit 1),
    p.price, p.original_price, p.currency_code, p.availability, p.last_verified_at,
    coalesce(p.released_at between now() - interval '30 days' and now(), false),
    b.id, b.slug, b.name, b.name_ar, m.name,
    p.status in ('published', 'pending'),
    s.product_id is not null
  from unnest(p_ids) with ordinality as wanted (id, position)
  join public.products p on p.id = wanted.id
  join public.merchants m on m.id = p.merchant_id
  left join public.brands b on b.id = p.brand_id and b.status = 'published'
  left join public.saved_products s on s.product_id = p.id and s.user_id = (select private.viewer_id())
  where p.status = 'published' or p.submitted_by = (select private.viewer_id()) or s.product_id is not null
  order by wanted.position;
$$;
grant execute on function private.product_cards(uuid[]) to lamma_visitor, lamma_shopper;

-- ---------------------------------------------------------------------------
-- Home feed
-- ---------------------------------------------------------------------------

-- Ranks recent products by plain, explainable signals. Weights are the whole
-- algorithm: change them here. p_at freezes the signals so that the order holds
-- still while someone scrolls, saves and follows.
create function public.home_feed(p_at timestamptz default now(), p_limit integer default 24)
returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  with
  candidates as (
    select id, brand_id, published_at from public.products
    where status = 'published' and published_at <= p_at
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
grant execute on function public.home_feed(timestamptz, integer) to lamma_shopper;

-- ---------------------------------------------------------------------------
-- Discover
-- ---------------------------------------------------------------------------

create function public.search_products(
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

-- "Popular" has to mean something: at least five different people saved it in
-- the last 30 days. Below that, nothing is returned and nothing is shown.
create function public.popular_products(p_limit integer default 8) returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  select * from private.product_cards(array(
    select s.product_id from public.saved_products s
    join public.products p on p.id = s.product_id and p.status = 'published'
    where s.created_at > now() - interval '30 days'
    group by s.product_id having count(*) >= 5
    order by count(*) desc, s.product_id
    limit least(greatest(p_limit, 0), 48)
  ));
$$;

grant execute on function
  public.search_products(text, text, text, text, numeric, numeric, text, boolean, text, integer),
  public.popular_products(integer)
  to lamma_visitor, lamma_shopper;

-- Categories that have something in them, each with a photo no other one uses
-- where possible.
create function public.shop_categories()
returns table (id uuid, slug text, name_en text, name_ar text, cover text)
language plpgsql stable security definer set search_path = '' as $$
declare
  used text[] := '{}';
begin
  for id, slug, name_en, name_ar in
    select c.id, c.slug, c.name_en, c.name_ar from public.product_categories c order by c.sort_order, c.slug
  loop
    cover := null;
    select i.url into cover
      from public.product_category_links l
      join public.products p on p.id = l.product_id and p.status = 'published'
      left join public.product_images i on i.product_id = p.id and i.position = 0
      where l.category_id = shop_categories.id
      order by i.url is null, i.url = any (used), p.published_at desc
      limit 1;
    if found then
      used := used || cover;
      return next;
    end if;
  end loop;
end $$;
grant execute on function public.shop_categories() to lamma_visitor, lamma_shopper;

-- ---------------------------------------------------------------------------
-- Brands: the one shape every brand list uses
-- ---------------------------------------------------------------------------

create type public.brand_card as (
  id uuid,
  slug text,
  name text,
  name_ar text,
  -- A key for LAMMA's own /photo address.
  logo text,
  origin_country_code text,
  verification public.verification_status,
  product_count bigint,
  covers text[],
  is_followed boolean
);

create function private.brand_cards(p_ids uuid[]) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select
    b.id, b.slug, b.name, b.name_ar,
    (select 'logo-' || l.id from public.brand_logos l where l.brand_id = b.id),
    b.origin_country_code, b.verification,
    (select count(*) from public.products p where p.brand_id = b.id and p.status = 'published'),
    array(
      select i.url from public.products p
      join lateral (
        select url from public.product_images where product_id = p.id order by position limit 1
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

create function public.list_brands(
  p_query text default null,
  p_category text default null,
  p_origin text default null,
  p_limit integer default 24
) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select b.id from public.brands b
    where b.status = 'published'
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

create function public.my_brands(p_limit integer default 24) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select f.brand_id from public.user_followed_brands f
    join public.brands b on b.id = f.brand_id and b.status = 'published'
    where f.user_id = (select private.viewer_id())
    order by f.created_at desc, f.brand_id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;

-- Not followed yet: brands that match the shopper's interests, then featured.
create function public.suggested_brands(p_limit integer default 6) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select b.id from public.brands b
    where b.status = 'published' and not exists (
      select 1 from public.user_followed_brands f
      where f.brand_id = b.id and f.user_id = (select private.viewer_id()))
    order by (
      select count(*) from public.brand_categories l
      join public.user_interests i on i.category_id = l.category_id and i.user_id = (select private.viewer_id())
      where l.brand_id = b.id) desc, b.is_featured desc, b.name, b.id
    limit least(greatest(p_limit, 0), 24)
  ));
$$;

-- Same threshold as popular products.
create function public.popular_brands(p_limit integer default 6) returns setof public.brand_card
language sql stable security definer set search_path = '' as $$
  select * from private.brand_cards(array(
    select f.brand_id from public.user_followed_brands f
    join public.brands b on b.id = f.brand_id and b.status = 'published'
    where f.created_at > now() - interval '30 days'
    group by f.brand_id having count(*) >= 5
    order by count(*) desc, f.brand_id
    limit least(greatest(p_limit, 0), 24)
  ));
$$;

grant execute on function
  public.list_brands(text, text, text, integer), public.popular_brands(integer) to lamma_visitor, lamma_shopper;
grant execute on function
  public.my_brands(integer), public.suggested_brands(integer) to lamma_shopper;

-- ---------------------------------------------------------------------------
-- Saved and collections
-- ---------------------------------------------------------------------------

create function public.my_saved(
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
    left join public.collection_products cp
      on cp.product_id = s.product_id and cp.collection_id = p_collection and cp.user_id = s.user_id
    where s.user_id = (select private.viewer_id())
      and (p_collection is null or cp.product_id is not null)
      and p.search_text like all (private.search_patterns(p_query))
      and (p_brand is null or p.brand_id = p_brand)
      and (p_category is null or exists (
        select 1 from public.product_category_links l
        where l.product_id = p.id and l.category_id = p_category))
    order by
      case when p_sort = 'oldest' then coalesce(cp.created_at, s.created_at) end asc,
      coalesce(cp.created_at, s.created_at) desc, s.product_id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;
grant select (search_text) on public.products to lamma_shopper;

-- What the Saved filters can offer: only brands and categories that are there.
create function public.my_saved_facets()
returns table (kind text, id uuid, name text, name_ar text, item_count bigint)
language sql stable security invoker set search_path = '' as $$
  select 'brand', b.id, b.name, b.name_ar, count(*)
    from public.saved_products s
    join public.products p on p.id = s.product_id
    join public.brands b on b.id = p.brand_id
    where s.user_id = (select private.viewer_id()) group by b.id, b.name, b.name_ar
  union all
  select 'category', c.id, c.name_en, c.name_ar, count(*)
    from public.saved_products s
    join public.product_category_links l on l.product_id = s.product_id
    join public.product_categories c on c.id = l.category_id
    where s.user_id = (select private.viewer_id()) group by c.id, c.name_en, c.name_ar
  order by 1, 3;
$$;

create function public.my_collections(p_id uuid default null)
returns table (id uuid, name text, item_count bigint, covers text[])
language sql stable security invoker set search_path = '' as $$
  select c.id, c.name,
    (select count(*) from public.collection_products cp where cp.collection_id = c.id),
    array(
      select i.url from public.collection_products cp
      join lateral (
        select url from public.product_images where product_id = cp.product_id order by position limit 1
      ) i on true
      where cp.collection_id = c.id order by cp.created_at desc limit 3
    )
  from public.collections c
  where c.user_id = (select private.viewer_id()) and (p_id is null or c.id = p_id)
  order by c.updated_at desc, c.id;
$$;

grant execute on function
  public.my_saved(text, uuid, uuid, uuid, text, integer),
  public.my_saved_facets(),
  public.my_collections(uuid)
  to lamma_shopper;

-- A collection counts as updated when its contents change.
create function private.touch_collection() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.collections set updated_at = now()
    where id = case when tg_op = 'DELETE' then old.collection_id else new.collection_id end;
  return null;
end $$;
create trigger collection_products_touch after insert or delete on public.collection_products
  for each row execute function private.touch_collection();
