-- BORROWBUD: 0010_handover_scheduling.sql
-- Private on-platform handover scheduling between borrower and selected lender,
-- working even when the selected lender declines WhatsApp/phone contact sharing.

create table if not exists public.handover_schedules (
  request_id uuid primary key references public.borrow_requests(id) on delete cascade,
  borrower_id uuid not null references public.profiles(id) on delete cascade,
  lender_id uuid not null references public.profiles(id) on delete cascade,
  proposed_date date not null,
  proposed_time text not null check (char_length(trim(proposed_time)) between 1 and 40),
  meeting_location text not null check (char_length(trim(meeting_location)) between 2 and 200),
  notes text check (notes is null or char_length(notes) <= 400),
  status text not null default 'awaiting_response'
    check (status in ('awaiting_response', 'accepted', 'alternative_proposed', 'declined', 'confirmed')),
  proposed_by uuid not null references public.profiles(id) on delete cascade,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (borrower_id <> lender_id)
);

drop trigger if exists trg_handover_schedules_updated_at on public.handover_schedules;
create trigger trg_handover_schedules_updated_at
  before update on public.handover_schedules
  for each row execute function set_updated_at();

alter table public.handover_schedules enable row level security;

drop policy if exists "handover_schedules_select_parties" on public.handover_schedules;
create policy "handover_schedules_select_parties" on public.handover_schedules
  for select using (
    auth.uid() = borrower_id
    or auth.uid() = lender_id
    or public.is_admin()
  );

-- Writes are strictly handled via validated server-side API route (/api/requests/[id]/schedule)
revoke all on public.handover_schedules from anon, public;
grant select on public.handover_schedules to authenticated;
revoke insert, update, delete on public.handover_schedules from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all privileges on public.handover_schedules to service_role;
  end if;
end $$;
