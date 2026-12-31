-- Telling shoppers that something they saved got cheaper.
--
-- A daily job reads the stores' own prices. It works as a role of its own,
-- which can call the keeper_ functions below and nothing else.

do $$
begin
  -- Roles belong to the whole server, so another database may have made it.
  if not exists (select 1 from pg_roles where rolname = 'lamma_keeper') then
    create role lamma_keeper nologin;
  end if;
end $$;
grant lamma_keeper to lamma_app with inherit false, set true;
grant usage on schema public to lamma_keeper;

-- When each product's price was last looked for, and when to look again.
create table public.price_checks (
  product_id uuid primary key references public.products (id) on delete cascade,
  checked_at timestamptz,
  next_at timestamptz not null,
  -- In a row. Each one doubles the wait.
  failures smallint not null default 0,
  reason text check (char_length(reason) <= 40)
);
create index on public.price_checks (next_at);
-- No privileges and no policies on purpose.
alter table public.price_checks enable row level security;

alter table public.notifications
  -- What it cost before, for this shopper. The new price is the reading's.
  add column old_price numeric(12, 2) check (old_price > 0),
  add column emailed_at timestamptz,
  add constraint notifications_price_before check (type <> 'price_change' or old_price is not null);
create index on public.notifications (user_id, product_id, created_at desc) where type = 'price_change';
create index on public.notifications (created_at) where emailed_at is null;

-- ---------------------------------------------------------------------------
-- What counts as a drop
-- ---------------------------------------------------------------------------

-- What the store's page said when this shopper added the link, or null. They
-- could have forged it, but only to mislead themselves.
create function private.price_on_page(p_user uuid, p_product uuid, p_currency text) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(extracted -> 'price') = 'number' and extracted ->> 'currency' = p_currency
      and (extracted ->> 'price')::numeric between 0.01 and 9999999999 then round((extracted ->> 'price')::numeric, 2) end
  from public.url_submissions
  where user_id = p_user and product_id = p_product and details is not null
  order by details_at desc limit 1;
$$;

-- The price this shopper would compare today's with, or null when none is known.
--
-- It is the highest price since they saved the product or were last told, but
-- never more than when they saved it. So a store that raises a price and then
-- "drops" it back has not made anything cheaper for them. Only prices read from
-- the store count, never one the shopper typed.
create function private.price_to_beat(p_user uuid, p_product uuid, p_currency text) returns numeric
language sql stable security definer set search_path = '' as $$
  with known as (
    select price, observed_at from public.product_observations
    where product_id = p_product and price > 0 and currency_code = p_currency
  ), told as (
    select o.price, o.observed_at from public.notifications n
    join public.product_observations o on o.id = n.observation_id
    where n.user_id = p_user and n.product_id = p_product and n.type = 'price_change'
      and o.currency_code = p_currency
    order by n.created_at desc limit 1
  ), at_save as (
    select s.created_at as at, coalesce(
      private.price_on_page(p_user, p_product, p_currency),
      (select price from known where observed_at <= s.created_at order by observed_at desc limit 1),
      (select price from known where observed_at > s.created_at order by observed_at limit 1)) as price
    from public.saved_products s where s.user_id = p_user and s.product_id = p_product
  ), last_known as (
    -- Whichever they learned later.
    select price, observed_at as at from told where observed_at >= (select at from at_save)
    union all
    select price, at from at_save where not exists (select 1 from told where observed_at >= at_save.at)
  )
  select least(a.price, greatest(l.price, (select max(price) from known where observed_at > l.at)))
  from at_save a, last_known l;
$$;

-- ---------------------------------------------------------------------------
-- The daily job
-- ---------------------------------------------------------------------------

-- Hands out what to look at next: saved products first, then published ones,
-- the longest unread first. Handing out also puts them off for an hour, so
-- that two runs at once never ask for the same page.
create function public.keeper_take_products(p_limit integer, p_per_store integer)
-- With the price known so far, to hold the next one against.
returns table (id uuid, url text, store text, price numeric, currency_code text)
language sql volatile security definer set search_path = '' as $$
  with due as (
    select p.id, p.canonical_url, p.price, p.currency_code, private.link_domain(p.canonical_url) as store, c.checked_at,
      exists (select 1 from public.saved_products s where s.product_id = p.id) as is_saved
    from public.products p left join public.price_checks c on c.product_id = p.id
    where (c.next_at is null or c.next_at <= now())
      and (p.status = 'published' and p.price is not null
        or exists (select 1 from public.saved_products s where s.product_id = p.id))
  ), ranked as (
    select due.*, row_number() over (partition by due.store order by is_saved desc, checked_at nulls first, due.id) as place from due
  ), taken as (
    select * from ranked where place <= p_per_store order by is_saved desc, checked_at nulls first, ranked.id limit p_limit
  ), put_off as (
    insert into public.price_checks as c (product_id, next_at) select taken.id, now() + interval '1 hour' from taken
    on conflict (product_id) do update set next_at = excluded.next_at
  )
  select taken.id, taken.canonical_url, taken.store, taken.price, taken.currency_code from taken order by is_saved desc, checked_at nulls first, taken.id;
$$;

