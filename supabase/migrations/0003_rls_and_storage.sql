-- BORROWBUD: 0003_rls_and_storage.sql
-- Strict Row Level Security policies on all tables + Storage buckets

-- Enable RLS on every application table
alter table branches enable row level security;
alter table categories enable row level security;
alter table profiles enable row level security;
alter table student_private enable row level security;
alter table resources enable row level security;
alter table borrow_requests enable row level security;
alter table transactions enable row level security;
alter table reviews enable row level security;
alter table notifications enable row level security;
alter table reports enable row level security;
alter table services enable row level security;
alter table announcements enable row level security;
alter table contact_consents enable row level security;
alter table admin_actions enable row level security;

-- Lookup tables: publicly readable
drop policy if exists "branches_select_all" on branches;
create policy "branches_select_all" on branches for select using (true);

drop policy if exists "categories_select_all" on categories;
create policy "categories_select_all" on categories for select using (true);

-- Profiles: own row or admin can read directly (public reads go through public_profiles view)
drop policy if exists "profiles_select_own_or_admin" on profiles;
create policy "profiles_select_own_or_admin" on profiles
  for select using (auth.uid() = id or is_admin());

drop policy if exists "profiles_insert_own" on profiles;
create policy "profiles_insert_own" on profiles
  for insert with check (
    auth.uid() = id
    and role = 'student'
    and status = 'active'
    and identity_verified = false
  );

drop policy if exists "profiles_update_own_safe" on profiles;
create policy "profiles_update_own_safe" on profiles
  for update using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select role from profiles where id = auth.uid())
    and status = (select status from profiles where id = auth.uid())
    and identity_verified = (select identity_verified from profiles where id = auth.uid())
  );

drop policy if exists "profiles_admin_update" on profiles;
create policy "profiles_admin_update" on profiles
  for update using (is_admin()) with check (is_admin());

-- student_private: owner + admin ONLY
drop policy if exists "student_private_select" on student_private;
create policy "student_private_select" on student_private
  for select using (auth.uid() = student_id or is_admin());

drop policy if exists "student_private_insert" on student_private;
create policy "student_private_insert" on student_private
  for insert with check (auth.uid() = student_id);

drop policy if exists "student_private_update" on student_private;
create policy "student_private_update" on student_private
  for update using (auth.uid() = student_id or is_admin())
  with check (auth.uid() = student_id or is_admin());

-- resources: public/authenticated read non-removed (admins see all); owner CRUD
drop policy if exists "resources_select_visible" on resources;
create policy "resources_select_visible" on resources
  for select using (
    (status not in ('removed', 'suspended'))
    or owner_id = auth.uid()
    or is_admin()
  );

drop policy if exists "resources_insert_owner" on resources;
create policy "resources_insert_owner" on resources
  for insert with check (
    auth.uid() = owner_id
    and exists (select 1 from profiles p where p.id = auth.uid() and p.status = 'active')
  );

drop policy if exists "resources_update_owner_or_admin" on resources;
create policy "resources_update_owner_or_admin" on resources
  for update using (auth.uid() = owner_id or is_admin())
  with check (auth.uid() = owner_id or is_admin());

drop policy if exists "resources_delete_owner_or_admin" on resources;
create policy "resources_delete_owner_or_admin" on resources
  for delete using (auth.uid() = owner_id or is_admin());

-- borrow_requests: visible to requester and resource owner (and admin); writes via RPC except INSERT
drop policy if exists "borrow_requests_select_parties" on borrow_requests;
create policy "borrow_requests_select_parties" on borrow_requests
  for select using (
    requester_id = auth.uid()
    or exists (select 1 from resources r where r.id = resource_id and r.owner_id = auth.uid())
    or is_admin()
  );

drop policy if exists "borrow_requests_insert_requester" on borrow_requests;
create policy "borrow_requests_insert_requester" on borrow_requests
  for insert with check (
    requester_id = auth.uid()
    and status = 'pending'
    and exists (select 1 from profiles p where p.id = auth.uid() and p.status = 'active')
  );

-- Revoke direct UPDATE/DELETE on borrow_requests and transactions from authenticated/anon
revoke update, delete on borrow_requests from anon, authenticated;

-- transactions: visible to owner, borrower, and admin; RPC-only writes
drop policy if exists "transactions_select_parties" on transactions;
create policy "transactions_select_parties" on transactions
  for select using (
    owner_id = auth.uid() or borrower_id = auth.uid() or is_admin()
  );

revoke insert, update, delete on transactions from anon, authenticated;

-- Admin can resolve/dispute transactions via policy when using service/admin RPC if needed
drop policy if exists "transactions_admin_update" on transactions;
create policy "transactions_admin_update" on transactions
  for update using (is_admin()) with check (is_admin());

-- reviews: public read; insert only by a participant of a completed transaction
drop policy if exists "reviews_select_all" on reviews;
create policy "reviews_select_all" on reviews for select using (true);

