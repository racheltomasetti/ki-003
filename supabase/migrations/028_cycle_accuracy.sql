-- Ki — cycle accuracy fixes (Nov 2026)
--
-- Two bugs found while auditing the cycle layer:
--
-- 1. LOCAL DATE. compute_cycle_day() derived the calendar date with
--    `p_captured_at::date`, which uses the database session timezone (UTC).
--    period_logs.date is the user's LOCAL date (getLocalYYYYMMDD), so any
--    capture or flow made in the evening in the western hemisphere landed on
--    the next day's cycle_day. Fix: profiles.timezone (IANA name); the
--    calendar date is taken in that zone. Null → UTC, i.e. today's behavior.
--
-- 2. FLOWS WENT STALE. flows.cycle_day was stamped once at insert and never
--    re-stamped, unlike enrichments. When period_logs changed (a backdated
--    or corrected period), earlier flows kept the old derivation forever.
--    Fix: restamp_cycle_for_user() now re-derives flows too, so every
--    stamped row is a recomputable cache, as 017 intended.
--
-- Failure-safe by design: an unrecognised timezone string must never make a
-- capture or flow insert fail (compute_cycle_day runs inside those insert
-- triggers), so it falls back to UTC instead of raising.

-- ─── profiles.timezone ──────────────────────────────────────────────────────

alter table public.profiles
  add column timezone text;  -- IANA name, e.g. 'America/New_York'. Null → UTC.

-- ─── compute_cycle_day: take the date in the user's timezone ────────────────

create or replace function public.compute_cycle_day(p_user_id uuid, p_captured_at timestamptz)
returns table (cycle_day int, cycle_start_date date)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_cycle_type  text;
  v_tz          text;
  v_local_date  date;
  v_start       date;
begin
  select p.cycle_type, coalesce(p.timezone, 'UTC')
  into v_cycle_type, v_tz
  from public.profiles p
  where p.id = p_user_id;

  if v_cycle_type is distinct from 'menstrual' then
    return query select null::int, null::date;
    return;
  end if;

  begin
    v_local_date := (p_captured_at at time zone v_tz)::date;
  exception when others then
    v_local_date := (p_captured_at at time zone 'UTC')::date;
  end;

  select pl.date into v_start
  from public.period_logs pl
  where pl.user_id = p_user_id
    and pl.date <= v_local_date
    and not exists (
      select 1 from public.period_logs prev
      where prev.user_id = p_user_id and prev.date = pl.date - 1
    )
  order by pl.date desc
  limit 1;

  if v_start is null then
    return query select null::int, null::date;
    return;
  end if;

  return query select (v_local_date - v_start + 1)::int, v_start;
end;
$$;

-- ─── restamp_cycle_for_user: enrichments AND flows ──────────────────────────

create or replace function public.restamp_cycle_for_user(p_user_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.enrichments e
  set cycle_day        = c.cycle_day,
      cycle_start_date = c.cycle_start_date
  from public.captures cap
  cross join lateral public.compute_cycle_day(cap.user_id, cap.captured_at) c
  where e.capture_id = cap.id
    and cap.user_id = p_user_id;

  update public.flows f
  set cycle_day        = c.cycle_day,
      cycle_start_date = c.cycle_start_date
  from (
    select fl.id, s.cycle_day, s.cycle_start_date
    from public.flows fl
    cross join lateral public.compute_cycle_day(fl.user_id, fl.started_at) s
    where fl.user_id = p_user_id
  ) c
  where f.id = c.id;
end;
$$;

-- ─── re-stamp when the timezone changes, too ────────────────────────────────

create or replace function public.restamp_cycle_on_profile_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.cycle_type is distinct from old.cycle_type
     or new.average_cycle_length is distinct from old.average_cycle_length
     or new.average_period_length is distinct from old.average_period_length
     or new.timezone is distinct from old.timezone
  then
    perform public.restamp_cycle_for_user(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_restamp_cycle on public.profiles;

create trigger profiles_restamp_cycle
  after update of cycle_type, average_cycle_length, average_period_length, timezone on public.profiles
  for each row execute procedure public.restamp_cycle_on_profile_change();
