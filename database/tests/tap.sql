-- The few checks the tests use, named and reported as pgTAP does. Each test
-- file runs in its own transaction, which also creates and discards these.
create schema tap;

create function tap.plan(p_count integer) returns void language sql as $$
  select set_config('tap.planned', p_count::text, true), set_config('tap.run', '0', true), set_config('tap.failed', '0', true);
$$;

create function tap.ok(p_passed boolean, p_name text, p_why text default 'it is not true') returns void language plpgsql as $$
declare
  n integer := current_setting('tap.run')::integer + 1;
begin
  perform set_config('tap.run', n::text, true);
  if p_passed then
    raise notice 'ok % - %', n, p_name;
  else
    perform set_config('tap.failed', (current_setting('tap.failed')::integer + 1)::text, true);
    raise notice 'not ok % - % (%)', n, p_name, p_why;
  end if;
end $$;

create function tap.is(p_have anyelement, p_want anyelement, p_name text) returns void language sql as $$
  select tap.ok(p_have is not distinct from p_want, p_name, format('have %s, want %s', coalesce(p_have::text, 'null'), coalesce(p_want::text, 'null')));
$$;

create function tap.isnt(p_have anyelement, p_other anyelement, p_name text) returns void language sql as $$
  select tap.ok(p_have is distinct from p_other, p_name, format('have %s', coalesce(p_have::text, 'null')));
$$;

create function tap.results_eq(p_have text, p_want text, p_name text) returns void language plpgsql as $$
declare
  same boolean;
  found text;
begin
  execute format('select (select array_agg(h) from (%1$s) h) is not distinct from (select array_agg(w) from (%2$s) w),
    (select string_agg(h::text, %3$L) from (%1$s) h)', p_have, p_want, ', ') into same, found;
  perform tap.ok(same, p_name, format('have %s', coalesce(found, 'no rows')));
end $$;

create function tap.lives_ok(p_sql text, p_name text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    perform tap.ok(false, p_name, format('%s: %s', sqlstate, sqlerrm));
    return;
  end;
  perform tap.ok(true, p_name);
end $$;

create function tap.throws_ok(p_sql text, p_code text, p_message text, p_name text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    perform tap.ok(sqlstate = p_code and sqlerrm = coalesce(p_message, sqlerrm), p_name, format('%s: %s', sqlstate, sqlerrm));
    return;
  end;
  perform tap.ok(false, p_name, 'nothing was refused');
end $$;

create function tap.finish() returns void language plpgsql as $$
begin
  if current_setting('tap.run') <> current_setting('tap.planned') then
    raise exception 'planned % checks but ran %', current_setting('tap.planned'), current_setting('tap.run');
  end if;
end $$;

grant usage on schema tap to public;
grant execute on all functions in schema tap to public;
