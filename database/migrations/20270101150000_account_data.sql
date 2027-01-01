-- Leaving LAMMA, and taking a copy of what it holds.
--
-- What goes with an account: everything that is about the person or that they
-- typed. What stays: the catalogue itself, with nothing on it that says who
-- added what. docs/architecture.md explains where the line is.

-- Who sent a suggestion, so that it can leave with them. The default is the
-- shopper asking; the owner's own work, such as this migration, has none.
alter table public.product_sources
  add column submitted_by uuid default private.viewer_id() references accounts.users (id) on delete set null;
create index on public.product_sources (submitted_by);

-- For what was sent before: the person whose link it is, if there is only one.
update public.product_sources s set submitted_by = sender.user_id
from (
  select product_id, submitted_url, (array_agg(distinct user_id))[1] as user_id
  from public.url_submissions
  where product_id is not null and details is not null
  group by product_id, submitted_url
  having count(distinct user_id) = 1
) as sender
where s.product_id = sender.product_id and s.source_url = sender.submitted_url and s.payload is not null;

-- As with brands and products, not even staff learn who it was.
revoke select on public.product_sources from lamma_shopper;
grant select (id, product_id, source, source_url, payload, retrieved_at) on public.product_sources to lamma_shopper;

-- These run whichever way an account is deleted, in the same transaction, and
-- each has one job. The foreign keys do the rest: they delete the profile,
-- photo, choices, follows, saves, collections, activity, links, sessions and
-- ways of signing in.

create function private.keep_an_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.user_roles where user_id = old.id and role = 'admin') then
    -- As in admin_set_role: two administrators cannot both leave at once.
    lock table public.user_roles in share row exclusive mode;
    if not exists (select 1 from public.user_roles where user_id <> old.id and role = 'admin') then
      raise exception 'last admin' using errcode = 'P0001', hint = 'last_admin';
    end if;
  end if;
  return old;
end $$;

-- What they sent about brands and products. The catalogue itself stays.
create function private.forget_contributions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.product_sources where submitted_by = old.id and source in ('user_submitted', 'public_metadata');

  -- A page that only this person sent, and that staff never touched, was never
  -- part of the catalogue. Locked first, so that somebody saving it right now
  -- is either seen by the check or finds it gone.
  perform 1 from public.products
    where submitted_by = old.id and status = 'pending' and title is null order by id for update;
  delete from public.products p
    where p.submitted_by = old.id and p.status = 'pending' and p.title is null
      and not exists (select 1 from public.saved_products s where s.product_id = p.id and s.user_id <> old.id)
      and not exists (select 1 from public.url_submissions u where u.product_id = p.id and u.user_id <> old.id);

  -- A link exactly as pasted can carry something personal. The plain one stays.
  update public.products p set product_url = p.canonical_url
    where p.submitted_by = old.id and p.product_url <> p.canonical_url
      and exists (
        select 1 from public.url_submissions u
        where u.user_id = old.id and p.product_url in (u.submitted_url, u.final_url));
  update public.brand_sources s set source_url = b.website_url
    from public.brands b where b.id = s.brand_id and b.submitted_by = old.id and s.source = 'user_submitted';

  -- A name that only this person typed, and only they could see.
  update public.brands b set name = left(b.website_domain, 120)
    where b.submitted_by = old.id and b.listing = 'private' and not b.name_confirmed and b.website_domain is not null
      and not exists (select 1 from public.user_followed_brands f where f.brand_id = b.id and f.user_id <> old.id);
  return old;
end $$;

-- Rows that name them without a foreign key, or that outlive them.
create function private.forget_traces() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from accounts.codes where value = old.id::text;
  update public.reports set details = null where reporter_id = old.id and details is not null;
  return old;
end $$;

-- PostgreSQL runs them by name, so the refusal comes first.
create trigger users_leaving_1_admin before delete on accounts.users
  for each row execute function private.keep_an_admin();
create trigger users_leaving_2_contributions before delete on accounts.users
  for each row execute function private.forget_contributions();
create trigger users_leaving_3_traces before delete on accounts.users
  for each row execute function private.forget_traces();

