-- BORROWBUD: 0001_schema.sql
-- Normalized 3NF PostgreSQL schema for Sapthagiri NPS University campus resource sharing

do $$ begin
  create extension if not exists pgcrypto;
exception when others then null;
end $$;

-- Enum types
do $$ begin
  create type condition_t as enum ('new', 'like_new', 'good', 'fair', 'poor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type sharing_t as enum ('borrow', 'lend', 'exchange', 'donate');
exception when duplicate_object then null; end $$;

do $$ begin
  create type resource_status_t as enum (
    'available', 'reserved', 'on_loan', 'donated', 'exchanged', 'suspended', 'removed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type request_status_t as enum ('pending', 'accepted', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tx_status_t as enum (
    'active', 'return_pending', 'completed', 'overdue', 'disputed', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type user_role_t as enum ('student', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type account_status_t as enum ('active', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type report_target_t as enum ('resource', 'user', 'transaction');
exception when duplicate_object then null; end $$;

do $$ begin
  create type report_reason_t as enum (
    'inappropriate_listing',
    'misleading_info',
    'damaged_resource',
    'unreturned_resource',
    'misconduct',
    'suspicious_account'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type report_status_t as enum ('open', 'under_review', 'resolved', 'dismissed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type service_mode_t as enum ('request', 'offer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type service_status_t as enum ('open', 'accepted', 'completed', 'cancelled', 'suspended');
exception when duplicate_object then null; end $$;

-- 1. Lookup Tables (3NF normalization of branch and category metadata)
create table if not exists branches (
  id smallserial primary key,
  code text not null unique,
  name text not null
);

create table if not exists categories (
  id smallserial primary key,
  name text not null unique,
  slug text not null unique
);

-- 2. Profiles (Students / Admins)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  personal_email text not null unique,
  college_email text unique,
  branch_id smallint not null references branches(id),
  academic_year smallint not null check (academic_year between 1 and 5),
  section text not null check (char_length(trim(section)) between 1 and 10),
  class_number text not null check (char_length(trim(class_number)) between 1 and 20),
  avatar_url text,
  role user_role_t not null default 'student',
  status account_status_t not null default 'active',
  identity_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_branch_idx on profiles(branch_id);
create index if not exists profiles_status_role_idx on profiles(status, role);

-- 3. Private Student Metadata (strictly isolated from public_profiles)
create table if not exists student_private (
  student_id uuid primary key references profiles(id) on delete cascade,
  srn text not null unique check (srn ~ '^[A-Za-z0-9]{6,20}$'),
  contact_number text not null check (contact_number ~ '^\+?[0-9]{10,13}$'),
  college_id_image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Resources
create table if not exists resources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  category_id smallint not null references categories(id),
  title text not null check (char_length(trim(title)) between 3 and 120),
  description text not null check (char_length(description) <= 2000),
  image_path text,
  condition condition_t not null,
  sharing_type sharing_t not null,
  status resource_status_t not null default 'available',
  max_loan_days smallint check (max_loan_days between 1 and 90),
  exchange_wanted text,
  estimated_value numeric(10,2) check (estimated_value >= 0),
  search tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sharing_type <> 'exchange' or (exchange_wanted is not null and char_length(trim(exchange_wanted)) > 0))
);
create index if not exists resources_search_idx on resources using gin(search);
create index if not exists resources_cat_status_idx on resources(category_id, status);
create index if not exists resources_owner_idx on resources(owner_id);
create index if not exists resources_status_created_idx on resources(status, created_at desc);

-- 5. Borrow / Exchange / Donation Requests
create table if not exists borrow_requests (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references resources(id) on delete cascade,
  requester_id uuid not null references profiles(id) on delete cascade,
  offered_resource_id uuid references resources(id) on delete set null,
  message text check (char_length(message) <= 500),
  requested_days smallint check (requested_days between 1 and 90),
  status request_status_t not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index if not exists one_pending_request_per_user
  on borrow_requests(resource_id, requester_id) where status = 'pending';
create index if not exists borrow_requests_requester_idx on borrow_requests(requester_id, status);
create index if not exists borrow_requests_resource_idx on borrow_requests(resource_id, status);

-- 6. Transactions
create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references borrow_requests(id) on delete restrict,
  resource_id uuid not null references resources(id) on delete restrict,
  owner_id uuid not null references profiles(id) on delete restrict,
  borrower_id uuid not null references profiles(id) on delete restrict,
  status tx_status_t not null default 'active',
  started_at timestamptz not null default now(),
  due_date date,
  borrower_confirmed_return_at timestamptz,
  owner_confirmed_return_at timestamptz,
  completed_at timestamptz,
  check (owner_id <> borrower_id)
);
create unique index if not exists one_open_tx_per_resource
  on transactions(resource_id) where status in ('active', 'return_pending', 'overdue', 'disputed');
create index if not exists transactions_owner_idx on transactions(owner_id, status);
create index if not exists transactions_borrower_idx on transactions(borrower_id, status);
create index if not exists transactions_due_idx on transactions(due_date) where status in ('active', 'return_pending');

-- 7. Reviews (only by participants of a completed transaction)
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references transactions(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  reviewee_id uuid not null references profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 600),
  created_at timestamptz not null default now(),
  unique (transaction_id, reviewer_id),
  check (reviewer_id <> reviewee_id)
);
create index if not exists reviews_reviewee_idx on reviews(reviewee_id, created_at desc);

-- 8. Notifications
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_read_idx
  on notifications(user_id, is_read, created_at desc);

-- 9. Reports & Disputes
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id) on delete cascade,
  target_type report_target_t not null,
  target_resource_id uuid references resources(id) on delete set null,
  target_user_id uuid references profiles(id) on delete set null,
  transaction_id uuid references transactions(id) on delete set null,
  reason report_reason_t not null,
  details text check (details is null or char_length(details) <= 1000),
  status report_status_t not null default 'open',
  assigned_admin_id uuid references profiles(id) on delete set null,
  resolved_by uuid references profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (
    (target_type = 'resource' and target_resource_id is not null and target_user_id is null and transaction_id is null) or
    (target_type = 'user' and target_user_id is not null and target_resource_id is null and transaction_id is null) or
    (target_type = 'transaction' and transaction_id is not null and target_resource_id is null and target_user_id is null)
  )
);
create index if not exists reports_status_idx on reports(status, created_at desc);

-- 10. Peer Student Services
create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references profiles(id) on delete cascade,
  mode service_mode_t not null,
  title text not null check (char_length(trim(title)) between 4 and 120),
  description text not null check (char_length(description) <= 1500),
  subject text not null check (char_length(trim(subject)) between 2 and 80),
  pages integer check (pages is null or pages > 0),
  amount numeric(10,2) check (amount is null or amount >= 0),
  deadline date,
  status service_status_t not null default 'open',
  accepted_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists services_status_idx on services(status, created_at desc);

create or replace view service_requests as
select * from services;

-- 11. Campus Announcements
create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 140),
  body text not null check (char_length(trim(body)) between 3 and 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 12. Mutual Contact Consents
create table if not exists contact_consents (
  transaction_id uuid not null references transactions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  consented_at timestamptz not null default now(),
  primary key (transaction_id, user_id)
);

-- 13. Admin Audit Log
create table if not exists admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references profiles(id) on delete cascade,
  action_type text not null,
  target_type text not null,
  target_id uuid not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists admin_actions_created_idx on admin_actions(created_at desc);

-- Views
create or replace view public_profiles as
select
  p.id,
  p.full_name,
  p.branch_id,
  b.code as branch_code,
  b.name as branch_name,
  p.academic_year,
  p.avatar_url,
  p.identity_verified,
  p.status,
  p.created_at as joined_at
from profiles p
join branches b on b.id = p.branch_id;

create or replace view available_resources as
select
  r.id,
  r.owner_id,
  r.category_id,
  c.name as category_name,
  c.slug as category_slug,
  r.title,
  r.description,
  r.image_path,
  r.condition,
  r.sharing_type,
  r.status,
  r.max_loan_days,
  r.exchange_wanted,
  r.estimated_value,
  r.created_at,
  pp.full_name as owner_name,
  pp.branch_code as owner_branch,
  pp.academic_year as owner_year
from resources r
join categories c on c.id = r.category_id
join public_profiles pp on pp.id = r.owner_id
where r.status = 'available' and pp.status = 'active';

create or replace view campus_impact_stats as
select
  (select count(*) from resources where status <> 'removed')::bigint as total_resources,
  (select count(*) from resources where status = 'available')::bigint as active_listings,
  (
    select count(*)
    from transactions t
    join resources r on r.id = t.resource_id
    where t.status = 'completed' and r.sharing_type in ('lend', 'borrow')
  )::bigint as completed_borrows,
  (
    select count(*)
    from transactions t
    join resources r on r.id = t.resource_id
    where t.status = 'completed' and r.sharing_type = 'exchange'
  )::bigint as completed_exchanges,
  (
    select count(*)
    from transactions t
    join resources r on r.id = t.resource_id
    where t.status = 'completed' and r.sharing_type = 'donate'
  )::bigint as completed_donations,
  (select count(*) from profiles where role = 'student' and status = 'active')::bigint as registered_students,
  (
    select sum(r.estimated_value)
    from transactions t
    join resources r on r.id = t.resource_id
    where t.status = 'completed' and r.estimated_value is not null
  ) as estimated_savings,
  (
    select case when count(*) >= 5 then round(avg(rating)::numeric, 2) else null end
    from reviews
  ) as average_rating,
  (select count(*) from reviews)::bigint as review_count;

create or replace view student_activity_summary as
select
  p.id as student_id,
  p.full_name,
  b.code as branch_code,
  (select count(*) from resources r where r.owner_id = p.id and r.status <> 'removed')::bigint as listings_count,
  (select count(*) from transactions t where t.owner_id = p.id and t.status = 'completed')::bigint as lent_completed_count,
  (select count(*) from transactions t where t.borrower_id = p.id and t.status = 'completed')::bigint as borrowed_completed_count,
  (select count(*) from transactions t where (t.owner_id = p.id or t.borrower_id = p.id) and t.status in ('active', 'return_pending', 'overdue'))::bigint as open_tx_count
from profiles p
join branches b on b.id = p.branch_id;
