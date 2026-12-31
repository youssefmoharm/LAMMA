-- What breaks on the site, so that staff can see it and an outside check can
-- raise the alarm. The host keeps its own logs for an hour only.

-- Belongs to running the site, not to anybody's account or to the catalogue.
create schema operations;
grant usage on schema operations to lamma_app;

-- One row for each kind of failure in each hour. It counts what happened and
-- says nothing about who it happened to: no account, network, device or address.
create table operations.failures (
  key text not null,
  hour timestamptz not null default date_trunc('hour', now(), 'UTC'),
  place text not null check (place in ('page', 'form', 'server', 'browser', 'email', 'sign_in')),
  -- The page's pattern, such as /[locale]/product/[id].
  route text check (char_length(route) <= 200),
  -- Whatever a person may have typed is taken out before it gets here.
  message text not null check (char_length(message) <= 300),
  times integer not null default 1 check (times > 0),
  last_at timestamptz not null default now(),
  primary key (key, hour)
);
create index on operations.failures (hour);
alter table operations.failures enable row level security;
create policy "The app keeps the count" on operations.failures for all to lamma_app using (true) with check (true);
grant select, insert, update, delete on operations.failures to lamma_app;

create function public.admin_failures()
returns table (place text, route text, message text, times bigint, first_at timestamptz, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
    select f.place, f.route, f.message, sum(f.times)::bigint, min(f.hour), max(f.last_at)
    from operations.failures f
    where f.hour > now() - interval '30 days'
    group by f.key, f.place, f.route, f.message
    order by 6 desc limit 100;
end $$;
grant execute on function public.admin_failures() to lamma_shopper;
