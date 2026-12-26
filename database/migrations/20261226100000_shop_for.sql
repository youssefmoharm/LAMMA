-- Whose clothes a shopper wants to see. Null means they never said, and their
-- interests answer for them.
alter table public.user_profiles
  add column shop_for text check (shop_for in ('men', 'women', 'all'));
grant update (shop_for) on public.user_profiles to lamma_shopper;

create function public.my_shop_for() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select shop_for from public.user_profiles where id = (select private.viewer_id())),
    (select case when count(*) = 1 then min(c.slug) end
       from public.user_interests i join public.product_categories c on c.id = i.category_id
      where i.user_id = (select private.viewer_id()) and c.slug in ('men', 'women')),
    'all');
$$;
grant execute on function public.my_shop_for() to lamma_shopper;

-- Which of these pages a shopper has saved, as the product's id and address.
create function public.my_saved_links(p_urls text[]) returns table (id uuid, canonical_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.canonical_url from public.products p
  join public.saved_products s on s.product_id = p.id and s.user_id = (select private.viewer_id())
  where p.canonical_url = any (p_urls);
$$;
grant execute on function public.my_saved_links(text[]) to lamma_shopper;

-- The stores of every brand this shopper follows, including those that staff
-- have not published yet, which only their followers may know about.
create function public.my_brand_stores()
returns table (id uuid, slug text, name text, name_ar text, website_url text, domain text)
language sql stable security definer set search_path = '' as $$
  select b.id, case when b.status = 'published' then b.slug end, b.name, b.name_ar, b.website_url, b.website_domain
  from public.user_followed_brands f
  join public.brands b on b.id = f.brand_id and b.status in ('published', 'pending')
  where f.user_id = (select private.viewer_id()) and b.website_domain is not null and b.website_url is not null
  order by f.created_at desc, b.id limit 60;
$$;
grant execute on function public.my_brand_stores() to lamma_shopper;

-- Ranks recent products by plain, explainable signals. Weights are the whole
-- algorithm: change them here. p_at freezes the signals so that the order holds
-- still while someone scrolls, saves and follows.
create or replace function public.home_feed(p_at timestamptz default now(), p_limit integer default 24)
returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  with
  candidates as (
    select id, brand_id, published_at from public.products
    where status = 'published' and published_at <= p_at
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