-- Keeps what the store said and tells whoever saved it if it got cheaper.
-- Returns how many were told.
create function public.keeper_record_price(
  p_product uuid, p_price numeric, p_original numeric, p_currency text, p_availability public.availability
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_reading uuid;
  v_told integer := 0;
begin
  -- A little less than a day, so that a run that starts early still finds it.
  insert into public.price_checks as c (product_id, checked_at, next_at) values (p_product, now(), now() + interval '20 hours')
    on conflict (product_id) do update set checked_at = excluded.checked_at, next_at = excluded.next_at, failures = 0, reason = null;

  v_reading := private.record_reading(p_product, 'public_metadata', p_price, p_original, p_currency, p_availability);
  if v_reading is null or p_price is null or p_currency is null then
    return 0;
  end if;

  -- Personal copies follow the store too, unless the shopper typed a price of their own.
  update public.saved_products s
    set custom_price = p_price, custom_currency_code = p_currency, custom_price_at = now()
    where s.product_id = p_product and s.custom_title is not null
      and (s.custom_price is null
        or s.custom_price = private.price_on_page(s.user_id, p_product, s.custom_currency_code)
        or exists (select 1 from public.product_observations o
          where o.product_id = p_product and o.price = s.custom_price and o.currency_code = s.custom_currency_code));

  -- Not worth telling: something that cannot be bought, and less than 5% off.
  -- Less than a third of the price is more likely a mistake on the page than a
  -- sale, as in isPlausible (apps/web/src/lib/stores/current-offer.ts).
  if p_availability <> 'out_of_stock' then
    insert into public.notifications (user_id, type, product_id, observation_id, old_price)
      select s.user_id, 'price_change', p_product, v_reading, was.price
      from public.saved_products s
      join public.user_preferences u on u.user_id = s.user_id and u.notify_price_changes
      cross join lateral (select private.price_to_beat(s.user_id, p_product, p_currency) as price) as was
      where s.product_id = p_product and p_price between was.price / 3 and was.price * 0.95;
    get diagnostics v_told = row_count;
  end if;
  return v_told;
end $$;

-- The store did not answer, or not with a product. Waits 2 days, then 4, up to 14.
create function public.keeper_price_failed(p_product uuid, p_reason text) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.price_checks as c (product_id, checked_at, next_at, failures, reason)
    values (p_product, now(), now() + interval '44 hours', 1, left(p_reason, 40))
    on conflict (product_id) do update set
      checked_at = now(), failures = least(c.failures + 1, 10), reason = excluded.reason,
      next_at = now() + least(power(2, least(c.failures + 1, 10)), 14) * interval '1 day' - interval '4 hours';
$$;

-- ---------------------------------------------------------------------------
-- Reading the alerts
-- ---------------------------------------------------------------------------

-- An alert shows only while the product is still saved. Undo brings both back.
create function public.my_alerts(p_limit integer default 60)
returns table (
  id uuid, created_at timestamptz, is_new boolean, product_id uuid, title text, photo text,
  brand_slug text, brand_name text, brand_name_ar text, merchant_name text, is_personal boolean,
  old_price numeric, new_price numeric, currency_code text, read_from_store_at timestamptz,
  -- The store's price by now, when it is no longer the one in the alert.
  later_price numeric
)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select n.* from public.notifications n
    join public.saved_products s on s.user_id = n.user_id and s.product_id = n.product_id
    where n.user_id = (select private.viewer_id()) and n.type = 'price_change'
    order by n.created_at desc, n.id limit least(greatest(p_limit, 0), 200)
  )
  select m.id, m.created_at, m.read_at is null, m.product_id, c.title, c.photo,
    c.brand_slug, c.brand_name, c.brand_name_ar, c.merchant_name, c.is_personal,
    m.old_price, o.price, o.currency_code, o.observed_at,
    (select case when l.price <> o.price then l.price end from public.product_observations l
      where l.product_id = m.product_id and l.currency_code = o.currency_code and l.price is not null
      order by l.observed_at desc, l.id = o.id limit 1)
  from mine m
  join public.product_observations o on o.id = m.observation_id
  join private.product_cards(array(select distinct mine.product_id from mine)) c on c.id = m.product_id
  order by m.created_at desc, m.id;
$$;

-- For the email. Only fresh ones that nobody has seen on the site yet, so that
-- a sender that starts working after a month does not send a month of news.
create function public.keeper_unsent_alerts(p_people integer)
returns table (
  user_id uuid, email text, locale text, alert_id uuid, title text,
  old_price numeric, new_price numeric, currency_code text
)
language sql stable security definer set search_path = '' as $$
  with unsent as (
    select n.*, u.email, f.locale, min(n.created_at) over (partition by n.user_id) as first_at
    from public.notifications n
    join public.saved_products s on s.user_id = n.user_id and s.product_id = n.product_id
    join accounts.users u on u.id = n.user_id and u.email_verified
    join public.user_profiles f on f.id = n.user_id
    join public.user_preferences c on c.user_id = n.user_id and c.notify_price_changes
    where n.type = 'price_change' and n.emailed_at is null and n.read_at is null and n.created_at > now() - interval '2 days'
  ), chosen as (
    select unsent.*, dense_rank() over (order by first_at, unsent.user_id) as person from unsent
  )
  select c.user_id, c.email, c.locale, c.id, coalesce(case when private.is_personal(p.status, s.custom_title) then s.custom_title else p.title end, ''),
    c.old_price, o.price, o.currency_code
  from chosen c
  join public.products p on p.id = c.product_id
  join public.saved_products s on s.user_id = c.user_id and s.product_id = c.product_id
  join public.product_observations o on o.id = c.observation_id
  where c.person <= p_people order by c.person, c.created_at desc, c.id;
$$;

create function public.keeper_alerts_emailed(p_ids uuid[]) returns void
language sql volatile security definer set search_path = '' as $$
  update public.notifications set emailed_at = now() where id = any (p_ids);
$$;

grant execute on function
  public.keeper_take_products(integer, integer),
  public.keeper_record_price(uuid, numeric, numeric, text, public.availability),
  public.keeper_price_failed(uuid, text),
  public.keeper_unsent_alerts(integer), public.keeper_alerts_emailed(uuid[])
  to lamma_keeper;
grant execute on function public.my_alerts(integer) to lamma_shopper;
