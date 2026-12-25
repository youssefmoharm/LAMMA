-- Privileges and row-level security for the catalogue and the library.

-- Definer functions avoid mutual recursion between the products and
-- saved_products policies.
create function private.has_saved(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.saved_products
    where product_id = p_product and user_id = (select auth.uid())
  );
$$;

create function private.can_view_product(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.products p
    where p.id = p_product
      and (p.status = 'published' or p.submitted_by = (select auth.uid()))
  );
$$;

create function private.is_published_brand(p_brand uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.brands where id = p_brand and status = 'published');
$$;

grant execute on function
  private.has_saved(uuid), private.can_view_product(uuid), private.is_published_brand(uuid)
  to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'product_categories','merchants','brands','brand_categories','brand_sources','products',
    'product_category_links','product_images','product_variants','product_sources',
    'product_observations','user_interests','user_followed_brands','saved_products','collections',
    'collection_products','product_events','url_submissions','notifications','reports',
    'merchant_integrations','affiliate_clicks'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Catalogue: read-only to clients. submitted_by is deliberately not granted,
-- so nobody can learn who added a brand or product.
grant select on public.product_categories, public.merchants, public.brand_categories,
  public.product_category_links, public.product_images, public.product_variants
  to anon, authenticated;
grant select (id, slug, name, name_ar, description_en, description_ar, website_url, website_domain,
  logo_path, origin_country_code, status, verification, is_featured, created_at, updated_at)
  on public.brands to anon, authenticated;
grant select (id, brand_id, merchant_id, title, description, product_url, canonical_url, price,
  original_price, currency_code, availability, source, status, is_featured, last_verified_at,
  created_at, updated_at, published_at)
  on public.products to anon, authenticated;

create policy "Categories are public" on public.product_categories for select using (true);
create policy "Merchants are public" on public.merchants for select using (true);

create policy "Published brands are public" on public.brands for select to anon
  using (status = 'published');
create policy "Published and own submitted brands" on public.brands for select to authenticated
  using (status = 'published' or submitted_by = (select auth.uid()) or (select private.is_staff()));

create policy "Published products are public" on public.products for select to anon
  using (status = 'published');
create policy "Published, submitted and saved products" on public.products for select to authenticated
  using (
    status = 'published'
    or submitted_by = (select auth.uid())
    or (select private.is_staff())
    or private.has_saved(id)
  );

-- These follow the visibility of the row they describe.
create policy "Follows brand visibility" on public.brand_categories for select
  using (exists (select 1 from public.brands b where b.id = brand_id));
create policy "Follows product visibility" on public.product_category_links for select
  using (exists (select 1 from public.products p where p.id = product_id));
create policy "Follows product visibility" on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_id));
create policy "Follows product visibility" on public.product_variants for select
  using (exists (select 1 from public.products p where p.id = product_id));

-- Library: owner only.
grant select, insert, delete on public.user_interests, public.user_followed_brands,
  public.collection_products to authenticated;
grant select, insert, delete on public.saved_products, public.collections to authenticated;
grant update (custom_title, custom_image_url, custom_price, custom_currency_code,
  custom_brand_name, custom_category_id, note) on public.saved_products to authenticated;
grant update (name) on public.collections to authenticated;

create policy "Own interests" on public.user_interests for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Read own follows" on public.user_followed_brands for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Follow published brands" on public.user_followed_brands for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_published_brand(brand_id));
create policy "Unfollow" on public.user_followed_brands for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own saves" on public.saved_products for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Save visible products" on public.saved_products for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_view_product(product_id));
create policy "Edit own saves" on public.saved_products for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Remove own saves" on public.saved_products for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Own collections" on public.collections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own collection items" on public.collection_products for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert on public.product_events to authenticated;
create policy "Read own events" on public.product_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Record own events" on public.product_events for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_view_product(product_id));

-- Submissions are written by the extraction service, never by the browser.
grant select on public.url_submissions to authenticated;
create policy "Read own submissions" on public.url_submissions for select to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "Read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Mark own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Clear own notifications" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

grant insert (reporter_id, brand_id, product_id, reason, details) on public.reports to authenticated;
create policy "File a report" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

-- brand_sources, product_sources, product_observations, merchant_integrations
-- and affiliate_clicks have no client privileges and no policies on purpose.

-- Onboarding in one transaction, under the caller's own policies.
create function public.complete_onboarding(p_category_ids uuid[], p_brand_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from public.user_interests
    where user_id = uid and category_id <> all (coalesce(p_category_ids, '{}'));
  insert into public.user_interests (user_id, category_id)
    select uid, c from unnest(coalesce(p_category_ids, '{}')) as c
    on conflict do nothing;
  insert into public.user_followed_brands (user_id, brand_id)
    select uid, b from unnest(coalesce(p_brand_ids, '{}')) as b
    on conflict do nothing;
  update public.user_profiles set onboarded_at = coalesce(onboarded_at, now()) where id = uid;
end $$;
grant execute on function public.complete_onboarding(uuid[], uuid[]) to authenticated;

-- Avatars: private bucket, one folder per account.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Read own avatar" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
