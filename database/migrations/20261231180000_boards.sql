-- Collections as boards, and Saved by price. Both functions are as they were
-- in 20261225020000_adding.sql, except for what the comments point out.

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
    -- The price on the card: the shopper's own for a personal product.
    cross join lateral (select case when mine then s.custom_price else p.price end as price) as shown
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
      -- Products without a price come last either way.
      case when p_sort = 'price_asc' then shown.price end asc nulls last,
      case when p_sort = 'price_desc' then shown.price end desc nulls last,
      coalesce(cp.created_at, s.created_at) desc, s.product_id
    limit least(greatest(p_limit, 0), 241)
  ));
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
      -- Five photos fill a cover, where there used to be three.
      where card.photo is not null order by card.ordinality limit 5
    )
  from public.collections c
  where c.user_id = (select private.viewer_id()) and (p_id is null or c.id = p_id)
  order by c.updated_at desc, c.id;
$$;
