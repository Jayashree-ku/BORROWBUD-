# BORROWBUD — Database Schema Documentation

**DBMS:** PostgreSQL 15+ (Supabase)  
**Migrations Directory:** `supabase/migrations/`  
**Normal Form:** Third Normal Form (3NF)

## 1. Normalization Walkthrough (1NF → 2NF → 3NF)
- **1NF (Atomic Values & No Repeating Groups):** Every column holds atomic scalar values (e.g., `title`, `rating`, `srn`, `contact_number`), with a primary key on every table and no comma-separated lists of categories, branches, or requests.
- **2NF (No Partial Dependencies on Composite Keys):** Tables with single-column UUID/serial primary keys have full functional dependency on the PK; the composite-key table `contact_consents(transaction_id, user_id)` depends solely on the full `(transaction_id, user_id)` pair (`consented_at`).
- **3NF (No Transitive Dependencies & Privacy Isolation):**
  - `branches(id, code, name)` eliminates transitive dependency of `branch_name` on `branch_code` inside `profiles`.
  - `categories(id, name, slug)` eliminates transitive dependency of `category_slug` on `category_name` inside `resources`.
  - `student_private(student_id, srn, contact_number, college_id_image_path)` isolates sensitive PII (SRN, phone, ID document path) from publicly joinable `profiles`, enabling strict Row Level Security (`owner + admin only`) without exposing private identifiers when querying `public_profiles`.

## 2. Core Tables & Constraints
| Table | Primary Key | Key Foreign Keys | Key Constraints & Indexes |
|---|---|---|---|
| `branches` | `id (smallserial)` | — | `code` UNIQUE NOT NULL |
| `categories` | `id (smallserial)` | — | `name` UNIQUE, `slug` UNIQUE |
| `profiles` | `id (uuid → auth.users)` | `branch_id → branches(id)` | `personal_email` UNIQUE, `academic_year` 1..5, `role` (`student`\|`admin`), `status` (`active`\|`suspended`) |
| `student_private` | `student_id (uuid → profiles)` | `student_id → profiles(id)` | `srn` UNIQUE `^[A-Za-z0-9]{6,20}$`, `contact_number` `^\+?[0-9]{10,13}$` |
| `resources` | `id (uuid)` | `owner_id → profiles(id)`, `category_id → categories(id)` | GIN index on generated `tsvector` (`search`), composite `(category_id, status)`, CHECK `exchange_wanted` when `sharing_type = 'exchange'` |
| `borrow_requests` | `id (uuid)` | `resource_id`, `requester_id`, `offered_resource_id` | Partial UNIQUE `(resource_id, requester_id) WHERE status = 'pending'` |
| `transactions` | `id (uuid)` | `request_id` (UNIQUE), `resource_id`, `owner_id`, `borrower_id` | Partial UNIQUE `(resource_id) WHERE status IN ('active','return_pending','overdue','disputed')`, CHECK `owner_id <> borrower_id` |
| `reviews` | `id (uuid)` | `transaction_id`, `reviewer_id`, `reviewee_id` | UNIQUE `(transaction_id, reviewer_id)`, `rating` 1..5, CHECK `reviewer_id <> reviewee_id` |
| `notifications` | `id (uuid)` | `user_id → profiles(id)` | Index `(user_id, is_read, created_at desc)` |
| `reports` | `id (uuid)` | `reporter_id`, `target_resource_id`, `target_user_id`, `transaction_id`, `resolved_by` | Polymorphic target CHECK ensuring exact target column matches `target_type` |
| `services` | `id (uuid)` | `creator_id`, `accepted_by` | Also exposed as view `service_requests`; CHECK `amount >= 0`, `pages > 0` |
| `announcements` | `id (uuid)` | `author_id → profiles(id)` | Active campus announcements |
| `contact_consents` | `(transaction_id, user_id)` | `transaction_id`, `user_id` | Mutual consent gate for `reveal_contact` |
| `admin_actions` | `id (uuid)` | `admin_id → profiles(id)` | Immutable audit trail of moderation actions |

## 3. Triggers, Views & Stored Functions
- **Triggers:** `set_updated_at()`, `handle_email_confirmed()` (auto-provisions `profiles` + `student_private`), `guard_request()` (blocks self-requests and unavailable items), `notify_on_request()`, `notify_on_request_status()`.
- **Stored Functions (`SECURITY DEFINER`, `search_path = public`):** `is_admin()`, `accept_request(uuid)`, `reject_request(uuid)`, `cancel_request(uuid)`, `confirm_return(uuid)`, `mark_overdue()`, `reveal_contact(uuid)`, `trust_summary(uuid)`.
- **Views:** `public_profiles`, `available_resources`, `campus_impact_stats`, `student_activity_summary`, `service_requests`.
