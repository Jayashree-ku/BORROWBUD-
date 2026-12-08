-- ============================================================================
-- BORROWBUD DEMO SEED (DEVELOPMENT / VIVA DEMO ONLY — DO NOT APPLY IN PRODUCTION)
-- ============================================================================
-- Prerequisites: Create auth.users entries first via Supabase Auth UI or Admin API,
-- or substitute the UUIDs below with actual auth.users UUIDs from your dev project.
--
-- Example usage after creating two demo auth users (alice & bob):
--   \set alice_id '11111111-1111-1111-1111-111111111111'
--   \set bob_id   '22222222-2222-2222-2222-222222222222'
-- ============================================================================

do $$
declare
  v_cse_id smallint;
  v_ece_id smallint;
  v_cat_books smallint;
  v_cat_calc smallint;
  v_cat_lab smallint;
  v_u1 uuid;
  v_u2 uuid;
begin
  select id into v_cse_id from branches where code = 'CSE';
  select id into v_ece_id from branches where code = 'ECE';
  select id into v_cat_books from categories where slug = 'textbooks';
  select id into v_cat_calc from categories where slug = 'calculators';
  select id into v_cat_lab from categories where slug = 'lab-equipment';

  -- Pick existing confirmed users if available so demo script never fails
  select id into v_u1 from auth.users order by created_at asc limit 1;
  select id into v_u2 from auth.users order by created_at asc offset 1 limit 1;

  if v_u1 is null or v_u2 is null then
    raise notice 'Demo seed skipped: create at least 2 auth.users in Supabase Auth first.';
    return;
  end if;

  insert into profiles (id, full_name, personal_email, branch_id, academic_year, section, class_number)
  values
    (v_u1, 'Aarav Sharma', 'aarav.demo@example.com', v_cse_id, 3, 'A', '12'),
    (v_u2, 'Diya Nair', 'diya.demo@example.com', v_ece_id, 2, 'B', '24')
  on conflict (id) do nothing;

  insert into student_private (student_id, srn, contact_number)
  values
    (v_u1, 'SNPSU23CS012', '+919800000001'),
    (v_u2, 'SNPSU24EC024', '+919800000002')
  on conflict (student_id) do nothing;

  insert into resources (owner_id, category_id, title, description, condition, sharing_type, max_loan_days, estimated_value)
  values
    (v_u1, v_cat_books, 'Database System Concepts (Silberschatz 7th Ed)', 'Clean copy with chapter highlights for 5th sem DBMS.', 'like_new', 'lend', 14, 750.00),
    (v_u2, v_cat_calc, 'Casio fx-991EX ClassWiz Scientific Calculator', 'Works perfectly, protective slide case included.', 'good', 'lend', 7, 1100.00),
    (v_u2, v_cat_lab, 'Arduino Uno + Breadboard Starter Kit', 'Includes jumper wires, LEDs, and resistors for mini projects.', 'good', 'donate', null, 650.00);
end $$;
