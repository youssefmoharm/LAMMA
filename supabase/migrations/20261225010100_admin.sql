-- Phase 2: catalogue management for staff.
-- Staff never get write access to the tables. Each operation is one function
-- that checks the caller's role and applies everything in one transaction.

create function private.require_staff() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;
end $$;

create function public.admin_save_brand(p jsonb) returns uuid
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
    logo_path = p ->> 'logo_path',
    origin_country_code = p ->> 'origin_country_code',
    status = (p ->> 'status')::public.record_status,
    verification = (p ->> 'verification')::public.verification_status,
    is_featured = (p ->> 'is_featured')::boolean
  where id = v_id;
  if not found then
    raise exception 'brand not found' using errcode = 'P0002';
  end if;
  delete from public.brand_categories where brand_id = v_id;
  insert into public.brand_categories (brand_id, category_id)
    select v_id, value::uuid from jsonb_array_elements_text(p -> 'category_ids') on conflict do nothing;
  return v_id;
end $$;

create function public.admin_save_product(p jsonb) returns uuid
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

  delete from public.product_images where product_id = v_id;
  insert into public.product_images (product_id, url, position)
    select v_id, value, ordinality - 1 from jsonb_array_elements_text(p -> 'image_urls') with ordinality;

  if v_states_facts and v_checked then
    insert into public.product_sources (product_id, source, source_url)
      values (v_id, 'admin', p ->> 'product_url') returning id into v_source;
    insert into public.product_observations (product_id, product_source_id, price, currency_code, availability)
      values (v_id, v_source, v_price, v_currency, v_availability);
  end if;
  return v_id;
end $$;

create function public.admin_save_category(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
begin
  perform private.require_staff();
  if v_id is null then
    insert into public.product_categories (slug, name_en, name_ar, sort_order, is_interest)
    values (p ->> 'slug', p ->> 'name_en', p ->> 'name_ar', (p ->> 'sort_order')::smallint, (p ->> 'is_interest')::boolean)
    returning id into v_id;
  else
    -- The slug is part of public links, so it is fixed once created.
    update public.product_categories set
      name_en = p ->> 'name_en', name_ar = p ->> 'name_ar',
      sort_order = (p ->> 'sort_order')::smallint, is_interest = (p ->> 'is_interest')::boolean
    where id = v_id;
    if not found then
      raise exception 'category not found' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;

-- Staff roles: administrators only.
create function public.admin_list_staff()
returns table (user_id uuid, email text, role public.app_role, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select r.user_id, u.email::text, r.role, r.granted_at
    from public.user_roles r join auth.users u on u.id = r.user_id
    order by r.role desc, u.email;
end $$;

create function public.admin_set_role(p_email text, p_role public.app_role, p_grant boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  -- Unconfirmed addresses may not belong to the person who typed them.
  select id into v_user from auth.users
    where email = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v_user is null then
    raise exception 'no confirmed account' using errcode = 'P0002';
  end if;
  if p_grant then
    insert into public.user_roles (user_id, role) values (v_user, p_role) on conflict do nothing;
  else
    lock table public.user_roles in share row exclusive mode;
    delete from public.user_roles where user_id = v_user and role = p_role;
    if not exists (select 1 from public.user_roles where role = 'admin') then
      raise exception 'last admin' using errcode = 'P0001', hint = 'last_admin';
    end if;
  end if;
end $$;

-- Plain counts of what is really there.
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return jsonb_build_object(
    'accounts', (select count(*) from public.user_profiles),
    'new_accounts', (select count(*) from public.user_profiles where created_at > now() - interval '7 days'),
    'saves', (select count(*) from public.saved_products where created_at > now() - interval '7 days'),
    'store_visits', (select count(*) from public.product_events
      where event = 'outbound_click' and created_at > now() - interval '7 days'),
    'brands', (select count(*) from public.brands where status = 'published'),
    'pending_brands', (select count(*) from public.brands where status = 'pending'),
    'products', (select count(*) from public.products where status = 'published'),
    'pending_products', (select count(*) from public.products where status = 'pending'),
    'stale_products', (select count(*) from public.products
      where status = 'published' and price is not null and last_verified_at < now() - interval '14 days'));
end $$;

grant execute on function
  public.admin_overview(), public.admin_save_brand(jsonb), public.admin_save_product(jsonb), public.admin_save_category(jsonb),
  public.admin_list_staff(), public.admin_set_role(text, public.app_role, boolean)
  to authenticated;

-- Published names are public already; this lets staff search by them.
grant select (search_text) on public.brands to authenticated;

-- Staff may review readings and sources; nobody else can.
grant select on public.brand_sources, public.product_sources, public.product_observations to authenticated;
create policy "Staff read brand sources" on public.brand_sources for select to authenticated
  using ((select private.is_staff()));
create policy "Staff read product sources" on public.product_sources for select to authenticated
  using ((select private.is_staff()));
create policy "Staff read readings" on public.product_observations for select to authenticated
  using ((select private.is_staff()));

-- Official brand logos. Public to read; staff write. No SVG, which can carry script.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-logos', 'brand-logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "Staff add brand logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'brand-logos' and (select private.is_staff()));
create policy "Staff delete brand logos" on storage.objects for delete to authenticated
  using (bucket_id = 'brand-logos' and (select private.is_staff()));
create policy "Staff list brand logos" on storage.objects for select to authenticated
  using (bucket_id = 'brand-logos' and (select private.is_staff()));