-- Everything LAMMA holds about whoever is asking, for them to keep. Leaves out
-- secrets, and what only matters inside the database.
create function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'account', jsonb_build_object(
      'email', u.email,
      'email_confirmed', u.email_verified,
      'opened_at', u.created_at,
      'sign_in_methods', (
        select coalesce(jsonb_agg(case l.provider_id when 'credential' then 'password' else l.provider_id end order by l.created_at), '[]')
        from accounts.logins l where l.user_id = u.id),
      'signed_in_devices', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'device', s.user_agent, 'signed_in_at', s.created_at, 'last_used_at', s.updated_at, 'ends_at', s.expires_at) order by s.created_at), '[]')
        from accounts.sessions s where s.user_id = u.id and s.expires_at > now()),
      'staff_roles', (select coalesce(jsonb_agg(r.role order by r.role), '[]') from public.user_roles r where r.user_id = u.id)),
    'profile', (
      select jsonb_build_object(
        'name', p.display_name, 'username', p.username, 'language', p.locale, 'country', p.country_code,
        'shop_for', p.shop_for, 'onboarded_at', p.onboarded_at,
        'photo_webp_base64', (select replace(encode(a.photo, 'base64'), chr(10), '') from public.user_avatars a where a.user_id = p.id))
      from public.user_profiles p where p.id = u.id),
    'notification_choices', (
      select to_jsonb(n) - 'user_id' - 'updated_at' from public.user_preferences n where n.user_id = u.id),
    'interests', (
      select coalesce(jsonb_agg(jsonb_build_object('name', c.name_en, 'name_ar', c.name_ar, 'chosen_at', i.created_at) order by i.created_at), '[]')
      from public.user_interests i join public.product_categories c on c.id = i.category_id where i.user_id = u.id),
    'followed_brands', (
      select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'website', b.website_url, 'followed_at', f.created_at) order by f.created_at), '[]')
      from public.user_followed_brands f join public.brands b on b.id = f.brand_id where f.user_id = u.id),
    'saved_products', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', coalesce(s.custom_title, p.title), 'link', coalesce(s.custom_url, p.product_url), 'saved_at', s.created_at, 'note', s.note,
        'your_details', case when s.custom_title is not null then jsonb_strip_nulls(jsonb_build_object(
          'brand', s.custom_brand_name, 'price', s.custom_price, 'currency', s.custom_currency_code, 'price_at', s.custom_price_at,
          'description', s.custom_description, 'photo', s.custom_image_url, 'category', c.name_en)) end) order by s.created_at), '[]')
      from public.saved_products s join public.products p on p.id = s.product_id
      left join public.product_categories c on c.id = s.custom_category_id where s.user_id = u.id),
    'collections', (
      select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'created_at', c.created_at,
        -- Without the key, which would open the collection to whoever finds this copy.
        'shared_by_link', (
          select jsonb_build_object('since', h.created_at, 'shows_what_you_added', h.includes_own)
          from public.collection_shares h where h.collection_id = c.id),
        'products', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'title', coalesce(s.custom_title, p.title), 'link', coalesce(s.custom_url, p.product_url), 'added_at', i.created_at) order by i.created_at), '[]')
        from public.collection_products i
        join public.saved_products s on s.user_id = i.user_id and s.product_id = i.product_id
        join public.products p on p.id = i.product_id where i.collection_id = c.id)) order by c.created_at), '[]')
      from public.collections c where c.user_id = u.id),
    'added_links', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'link', l.submitted_url, 'kind', l.kind, 'sent_at', l.created_at, 'read_from_page', l.extracted, 'your_details', l.details) order by l.created_at), '[]')
      from public.url_submissions l where l.user_id = u.id),
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object('event', e.event, 'link', p.canonical_url, 'at', e.created_at) order by e.created_at), '[]')
      from public.product_events e join public.products p on p.id = e.product_id where e.user_id = u.id),
    'reports', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'about', coalesce(b.name, p.title), 'reason', r.reason, 'details', r.details, 'sent_at', r.created_at) order by r.created_at), '[]')
      from public.reports r left join public.brands b on b.id = r.brand_id left join public.products p on p.id = r.product_id
      where r.reporter_id = u.id),
    'notifications', (
      select coalesce(jsonb_agg(jsonb_build_object('type', n.type, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]')
      from public.notifications n where n.user_id = u.id))
  from accounts.users u where u.id = (select private.viewer_id());
$$;
grant execute on function public.export_my_data() to lamma_shopper;
