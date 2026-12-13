-- BORROWBUD: 0007_realtime_and_atomic_alerts.sql
-- Event-driven Campus Alerts upgrade:
-- 1. Enable Supabase Realtime for public.notifications
-- 2. Add locked_at columns & indexes for atomic worker claiming and stale-lock recovery
-- 3. Update broadcast deep link to /requests/<borrow_request_id>
-- 4. Add FOR UPDATE SKIP LOCKED claim RPCs restricted to service_role

-- 1. Ensure public.notifications is in the supabase_realtime publication
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- 2. Add locked_at columns and indexes for atomic claiming & stale-lock recovery
alter table broadcast_jobs
  add column if not exists locked_at timestamptz;

alter table broadcast_deliveries
  add column if not exists locked_at timestamptz;

create index if not exists broadcast_jobs_claim_idx
  on broadcast_jobs(status, locked_at, created_at asc)
  where status in ('pending', 'processing');

create index if not exists broadcast_deliveries_claim_idx
  on broadcast_deliveries(status, next_retry_at asc, locked_at)
  where status in ('pending', 'failed', 'processing');

-- 2b. Partial unique index for atomic campus_alert notification deduplication
create unique index if not exists notifications_campus_alert_dedupe_idx
  on notifications(user_id, type, link)
  where type = 'campus_alert' and link is not null;

-- 3. Update trigger to link directly to /requests/<borrow_request_id>
create or replace function public.enqueue_campus_broadcast_on_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_sharing public.sharing_t;
  v_owner uuid;
  v_requester_name text;
begin
  select r.title, r.sharing_type, r.owner_id
  into v_title, v_sharing, v_owner
  from public.resources r
  where r.id = new.resource_id;

  select p.full_name into v_requester_name
  from public.profiles p
  where p.id = new.requester_id;

  insert into public.broadcast_jobs (
    event_type,
    dedupe_key,
    request_id,
    resource_id,
    actor_id,
    title,
    body,
    link,
    payload
  )
  values (
    'new_borrow_request',
    'borrow_request:' || new.id::text,
    new.id,
    new.resource_id,
    new.requester_id,
    'Campus Request: ' || coalesce(v_title, 'Academic Resource'),
    coalesce(v_requester_name, 'A student') || ' is looking for "' || coalesce(v_title, 'an item') || '" on BORROWBUD.',
    '/requests/' || new.id::text,
    jsonb_build_object(
      'request_id', new.id,
      'resource_id', new.resource_id,
      'owner_id', v_owner,
      'sharing_type', v_sharing,
      'requested_days', new.requested_days
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

-- 4. Atomic job claiming with FOR UPDATE SKIP LOCKED, 5-attempt limit, and stale-lock recovery
create or replace function public.claim_broadcast_jobs(
  p_limit integer default 5,
  p_stale_seconds integer default 120
)
returns setof public.broadcast_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Transition exhausted stale/pending jobs to terminal 'failed' so they never stay stuck in 'processing'
  update public.broadcast_jobs
  set
    status = 'failed',
    locked_at = null,
    last_error = coalesce(last_error, 'Exceeded maximum job attempts (5).'),
    updated_at = now()
  where attempts >= 5
    and (
      status = 'pending'
      or (
        status = 'processing'
        and (locked_at is null or locked_at < now() - make_interval(secs => p_stale_seconds))
      )
    );

  return query
  with picked as (
    select id
    from public.broadcast_jobs
    where attempts < 5
      and (
        status = 'pending'
        or (
          status = 'processing'
          and (locked_at is null or locked_at < now() - make_interval(secs => p_stale_seconds))
        )
      )
    order by created_at asc
    limit greatest(1, least(p_limit, 50))
    for update skip locked
  )
  update public.broadcast_jobs j
  set
    status = 'processing',
    locked_at = now(),
    -- Only increment failure attempts when reclaiming a crashed/stale 'processing' job
    attempts = case when j.status = 'processing' then j.attempts + 1 else j.attempts end,
    updated_at = now()
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;

-- 5. Atomic delivery claiming with FOR UPDATE SKIP LOCKED and stale-lock recovery
create or replace function public.claim_broadcast_deliveries(
  p_limit integer default 50,
  p_stale_seconds integer default 120
)
returns table (
  id uuid,
  job_id uuid,
  recipient_id uuid,
  channel text,
  attempts integer,
  max_attempts integer,
  title text,
  body text,
  link text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Transition exhausted deliveries (including stale processing rows whose abandoned attempt reaches max_attempts) to dead_letter
  update public.broadcast_deliveries d
  set
    status = 'dead_letter',
    attempts = case when d.status = 'processing' then least(d.max_attempts, d.attempts + 1) else d.attempts end,
    locked_at = null,
    last_error = coalesce(d.last_error, 'Exceeded maximum delivery attempts after worker crash/failure.'),
    updated_at = now()
  where (
    d.status in ('pending', 'failed') and d.attempts >= d.max_attempts
  ) or (
    d.status = 'processing'
    and (d.locked_at is null or d.locked_at < now() - make_interval(secs => p_stale_seconds))
    and d.attempts + 1 >= d.max_attempts
  );

  return query
  with picked as (
    select d.id
    from public.broadcast_deliveries d
    where (
      (d.status in ('pending', 'failed') and d.attempts < d.max_attempts and d.next_retry_at <= now())
      or (
        d.status = 'processing'
        and d.attempts + 1 < d.max_attempts
        and (d.locked_at is null or d.locked_at < now() - make_interval(secs => p_stale_seconds))
      )
    )
    order by d.next_retry_at asc, d.created_at asc
    limit greatest(1, least(p_limit, 200))
    for update of d skip locked
  ),
  claimed as (
    update public.broadcast_deliveries d
    set
      status = 'processing',
      locked_at = now(),
      -- Increment attempts only when reclaiming an abandoned stale 'processing' delivery
      attempts = case when d.status = 'processing' then d.attempts + 1 else d.attempts end,
      updated_at = now()
    from picked
    where d.id = picked.id
    returning d.id, d.job_id, d.recipient_id, d.channel, d.attempts, d.max_attempts
  )
  select
    c.id,
    c.job_id,
    c.recipient_id,
    c.channel,
    c.attempts,
    c.max_attempts,
    j.title,
    j.body,
    j.link
  from claimed c
  join public.broadcast_jobs j on j.id = c.job_id;
end;
$$;

-- 6. Atomic idempotent campus_alert notification insert
create or replace function public.insert_campus_alert_notification(
  p_user_id uuid,
  p_title text,
  p_body text,
  p_link text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user_id, 'campus_alert', p_title, p_body, p_link)
  on conflict (user_id, type, link) where type = 'campus_alert' and link is not null
  do nothing;
end;
$$;

-- 7. Restrict internal alert RPC and trigger function execution
revoke all on function public.enqueue_campus_broadcast_on_request() from public, anon, authenticated;
revoke all on function public.claim_broadcast_jobs(integer, integer) from public, anon, authenticated;
revoke all on function public.claim_broadcast_deliveries(integer, integer) from public, anon, authenticated;
revoke all on function public.insert_campus_alert_notification(uuid, text, text, text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_broadcast_jobs(integer, integer) to service_role;
    grant execute on function public.claim_broadcast_deliveries(integer, integer) to service_role;
    grant execute on function public.insert_campus_alert_notification(uuid, text, text, text) to service_role;
  end if;
end $$;
