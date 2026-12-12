-- BORROWBUD: 0006_campus_alerts_engine.sql
-- Campus Alerts Engine: separate notification preferences, channel-independent broadcast queue,
-- delivery tracking with deduplication/retries/failure logging, and strict RLS.

-- 1. Notification Preferences (WhatsApp consent strictly separate from in-app notifications)
create table if not exists notification_preferences (
  user_id uuid primary key references profiles(id) on delete cascade,
  in_app_alerts_enabled boolean not null default true,
  in_app_alerts_updated_at timestamptz,
  whatsapp_opt_in boolean not null default false,
  whatsapp_consent_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (whatsapp_opt_in = false or whatsapp_consent_updated_at is not null)
);

drop trigger if exists trg_notification_preferences_updated_at on notification_preferences;
create trigger trg_notification_preferences_updated_at
  before update on notification_preferences
  for each row execute function set_updated_at();

-- 2. Channel-independent Broadcast Jobs (one job per broadcast event, e.g. new borrow request)
create table if not exists broadcast_jobs (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  dedupe_key text not null unique,
  request_id uuid references borrow_requests(id) on delete cascade,
  resource_id uuid references resources(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  title text not null,
  body text not null,
  link text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'failed')),
  recipient_cursor uuid,
  total_enqueued integer not null default 0,
  attempts integer not null default 0,
  last_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists broadcast_jobs_status_idx
  on broadcast_jobs(status, created_at asc);

drop trigger if exists trg_broadcast_jobs_updated_at on broadcast_jobs;
create trigger trg_broadcast_jobs_updated_at
  before update on broadcast_jobs
  for each row execute function set_updated_at();

-- 3. Per-recipient, Per-channel Broadcast Deliveries (deduplication, retry, failure logging)
create table if not exists broadcast_deliveries (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references broadcast_jobs(id) on delete cascade,
  recipient_id uuid not null references profiles(id) on delete cascade,
  channel text not null check (channel in ('in_app', 'whatsapp')),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'skipped', 'failed', 'dead_letter')),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  next_retry_at timestamptz not null default now(),
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, recipient_id, channel)
);

create index if not exists broadcast_deliveries_due_idx
  on broadcast_deliveries(status, next_retry_at asc)
  where status in ('pending', 'failed');

drop trigger if exists trg_broadcast_deliveries_updated_at on broadcast_deliveries;
create trigger trg_broadcast_deliveries_updated_at
  before update on broadcast_deliveries
  for each row execute function set_updated_at();

-- 4. Trigger: enqueue ONE campus broadcast job on every new borrow_request
create or replace function enqueue_campus_broadcast_on_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_sharing sharing_t;
  v_owner uuid;
  v_requester_name text;
begin
  select r.title, r.sharing_type, r.owner_id
  into v_title, v_sharing, v_owner
  from resources r
  where r.id = new.resource_id;

  select p.full_name into v_requester_name
  from profiles p
  where p.id = new.requester_id;

  insert into broadcast_jobs (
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
    '/resources/' || new.resource_id::text,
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

drop trigger if exists trg_enqueue_campus_broadcast on borrow_requests;
create trigger trg_enqueue_campus_broadcast
  after insert on borrow_requests
  for each row execute function enqueue_campus_broadcast_on_request();

-- 5. Row Level Security & Least-Privilege Grants
alter table notification_preferences enable row level security;
alter table broadcast_jobs enable row level security;
alter table broadcast_deliveries enable row level security;

-- notification_preferences: owner + admin ONLY
drop policy if exists "notification_preferences_select" on notification_preferences;
create policy "notification_preferences_select" on notification_preferences
  for select using (auth.uid() = user_id or is_admin());

drop policy if exists "notification_preferences_insert" on notification_preferences;
create policy "notification_preferences_insert" on notification_preferences
  for insert with check (auth.uid() = user_id);

drop policy if exists "notification_preferences_update" on notification_preferences;
create policy "notification_preferences_update" on notification_preferences
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- broadcast_jobs & broadcast_deliveries: admin ONLY (plus service_role server-side)
drop policy if exists "broadcast_jobs_admin_only" on broadcast_jobs;
create policy "broadcast_jobs_admin_only" on broadcast_jobs
  for all using (is_admin()) with check (is_admin());

drop policy if exists "broadcast_deliveries_admin_only" on broadcast_deliveries;
create policy "broadcast_deliveries_admin_only" on broadcast_deliveries
  for all using (is_admin()) with check (is_admin());

-- Grants
revoke all on notification_preferences, broadcast_jobs, broadcast_deliveries from anon, public;

grant select, insert, update on notification_preferences to authenticated;
grant select on broadcast_jobs, broadcast_deliveries to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all privileges on notification_preferences, broadcast_jobs, broadcast_deliveries to service_role;
  end if;
end $$;