drop policy if exists "reviews_insert_participant" on reviews;
create policy "reviews_insert_participant" on reviews
  for insert with check (
    reviewer_id = auth.uid()
    and exists (
      select 1 from transactions t
      where t.id = transaction_id
        and t.status = 'completed'
        and (
          (t.owner_id = auth.uid() and t.borrower_id = reviewee_id) or
          (t.borrower_id = auth.uid() and t.owner_id = reviewee_id)
        )
    )
  );

-- notifications: own rows only
drop policy if exists "notifications_select_own" on notifications;
create policy "notifications_select_own" on notifications
  for select using (user_id = auth.uid());

drop policy if exists "notifications_update_own" on notifications;
create policy "notifications_update_own" on notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reports: reporter own + admin all
drop policy if exists "reports_select_own_or_admin" on reports;
create policy "reports_select_own_or_admin" on reports
  for select using (reporter_id = auth.uid() or is_admin());

drop policy if exists "reports_insert_own" on reports;
create policy "reports_insert_own" on reports
  for insert with check (reporter_id = auth.uid() and status = 'open');

drop policy if exists "reports_admin_update" on reports;
create policy "reports_admin_update" on reports
  for update using (is_admin()) with check (is_admin());

-- services: authenticated read non-suspended; creator CRUD; peer accept
drop policy if exists "services_select_visible" on services;
create policy "services_select_visible" on services
  for select using (status <> 'suspended' or creator_id = auth.uid() or is_admin());

drop policy if exists "services_insert_creator" on services;
create policy "services_insert_creator" on services
  for insert with check (
    creator_id = auth.uid()
    and exists (select 1 from profiles p where p.id = auth.uid() and p.status = 'active')
  );

drop policy if exists "services_update_participant_or_admin" on services;
create policy "services_update_participant_or_admin" on services
  for update using (
    creator_id = auth.uid()
    or accepted_by = auth.uid()
    or (status = 'open' and auth.uid() is not null)
    or is_admin()
  );

-- announcements: active readable by all; admin writes
drop policy if exists "announcements_select" on announcements;
create policy "announcements_select" on announcements
  for select using (is_active = true or is_admin());

drop policy if exists "announcements_admin_write" on announcements;
create policy "announcements_admin_write" on announcements
  for all using (is_admin()) with check (is_admin());

-- contact_consents: participant read/insert/delete own consent
drop policy if exists "contact_consents_select" on contact_consents;
create policy "contact_consents_select" on contact_consents
  for select using (
    exists (
      select 1 from transactions t
      where t.id = transaction_id and (t.owner_id = auth.uid() or t.borrower_id = auth.uid())
    )
  );

drop policy if exists "contact_consents_insert" on contact_consents;
create policy "contact_consents_insert" on contact_consents
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from transactions t
      where t.id = transaction_id and (t.owner_id = auth.uid() or t.borrower_id = auth.uid())
    )
  );

drop policy if exists "contact_consents_delete" on contact_consents;
create policy "contact_consents_delete" on contact_consents
  for delete using (user_id = auth.uid());

-- admin_actions: admin only
drop policy if exists "admin_actions_admin_only" on admin_actions;
create policy "admin_actions_admin_only" on admin_actions
  for all using (is_admin()) with check (is_admin());

-- Storage Buckets & Policies (guarded when storage schema exists in Supabase)
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values
      ('resource-images', 'resource-images', true, 2097152, array['image/webp', 'image/jpeg', 'image/png']),
      ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/jpeg', 'image/png']),
      ('college-ids', 'college-ids', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do update set
      public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

    if exists (
      select 1 from information_schema.tables
      where table_schema = 'storage' and table_name = 'objects'
    ) then
      execute 'drop policy if exists "resource_images_public_read" on storage.objects';
      execute 'create policy "resource_images_public_read" on storage.objects for select using (bucket_id = ''resource-images'')';

      execute 'drop policy if exists "resource_images_owner_write" on storage.objects';
      execute 'create policy "resource_images_owner_write" on storage.objects for insert with check (bucket_id = ''resource-images'' and auth.uid()::text = (storage.foldername(name))[1])';

      execute 'drop policy if exists "resource_images_owner_delete" on storage.objects';
      execute 'create policy "resource_images_owner_delete" on storage.objects for delete using (bucket_id = ''resource-images'' and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin()))';

      execute 'drop policy if exists "avatars_public_read" on storage.objects';
      execute 'create policy "avatars_public_read" on storage.objects for select using (bucket_id = ''avatars'')';

      execute 'drop policy if exists "avatars_owner_write" on storage.objects';
      execute 'create policy "avatars_owner_write" on storage.objects for insert with check (bucket_id = ''avatars'' and auth.uid()::text = (storage.foldername(name))[1])';

      execute 'drop policy if exists "college_ids_owner_admin_read" on storage.objects';
      execute 'create policy "college_ids_owner_admin_read" on storage.objects for select using (bucket_id = ''college-ids'' and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin()))';

      execute 'drop policy if exists "college_ids_owner_write" on storage.objects';
      execute 'create policy "college_ids_owner_write" on storage.objects for insert with check (bucket_id = ''college-ids'' and auth.uid()::text = (storage.foldername(name))[1])';
    end if;
  end if;
end $$;
