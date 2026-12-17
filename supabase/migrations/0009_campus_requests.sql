-- BORROWBUD: 0009_campus_requests.sql
-- Support both catalog-linked and new-resource (non-catalog) borrowing requests
-- in borrow_requests without creating fake catalog listings in resources.

-- 1. Allow borrow_requests without a catalog resource_id and store request details directly
alter table public.borrow_requests
  alter column resource_id drop not null;

alter table public.borrow_requests
  add column if not exists requested_title text,
  add column if not exists category_id smallint references public.categories(id),
  add column if not exists description text,
  add column if not exists reason text,
  add column if not exists required_date date;

alter table public.borrow_requests
  drop constraint if exists borrow_requests_target_check;

alter table public.borrow_requests
  add constraint borrow_requests_target_check
  check (
    resource_id is not null
    or (requested_title is not null and char_length(trim(requested_title)) between 3 and 120)
  );

create index if not exists borrow_requests_open_created_idx
  on public.borrow_requests(status, created_at desc)
  where status = 'pending';

-- 2. Allow authenticated students to view open (pending) campus borrowing requests
drop policy if exists "borrow_requests_select_open" on public.borrow_requests;
create policy "borrow_requests_select_open" on public.borrow_requests
  for select using (
    status = 'pending' and auth.uid() is not null
  );

-- 3. Update guard_request() to validate both catalog-linked and non-catalog requests
create or replace function public.guard_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_status public.resource_status_t;
  v_sharing public.sharing_t;
  v_offered_owner uuid;
  v_offered_status public.resource_status_t;
begin
  if new.resource_id is null then
    if new.requested_title is null or char_length(trim(new.requested_title)) < 3 then
      raise exception 'Resource name must be at least 3 characters.';
    end if;
    return new;
  end if;

  select owner_id, status, sharing_type
  into v_owner, v_status, v_sharing
  from public.resources
  where id = new.resource_id;

  if not found then
    raise exception 'Resource does not exist.';
  end if;

  if v_owner = new.requester_id then
    raise exception 'You cannot request your own resource.';
  end if;

  if v_status <> 'available' then
    raise exception 'This resource is currently not available for requests.';
  end if;

  if v_sharing = 'exchange' then
    if new.offered_resource_id is null then
      raise exception 'Exchange requests must offer one of your available resources.';
    end if;
    select owner_id, status
    into v_offered_owner, v_offered_status
    from public.resources
    where id = new.offered_resource_id;

    if not found or v_offered_owner <> new.requester_id or v_offered_status <> 'available' then
      raise exception 'Offered resource must be an available listing you own.';
    end if;
  end if;

  return new;
end;
$$;

-- 4. Update notify_on_request() so non-catalog requests (no owner) do not fail with null user_id
create or replace function public.notify_on_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_title text;
  v_requester_name text;
begin
  if new.resource_id is null then
    return new;
  end if;

  select owner_id, title into v_owner, v_title
  from public.resources where id = new.resource_id;

  if v_owner is null then
    return new;
  end if;

  select full_name into v_requester_name
  from public.profiles where id = new.requester_id;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_owner,
    'request_received',
    'New request for ' || v_title,
    coalesce(v_requester_name, 'A student') || ' requested "' || v_title || '".',
    '/my-requests?tab=received'
  );
  return new;
end;
$$;

-- 5. Update enqueue_campus_broadcast_on_request() to support both catalog and non-catalog requests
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
  if new.resource_id is not null then
    select r.title, r.sharing_type, r.owner_id
    into v_title, v_sharing, v_owner
    from public.resources r
    where r.id = new.resource_id;
  else
    v_title := new.requested_title;
    v_sharing := 'borrow';
    v_owner := null;
  end if;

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

-- 6. Update submit_lender_interest() to notify the borrower in-app when a peer expresses interest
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
  v_requester_id uuid;
  v_title text;
  v_lender_name text;
  v_already_interested boolean := false;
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

  select exists (
    select 1
    from public.request_lender_responses rlr
    where rlr.request_id = p_request_id
      and rlr.responder_id = v_caller
      and rlr.response = 'interested'
  ) into v_already_interested;

  insert into public.request_lender_responses (request_id, responder_id, response, source)
  values (p_request_id, v_caller, p_response, 'web')
  on conflict (request_id, responder_id) do update
  set
    response = excluded.response,
    source = 'web',
    updated_at = now()
  where public.request_lender_responses.selection_status = 'pending';

  if p_response = 'interested' and not v_already_interested then
    select br.requester_id, coalesce(r.title, br.requested_title, 'Academic Resource')
    into v_requester_id, v_title
    from public.borrow_requests br
    left join public.resources r on r.id = br.resource_id
    where br.id = p_request_id;

    select full_name into v_lender_name
    from public.profiles
    where id = v_caller;

    if v_requester_id is not null then
      insert into public.notifications (user_id, type, title, body, link)
      values (
        v_requester_id,
        'lender_interested',
        'Student interested in lending: ' || v_title,
        coalesce(v_lender_name, 'A student') || ' responded INTERESTED. Open BORROWBUD to review and select your lender.',
        '/requests/' || p_request_id::text
      );
    end if;
  end if;
end;
$$;
