-- BORROWBUD: 0008_whatsapp_lender_workflow.sql
-- Website-first WhatsApp interactive lender response, borrower selection,
-- and explicit contact-sharing consent workflow.

-- 1. Webhook event idempotency table (prevents duplicate processing of Meta wamid events)
create table if not exists whatsapp_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table whatsapp_webhook_events enable row level security;
revoke all on whatsapp_webhook_events from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all privileges on whatsapp_webhook_events to service_role;
  end if;
end $$;

-- 2. Interested / Not Interested responses and contact-sharing consent per request & lender
create table if not exists request_lender_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.borrow_requests(id) on delete cascade,
  responder_id uuid not null references public.profiles(id) on delete cascade,
  response text not null check (response in ('interested', 'not_interested')),
  source text not null default 'whatsapp' check (source in ('whatsapp', 'web')),
  selection_status text not null default 'pending'
    check (selection_status in ('pending', 'selected', 'declined')),
  contact_share_consent boolean,
  contact_consent_at timestamptz,
  selected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, responder_id)
);

create index if not exists request_lender_responses_req_idx
  on request_lender_responses(request_id, response, selection_status);

drop trigger if exists trg_request_lender_responses_updated_at on request_lender_responses;
create trigger trg_request_lender_responses_updated_at
  before update on request_lender_responses
  for each row execute function set_updated_at();

alter table request_lender_responses enable row level security;

drop policy if exists "lender_responses_select" on request_lender_responses;
create policy "lender_responses_select" on request_lender_responses
  for select using (
    responder_id = auth.uid()
    or exists (
      select 1 from public.borrow_requests br
      where br.id = request_id and br.requester_id = auth.uid()
    )
    or public.is_admin()
  );

create or replace function public.can_respond_to_request(p_request_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.borrow_requests br
    where br.id = p_request_id
      and p_user_id = auth.uid()
      and br.requester_id <> p_user_id
      and br.status = 'pending'
  );
$$;
revoke all on function public.can_respond_to_request(uuid, uuid) from public, anon;
grant execute on function public.can_respond_to_request(uuid, uuid) to authenticated, service_role;


-- Lenders may only insert an initial pending/unconsented response;
-- selection_status, selected_at, contact_share_consent, and contact_consent_at cannot be self-assigned.
drop policy if exists "lender_responses_insert_own" on request_lender_responses;
create policy "lender_responses_insert_own" on request_lender_responses
  for insert with check (
    responder_id = auth.uid()
    and public.can_respond_to_request(request_id, auth.uid())
    and selection_status = 'pending'
    and selected_at is null
    and contact_share_consent is null
    and contact_consent_at is null
  );

-- Revoke direct UPDATE/DELETE from anon & authenticated so lenders cannot self-select
-- or bypass the validated consent workflow.
drop policy if exists "lender_responses_update_own" on request_lender_responses;
revoke all on request_lender_responses from anon, public;
grant select, insert on request_lender_responses to authenticated;
revoke update, delete on request_lender_responses from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all privileges on request_lender_responses to service_role;
  end if;
end $$;

-- 3. Validated RPC for lenders to express/update interest on BORROWBUD (never alters selection or consent)
create or replace function public.submit_lender_interest(
  p_request_id uuid,
  p_response text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  if p_response not in ('interested', 'not_interested') then
    raise exception 'Invalid response value.';
  end if;

  if not public.can_respond_to_request(p_request_id, v_caller) then
    raise exception 'Request is not open for lender responses.';
  end if;

  insert into public.request_lender_responses (request_id, responder_id, response, source)
  values (p_request_id, v_caller, p_response, 'web')
  on conflict (request_id, responder_id) do update
  set
    response = excluded.response,
    source = 'web',
    updated_at = now()
  where public.request_lender_responses.selection_status = 'pending';
end;
$$;

revoke all on function public.submit_lender_interest(uuid, text) from public, anon;
grant execute on function public.submit_lender_interest(uuid, text) to authenticated;

-- 4. Validated RPC for the selected lender to record contact-sharing consent
create or replace function public.record_lender_consent(
  p_request_id uuid,
  p_consent boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_updated uuid;
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  if p_consent is null then
    raise exception 'Explicit boolean consent is required.';
  end if;

  update public.request_lender_responses
  set
    contact_share_consent = p_consent,
    contact_consent_at = now(),
    updated_at = now()
  where request_id = p_request_id
    and responder_id = v_caller
    and selection_status = 'selected'
  returning id into v_updated;

  if v_updated is null then
    raise exception 'Only the selected lender can record contact-sharing consent.';
  end if;

  return true;
end;
$$;

revoke all on function public.record_lender_consent(uuid, boolean) from public, anon;
grant execute on function public.record_lender_consent(uuid, boolean) to authenticated;

-- 5. Controlled RPC to reveal selected lender's phone number ONLY when consent is granted
create or replace function public.get_selected_lender_contact(p_request_id uuid)
returns table (
  lender_id uuid,
  contact_number text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  if not exists (
    select 1 from public.borrow_requests br
    where br.id = p_request_id and br.requester_id = v_caller
  ) then
    raise exception 'Only the borrower can access selected lender contact details.';
  end if;

  return query
  select rlr.responder_id, sp.contact_number
  from public.request_lender_responses rlr
  join public.student_private sp on sp.student_id = rlr.responder_id
  where rlr.request_id = p_request_id
    and rlr.selection_status = 'selected'
    and rlr.contact_share_consent is true;
end;
$$;

revoke all on function public.get_selected_lender_contact(uuid) from public, anon;
grant execute on function public.get_selected_lender_contact(uuid) to authenticated;
