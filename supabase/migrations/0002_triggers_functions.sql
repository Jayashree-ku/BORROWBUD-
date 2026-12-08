-- BORROWBUD: 0002_triggers_functions.sql
-- Triggers, security helpers, and atomic PL/pgSQL RPC functions

-- Generic updated_at trigger function
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on profiles;
create trigger trg_profiles_updated_at
  before update on profiles
  for each row execute function set_updated_at();

drop trigger if exists trg_student_private_updated_at on student_private;
create trigger trg_student_private_updated_at
  before update on student_private
  for each row execute function set_updated_at();

drop trigger if exists trg_resources_updated_at on resources;
create trigger trg_resources_updated_at
  before update on resources
  for each row execute function set_updated_at();

drop trigger if exists trg_services_updated_at on services;
create trigger trg_services_updated_at
  before update on services
  for each row execute function set_updated_at();

-- Helper: check if caller is an active admin
create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from profiles
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
  );
$$;

-- Trigger: create profiles + student_private when auth.users confirms email
create or replace function handle_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb;
  v_srn text;
  v_branch_id smallint;
  v_year smallint;
  v_full_name text;
  v_personal_email text;
  v_college_email text;
  v_section text;
  v_class_number text;
  v_contact text;
begin
  if new.email_confirmed_at is null or old.email_confirmed_at is not null then
    return new;
  end if;

  v_meta := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_srn := nullif(trim(v_meta ->> 'srn'), '');
  v_branch_id := nullif(trim(v_meta ->> 'branch_id'), '')::smallint;

  -- OAuth signups without campus metadata complete profile later via /complete-profile
  if v_srn is null or v_branch_id is null then
    return new;
  end if;

  v_full_name := coalesce(nullif(trim(v_meta ->> 'full_name'), ''), 'Student');
  v_personal_email := coalesce(nullif(lower(trim(v_meta ->> 'personal_email')), ''), lower(new.email));
  v_college_email := nullif(lower(trim(v_meta ->> 'college_email')), '');
  v_year := coalesce(nullif(trim(v_meta ->> 'academic_year'), '')::smallint, 1);
  v_section := coalesce(nullif(trim(v_meta ->> 'section'), ''), 'A');
  v_class_number := coalesce(nullif(trim(v_meta ->> 'class_number'), ''), '01');
  v_contact := nullif(trim(v_meta ->> 'contact_number'), '');

  if v_contact is null then
    return new;
  end if;

  insert into profiles (
    id, full_name, personal_email, college_email, branch_id,
    academic_year, section, class_number, role, status
  )
  values (
    new.id, v_full_name, v_personal_email, v_college_email, v_branch_id,
    v_year, v_section, v_class_number, 'student', 'active'
  )
  on conflict (id) do nothing;

  insert into student_private (student_id, srn, contact_number)
  values (new.id, upper(v_srn), v_contact)
  on conflict (student_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_email_confirmed on auth.users;
create trigger on_auth_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function handle_email_confirmed();

-- Guard borrow_requests BEFORE INSERT: block own-resource and non-available resources
create or replace function guard_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_status resource_status_t;
  v_sharing sharing_t;
  v_offered_owner uuid;
  v_offered_status resource_status_t;
begin
  select owner_id, status, sharing_type
  into v_owner, v_status, v_sharing
  from resources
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
    from resources
    where id = new.offered_resource_id;

    if not found or v_offered_owner <> new.requester_id or v_offered_status <> 'available' then
      raise exception 'Offered resource must be an available listing you own.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_request on borrow_requests;
create trigger trg_guard_request
  before insert on borrow_requests
  for each row execute function guard_request();

-- Trigger: notify resource owner when a borrow request is inserted
create or replace function notify_on_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_title text;
  v_requester_name text;
begin
  select owner_id, title into v_owner, v_title
  from resources where id = new.resource_id;

  select full_name into v_requester_name
  from profiles where id = new.requester_id;

  insert into notifications (user_id, type, title, body, link)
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

drop trigger if exists trg_notify_on_request on borrow_requests;
create trigger trg_notify_on_request
  after insert on borrow_requests
  for each row execute function notify_on_request();

-- Trigger: notify requester on request status changes
create or replace function notify_on_request_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  if new.status = old.status then
    return new;
  end if;

  select title into v_title from resources where id = new.resource_id;

  if new.status = 'accepted' then
    insert into notifications (user_id, type, title, body, link)
    values (
      new.requester_id,
      'request_accepted',
      'Request accepted: ' || v_title,
      'Your request for "' || v_title || '" was accepted. Coordinate handover in My Requests.',
      '/my-requests?tab=active'
    );
  elsif new.status = 'rejected' then
    insert into notifications (user_id, type, title, body, link)
    values (
      new.requester_id,
      'request_rejected',
      'Request declined: ' || v_title,
      'Your request for "' || v_title || '" was declined or another request was accepted.',
      '/my-requests?tab=sent'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_on_request_status on borrow_requests;
create trigger trg_notify_on_request_status
  after update of status on borrow_requests
  for each row execute function notify_on_request_status();

-- Atomic RPC: accept_request
create or replace function accept_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_req borrow_requests%rowtype;
  v_res resources%rowtype;
  v_tx_id uuid;
  v_due date;
  v_days integer;
  v_next_res_status resource_status_t;
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_req
  from borrow_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Borrow request not found.';
  end if;

  select * into v_res
  from resources
  where id = v_req.resource_id
  for update;

  if v_res.owner_id <> v_caller then
    raise exception 'Only the resource owner can accept this request.';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Only pending requests can be accepted.';
  end if;

  if v_res.status <> 'available' then
    raise exception 'Resource is no longer available.';
  end if;

  update borrow_requests
  set status = 'accepted', responded_at = now()
  where id = p_request_id;

  update borrow_requests
  set status = 'rejected', responded_at = now()
  where resource_id = v_res.id
    and id <> p_request_id
    and status = 'pending';

  if v_res.sharing_type in ('lend', 'borrow') then
    v_days := coalesce(v_req.requested_days, v_res.max_loan_days, 7);
    v_due := current_date + v_days;
    v_next_res_status := 'on_loan';
  else
    v_due := null;
    v_next_res_status := 'reserved';
  end if;

  insert into transactions (request_id, resource_id, owner_id, borrower_id, status, due_date)
  values (v_req.id, v_res.id, v_res.owner_id, v_req.requester_id, 'active', v_due)
  returning id into v_tx_id;

  update resources
  set status = v_next_res_status
  where id = v_res.id;

  if v_res.sharing_type = 'exchange' and v_req.offered_resource_id is not null then
    update resources
    set status = 'reserved'
    where id = v_req.offered_resource_id and status = 'available';
  end if;

  return v_tx_id;
end;
$$;

-- Atomic RPC: reject_request
create or replace function reject_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_req borrow_requests%rowtype;
  v_owner uuid;
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_req from borrow_requests where id = p_request_id for update;
  if not found then
    raise exception 'Borrow request not found.';
  end if;

  select owner_id into v_owner from resources where id = v_req.resource_id;
  if v_owner <> v_caller then
    raise exception 'Only the resource owner can reject this request.';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Only pending requests can be rejected.';
  end if;

  update borrow_requests
  set status = 'rejected', responded_at = now()
  where id = p_request_id;
end;
$$;

-- Atomic RPC: cancel_request
create or replace function cancel_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_req borrow_requests%rowtype;
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_req from borrow_requests where id = p_request_id for update;
  if not found then
    raise exception 'Borrow request not found.';
  end if;

  if v_req.requester_id <> v_caller then
    raise exception 'Only the requester can cancel this request.';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Only pending requests can be cancelled.';
  end if;

  update borrow_requests
  set status = 'cancelled', responded_at = now()
  where id = p_request_id;
end;
$$;

-- Atomic RPC: confirm_return (both parties must confirm; idempotent per party)
create or replace function confirm_return(p_tx_id uuid)
returns tx_status_t
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_tx transactions%rowtype;
  v_res resources%rowtype;
  v_offered_id uuid;
  v_b_at timestamptz;
  v_o_at timestamptz;
  v_next_status tx_status_t;
  v_final_res_status resource_status_t;
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_tx from transactions where id = p_tx_id for update;
  if not found then
    raise exception 'Transaction not found.';
  end if;

  if v_caller <> v_tx.owner_id and v_caller <> v_tx.borrower_id then
    raise exception 'Only transaction participants can confirm handover/return.';
  end if;

  if v_tx.status = 'completed' then
    return v_tx.status;
  end if;

  if v_tx.status not in ('active', 'return_pending', 'overdue') then
    raise exception 'Transaction status "%" cannot be confirmed.', v_tx.status;
  end if;

  v_b_at := v_tx.borrower_confirmed_return_at;
  v_o_at := v_tx.owner_confirmed_return_at;

  if v_caller = v_tx.borrower_id and v_b_at is null then
    v_b_at := now();
  end if;
  if v_caller = v_tx.owner_id and v_o_at is null then
    v_o_at := now();
  end if;

  select * into v_res from resources where id = v_tx.resource_id for update;

  if v_b_at is not null and v_o_at is not null then
    v_next_status := 'completed';

    update transactions
    set borrower_confirmed_return_at = v_b_at,
        owner_confirmed_return_at = v_o_at,
        status = 'completed',
        completed_at = now()
    where id = p_tx_id;

    if v_res.sharing_type = 'donate' then
      v_final_res_status := 'donated';
    elsif v_res.sharing_type = 'exchange' then
      v_final_res_status := 'exchanged';
      select offered_resource_id into v_offered_id
      from borrow_requests where id = v_tx.request_id;
      if v_offered_id is not null then
        update resources set status = 'exchanged' where id = v_offered_id;
      end if;
    else
      v_final_res_status := 'available';
    end if;

    update resources set status = v_final_res_status where id = v_res.id;

    insert into notifications (user_id, type, title, body, link)
    values
      (v_tx.owner_id, 'tx_completed', 'Transaction completed: ' || v_res.title,
       'Both parties confirmed "' || v_res.title || '". Leave a review for your peer!', '/my-requests?tab=history'),
      (v_tx.borrower_id, 'tx_completed', 'Transaction completed: ' || v_res.title,
       'Both parties confirmed "' || v_res.title || '". Leave a review for your peer!', '/my-requests?tab=history');
  else
    v_next_status := 'return_pending';
    update transactions
    set borrower_confirmed_return_at = v_b_at,
        owner_confirmed_return_at = v_o_at,
        status = 'return_pending'
    where id = p_tx_id;

    insert into notifications (user_id, type, title, body, link)
    values (
      case when v_caller = v_tx.borrower_id then v_tx.owner_id else v_tx.borrower_id end,
      'return_confirmation_needed',
      'Confirm return: ' || v_res.title,
      'Your peer confirmed handover/return for "' || v_res.title || '". Please confirm on your side.',
      '/my-requests?tab=active'
    );
  end if;

  return v_next_status;
end;
$$;

-- Scheduled RPC: mark_overdue + due-soon reminders
create or replace function mark_overdue()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer := 0;
  v_row record;
begin
  -- Mark active/return_pending loans past due_date as overdue
  for v_row in
    update transactions t
    set status = 'overdue'
    where t.status in ('active', 'return_pending')
      and t.due_date is not null
      and t.due_date < current_date
    returning t.id, t.resource_id, t.owner_id, t.borrower_id
  loop
    v_updated := v_updated + 1;
    insert into notifications (user_id, type, title, body, link)
    select
      u.uid,
      'loan_overdue',
      'Loan overdue: ' || r.title,
      'The loan for "' || r.title || '" has passed its due date. Please coordinate return promptly.',
      '/my-requests?tab=active'
    from resources r
    cross join (values (v_row.borrower_id), (v_row.owner_id)) as u(uid)
    where r.id = v_row.resource_id;
  end loop;

  -- Due-soon reminders (due tomorrow, once per day)
  insert into notifications (user_id, type, title, body, link)
  select
    t.borrower_id,
    'due_soon',
    'Due tomorrow: ' || r.title,
    'Reminder: "' || r.title || '" is due back tomorrow (' || t.due_date::text || ').',
    '/my-requests?tab=active'
  from transactions t
  join resources r on r.id = t.resource_id
  where t.status = 'active'
    and t.due_date = current_date + 1
    and not exists (
      select 1 from notifications n
      where n.user_id = t.borrower_id
        and n.type = 'due_soon'
        and n.title = 'Due tomorrow: ' || r.title
        and n.created_at::date = current_date
    );

  return v_updated;
end;
$$;

-- Mutual-consent contact reveal RPC
create or replace function reveal_contact(p_tx_id uuid)
returns table (
  other_user_id uuid,
  other_full_name text,
  other_contact_number text,
  caller_consented boolean,
  other_consented boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_tx transactions%rowtype;
  v_other uuid;
  v_caller_ok boolean;
  v_other_ok boolean;
begin
  if v_caller is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_tx from transactions where id = p_tx_id;
  if not found then
    raise exception 'Transaction not found.';
  end if;

  if v_caller <> v_tx.owner_id and v_caller <> v_tx.borrower_id then
    raise exception 'Unauthorized access to transaction contact details.';
  end if;

  v_other := case when v_caller = v_tx.owner_id then v_tx.borrower_id else v_tx.owner_id end;

  select exists(
    select 1 from contact_consents where transaction_id = p_tx_id and user_id = v_caller
  ) into v_caller_ok;

  select exists(
    select 1 from contact_consents where transaction_id = p_tx_id and user_id = v_other
  ) into v_other_ok;

  return query
  select
    p.id,
    p.full_name,
    case when (v_caller_ok and v_other_ok) then sp.contact_number else null end,
    v_caller_ok,
    v_other_ok
  from profiles p
  left join student_private sp on sp.student_id = p.id
  where p.id = v_other;
end;
$$;

-- Factual peer trust indicators RPC (no fabricated scores)
create or replace function trust_summary(p_user_id uuid)
returns table (
  completed_count bigint,
  on_time_return_rate numeric,
  average_rating numeric,
  review_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with completed_loans as (
    select
      t.id,
      t.due_date,
      t.completed_at,
      t.borrower_id
    from transactions t
    where (t.owner_id = p_user_id or t.borrower_id = p_user_id)
      and t.status = 'completed'
  ),
  borrower_loans as (
    select *
    from completed_loans
    where borrower_id = p_user_id and due_date is not null
  )
  select
    (select count(*) from completed_loans)::bigint as completed_count,
    (
      select case
        when count(*) = 0 then null
        else round(
          (count(*) filter (where completed_at::date <= due_date)::numeric / count(*)::numeric) * 100,
          1
        )
      end
      from borrower_loans
    ) as on_time_return_rate,
    (
      select case when count(*) = 0 then null else round(avg(rating)::numeric, 2) end
      from reviews where reviewee_id = p_user_id
    ) as average_rating,
    (
      select count(*) from reviews where reviewee_id = p_user_id
    )::bigint as review_count;
$$;
