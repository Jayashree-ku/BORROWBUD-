-- BORROWBUD: 0005_table_grants.sql
-- Explicit least-privilege table/view/sequence grants for anon, authenticated, and service_role.
-- RLS policies filter rows only AFTER role-level table privileges are granted.

grant usage on schema public to anon, authenticated;

-- Service role (server-only admin client)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant all privileges on all tables in schema public to service_role;
    grant all privileges on all sequences in schema public to service_role;
  end if;
end $$;

-- Ensure anon has no access to private/restricted tables
revoke all on student_private, profiles, borrow_requests, transactions, notifications, reports, contact_consents, admin_actions from anon;
revoke all on student_private from public;

-- Publicly readable catalog, landing stats, and public views for anon
grant select on
  branches,
  categories,
  resources,
  reviews,
  announcements,
  services,
  public_profiles,
  available_resources,
  campus_impact_stats,
  service_requests
to anon;

-- Authenticated students & admins: SELECT gated by RLS, plus permitted writes gated by RLS
grant select on
  branches,
  categories,
  profiles,
  student_private,
  resources,
  borrow_requests,
  transactions,
  reviews,
  notifications,
  reports,
  services,
  announcements,
  contact_consents,
  admin_actions,
  public_profiles,
  available_resources,
  campus_impact_stats,
  student_activity_summary,
  service_requests
to authenticated;

grant insert, update on profiles to authenticated;
grant insert, update on student_private to authenticated;
grant insert, update, delete on resources to authenticated;
grant insert on borrow_requests to authenticated;
grant insert on reviews to authenticated;
grant update on notifications to authenticated;
grant insert, update on reports to authenticated;
grant insert, update on services to authenticated;
grant insert, update, delete on announcements to authenticated;
grant insert, delete on contact_consents to authenticated;
grant insert on admin_actions to authenticated;

-- Re-affirm RPC-only write restrictions on borrow_requests and transactions
revoke update, delete on borrow_requests from anon, authenticated;
revoke insert, update, delete on transactions from anon, authenticated;
