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
