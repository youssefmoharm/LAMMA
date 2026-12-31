-- Sharing a collection by link. A collection is private until its owner makes a
-- link, and private again once they take the link back: the key is the row, so
-- an old link never opens anything again. Whoever holds the link sees the same
-- page, with an account or without one.

create table public.collection_shares (
  collection_id uuid primary key,
  user_id uuid not null,
  -- 122 random bits, made here and never chosen by anybody.
  key uuid not null unique default gen_random_uuid(),
  -- Whether to show the products that the owner described themselves.
  includes_own boolean not null default false,
  created_at timestamptz not null default now(),
  -- Goes with the collection, and so with the account.
  foreign key (collection_id, user_id) references public.collections (id, user_id) on delete cascade
);
comment on column public.collection_shares.key is 'Opens the collection to anybody who has it. Keep it out of logs.';

alter table public.collection_shares enable row level security;
grant select, delete on public.collection_shares to lamma_shopper;
grant insert (collection_id, user_id, includes_own), update (includes_own) on public.collection_shares to lamma_shopper;
create policy "Own shares" on public.collection_shares for all to lamma_shopper
  using (user_id = (select private.viewer_id())) with check (user_id = (select private.viewer_id()));

-- What a link may show of each product, in one place.
--   listed: LAMMA shows it to everybody already
--   own:    only the owner's description exists, so it is theirs to share
--   hidden: everything else, such as a brand only its followers see, or a
--           product or brand that staff took down
-- It asks about everybody and never about who is looking.
create function private.collection_items(p_collection uuid)
returns table (product_id uuid, user_id uuid, added_at timestamptz, kind text)
language sql stable security definer set search_path = '' as $$
  select i.product_id, i.user_id, i.created_at,
    case
      when p.status = 'published' and (p.brand_id is null or (b.status = 'published' and b.listing = 'public')) then 'listed'
      when p.status = 'pending' and private.is_personal(p.status, s.custom_title) then 'own'
      else 'hidden'
    end
  from public.collection_products i
  join public.products p on p.id = i.product_id
  join public.saved_products s on s.user_id = i.user_id and s.product_id = i.product_id
  left join public.brands b on b.id = p.brand_id
  where i.collection_id = p_collection;
$$;

-- The same, for whoever holds a key: only what that link shows.
create function private.shared_items(p_key uuid)
returns table (product_id uuid, user_id uuid, added_at timestamptz, kind text)
language sql stable security definer set search_path = '' as $$
  select i.* from public.collection_shares share
  cross join lateral private.collection_items(share.collection_id) as i
  where share.key = p_key and (i.kind = 'listed' or (i.kind = 'own' and share.includes_own));
$$;

-- For the owner: the link if there is one, and what it shows or would show.
create function public.my_collection_sharing(p_id uuid)
returns table (key uuid, includes_own boolean, listed_count bigint, own_count bigint, hidden_count bigint)
language sql stable security definer set search_path = '' as $$
  select share.key, coalesce(share.includes_own, false),
    (select count(*) from private.collection_items(c.id) as i where i.kind = 'listed'),
    (select count(*) from private.collection_items(c.id) as i where i.kind = 'own'),
    (select count(*) from private.collection_items(c.id) as i where i.kind = 'hidden')
  from public.collections c
  left join public.collection_shares share on share.collection_id = c.id
  where c.id = p_id and c.user_id = (select private.viewer_id());
$$;
grant execute on function public.my_collection_sharing(uuid) to lamma_shopper;

-- No row for a key that opens nothing. Says nothing about the owner, nor that
-- anything is left out. The cover is one of LAMMA's own photos, never the owner's.
create function public.shared_collection(p_key uuid)
returns table (name text, item_count bigint, cover text)
language sql stable security definer set search_path = '' as $$
  select c.name,
    (select count(*) from private.shared_items(p_key)),
    (select image.id::text from private.shared_items(p_key) as i
      join public.product_images image on image.product_id = i.product_id
      where i.kind = 'listed' order by i.added_at desc, i.product_id, image.position limit 1)
  from public.collection_shares share
  join public.collections c on c.id = share.collection_id
  where share.key = p_key;
$$;

create function public.shared_products(p_key uuid, p_limit integer default 24) returns setof public.product_card
language sql stable security definer set search_path = '' as $$
  select * from private.product_cards(array(
    select product_id from private.shared_items(p_key)
    where kind = 'listed' order by added_at desc, product_id
    limit least(greatest(p_limit, 0), 241)
  ));
$$;

-- What the owner added by link: name, brand, photo and the shop's own page. Not
-- their price, description or note, nor the link exactly as they pasted it,
-- which can carry something personal.
create function public.shared_finds(p_key uuid, p_limit integer default 24)
returns table (product_id uuid, title text, has_photo boolean, brand_slug text, brand_name text, brand_name_ar text, url text)
language sql stable security definer set search_path = '' as $$
  select i.product_id, s.custom_title, s.custom_image_url is not null, b.slug, coalesce(b.name, s.custom_brand_name), b.name_ar, p.canonical_url
  from private.shared_items(p_key) as i
  join public.saved_products s on s.user_id = i.user_id and s.product_id = i.product_id
  join public.products p on p.id = i.product_id
  left join public.brands b on b.id = s.custom_brand_id and b.status = 'published' and b.listing = 'public'
  where i.kind = 'own'
  order by i.added_at desc, i.product_id
  limit least(greatest(p_limit, 0), 241);
$$;

-- For /photo/[key]: the shop's address of a photo that the owner added.
create function public.shared_photo(p_key uuid, p_product uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.custom_image_url
  from private.shared_items(p_key) as i
  join public.saved_products s on s.user_id = i.user_id and s.product_id = i.product_id
  where i.kind = 'own' and i.product_id = p_product;
$$;

grant execute on function
  public.shared_collection(uuid), public.shared_products(uuid, integer),
  public.shared_finds(uuid, integer), public.shared_photo(uuid, uuid)
  to lamma_visitor, lamma_shopper;
