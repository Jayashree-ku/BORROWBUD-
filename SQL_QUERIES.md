# BORROWBUD — SQL Queries & DBMS Concepts Reference

All queries below are written against BORROWBUD's live PostgreSQL schema (`supabase/migrations/`) and also provided in runnable form in [docs/sql_demo.sql](file:///C:/Users/jayashree/.gemini/antigravity/scratch/borrowbud/docs/sql_demo.sql) and verified automatically in [tests/dbms-queries.test.ts](file:///C:/Users/jayashree/.gemini/antigravity/scratch/borrowbud/tests/dbms-queries.test.ts).

---

## 1. DDL, Constraints & Normalization
- **CREATE TABLE / PK / FK / CHECK / UNIQUE:** Implemented in `0001_schema.sql` across 14 normalized tables.
- **1NF → 2NF → 3NF:**
  - `branches(id, code, name)` removes transitive dependency of `branch_name` on `branch_code` from `profiles`.
  - `categories(id, name, slug)` removes transitive dependency of `category_slug` on `category_name` from `resources`.
  - `student_private(student_id, srn, contact_number, college_id_image_path)` separates PII from publicly readable `public_profiles`.

## 2. DML & Transaction Control (`BEGIN / COMMIT / ROLLBACK`)
```sql
BEGIN;
  INSERT INTO branches (code, name) VALUES ('BT', 'Biotechnology Engineering');
  UPDATE branches SET name = 'Biotech & Life Sciences' WHERE code = 'BT';
  DELETE FROM branches WHERE code = 'BT';
ROLLBACK;
```
- **Purpose:** Demonstrate atomic rollback leaving `branches` unchanged.
- **DBMS Concept:** ACID Atomicity & TCL (`BEGIN`, `ROLLBACK`).

## 3. Stored Functions & Triggers
- **`accept_request(p_request_id uuid)`**: Locks `borrow_requests` and `resources` with `FOR UPDATE`, accepts one request, auto-rejects competing pending requests, inserts a `transactions` row, and updates `resources.status`.
- **`confirm_return(p_tx_id uuid)`**: Records caller's return/handover stamp and transitions transaction to `completed` (and resource back to `available`/`donated`/`exchanged`) only when both parties confirm.
- **Triggers:** `on_auth_email_confirmed` (`handle_email_confirmed`), `trg_guard_request` (`guard_request`), `trg_notify_on_request`, `trg_notify_on_request_status`, `trg_*_updated_at`.

## 4. Indexes & `EXPLAIN ANALYZE`
```sql
-- Before index (Seq Scan):
DROP INDEX IF EXISTS resources_cat_status_idx;
EXPLAIN ANALYZE
SELECT id, title FROM resources WHERE category_id = 1 AND status = 'available';

-- After index (Bitmap Index Scan / Index Scan):
CREATE INDEX resources_cat_status_idx ON resources(category_id, status);
ANALYZE resources;
EXPLAIN ANALYZE
SELECT id, title FROM resources WHERE category_id = 1 AND status = 'available';

-- GIN Full-Text Search index:
EXPLAIN ANALYZE
SELECT id, title FROM resources
WHERE search @@ plainto_tsquery('english', 'Silberschatz');
```
- **DBMS Concept:** B-Tree composite indexing (`resources_cat_status_idx`) and GIN inverted full-text indexing (`resources_search_idx`).

## 5. Analytical Queries (12 Queries)

### Q1. Most-Borrowed Categories
```sql
SELECT c.name AS category_name,
       COUNT(t.id) AS total_transactions,
       COUNT(t.id) FILTER (WHERE t.status = 'completed') AS completed_transactions
FROM categories c
INNER JOIN resources r ON r.category_id = c.id
INNER JOIN transactions t ON t.resource_id = r.id
GROUP BY c.id, c.name
ORDER BY total_transactions DESC, c.name ASC;
```
- **Purpose:** Rank academic categories by borrowing demand.
- **Expected Result:** Categories sorted descending by transaction count.
- **DBMS Concept:** Multi-table `INNER JOIN`, `GROUP BY`, `COUNT`, `FILTER`, `ORDER BY`.

### Q2. Students With Overdue Loans
```sql
SELECT p.full_name, b.code AS branch,
       COUNT(t.id) FILTER (WHERE t.status = 'overdue') AS overdue_count,
       COALESCE(MIN(t.due_date) FILTER (WHERE t.status = 'overdue')::text, 'None') AS earliest_overdue_due_date
FROM profiles p
INNER JOIN branches b ON b.id = p.branch_id
LEFT JOIN transactions t ON t.borrower_id = p.id
WHERE p.role = 'student'
GROUP BY p.id, p.full_name, b.code
ORDER BY overdue_count DESC, p.full_name ASC;
```
- **Purpose:** Identify students holding overdue items while keeping students with zero overdue loans in the report.
- **Expected Result:** All students listed, overdue borrowers sorted to top.
- **DBMS Concept:** `LEFT JOIN`, `COALESCE`, conditional aggregate `FILTER`.

### Q3. Owners With Highest Completion Rate
```sql
SELECT p.full_name AS owner_name,
       COUNT(t.id) AS total_loans,
       COUNT(t.id) FILTER (WHERE t.status = 'completed') AS completed_loans,
       ROUND((COUNT(t.id) FILTER (WHERE t.status = 'completed')::numeric / COUNT(t.id)::numeric) * 100, 1) AS completion_rate_pct
FROM profiles p
INNER JOIN transactions t ON t.owner_id = p.id
GROUP BY p.id, p.full_name
HAVING COUNT(t.id) >= 1
ORDER BY completion_rate_pct DESC, total_loans DESC;
```
- **Purpose:** Measure reliable lenders who complete handovers and returns.
- **Expected Result:** Percentage completion rate per active owner.
- **DBMS Concept:** `GROUP BY`, `HAVING`, `ROUND`, aggregate ratio.

### Q4. Available Resources Never Requested
```sql
SELECT r.id, r.title, c.name AS category, r.sharing_type, r.created_at
FROM resources r
INNER JOIN categories c ON c.id = r.category_id
LEFT JOIN borrow_requests br ON br.resource_id = r.id
WHERE r.status = 'available' AND br.id IS NULL
ORDER BY r.created_at DESC;
```
- **Purpose:** Spot under-discovered campus listings with zero requests.
- **Expected Result:** Available resources lacking any matching `borrow_requests` row.
- **DBMS Concept:** `LEFT JOIN` anti-join (`IS NULL`).

### Q5. Branch-Wise Sharing & Estimated Savings
```sql
SELECT b.code AS branch_code, b.name AS branch_name,
       COUNT(DISTINCT r.id) AS resources_listed,
       COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') AS completed_shares,
       COALESCE(SUM(r.estimated_value) FILTER (WHERE t.status = 'completed'), 0) AS total_estimated_savings
FROM branches b
LEFT JOIN profiles p ON p.branch_id = b.id
LEFT JOIN resources r ON r.owner_id = p.id AND r.status <> 'removed'
LEFT JOIN transactions t ON t.resource_id = r.id
GROUP BY b.id, b.code, b.name
ORDER BY resources_listed DESC, b.code ASC;
```
- **Purpose:** Compare department participation and real item value reused.
- **Expected Result:** One row per branch with listing count and INR savings.
- **DBMS Concept:** Chained `LEFT JOIN`, `COUNT(DISTINCT)`, `SUM`.

### Q6. Average Peer Rating & Review Count
```sql
SELECT p.full_name, COUNT(rev.id) AS review_count, ROUND(AVG(rev.rating)::numeric, 2) AS avg_rating
FROM profiles p
INNER JOIN reviews rev ON rev.reviewee_id = p.id
GROUP BY p.id, p.full_name
HAVING COUNT(rev.id) >= 1
ORDER BY avg_rating DESC, review_count DESC;
```
- **Purpose:** Aggregate peer ratings from completed transactions.
- **Expected Result:** Students with at least one review ranked by average rating.
- **DBMS Concept:** `AVG`, `HAVING`, `INNER JOIN`.

### Q7. Above-Average Contributors (Subquery)
```sql
SELECT p.full_name, COUNT(r.id) AS listed_count
FROM profiles p
INNER JOIN resources r ON r.owner_id = p.id
WHERE r.status <> 'removed'
GROUP BY p.id, p.full_name
HAVING COUNT(r.id) >= (
  SELECT COALESCE(AVG(cnt), 0)
  FROM (SELECT COUNT(*) AS cnt FROM resources WHERE status <> 'removed' GROUP BY owner_id) sub
)
ORDER BY listed_count DESC;
```
- **Purpose:** Find students contributing at or above the campus mean.
- **Expected Result:** Top contributing students.
- **DBMS Concept:** Nested derived-table subquery in `HAVING`.

### Q8. Full-Text Search Relevance Ranking
```sql
SELECT r.id, r.title, r.sharing_type,
       ts_rank(r.search, plainto_tsquery('english', 'calculator')) AS relevance
FROM resources r
WHERE r.status = 'available'
  AND r.search @@ plainto_tsquery('english', 'calculator')
ORDER BY relevance DESC;
```
- **Purpose:** Power `/explore` keyword search with relevance scoring.
- **Expected Result:** Ranked matching listings.
- **DBMS Concept:** Stored generated `tsvector`, `ts_rank`, GIN index.

### Q9. Category Availability Matrix by Sharing Type
```sql
SELECT c.name AS category,
       COUNT(r.id) FILTER (WHERE r.sharing_type = 'lend') AS lend_count,
       COUNT(r.id) FILTER (WHERE r.sharing_type = 'borrow') AS borrow_wanted_count,
       COUNT(r.id) FILTER (WHERE r.sharing_type = 'exchange') AS exchange_count,
       COUNT(r.id) FILTER (WHERE r.sharing_type = 'donate') AS donate_count
FROM categories c
LEFT JOIN resources r ON r.category_id = c.id AND r.status = 'available'
GROUP BY c.id, c.name
ORDER BY c.id;
```
- **Purpose:** Cross-tabulate active supply by category and sharing mode.
- **Expected Result:** 8 rows (one per category) with 4 mode counts.
- **DBMS Concept:** Conditional aggregation (`FILTER`) + `LEFT JOIN`.

### Q10. Reciprocal Sharers (Both Lent & Borrowed)
```sql
SELECT p.id, p.full_name
FROM profiles p
WHERE EXISTS (SELECT 1 FROM transactions t1 WHERE t1.owner_id = p.id AND t1.status = 'completed')
  AND EXISTS (SELECT 1 FROM transactions t2 WHERE t2.borrower_id = p.id AND t2.status = 'completed');
```
- **Purpose:** Identify students participating on both sides of campus sharing.
- **Expected Result:** Students with >= 1 completed loan as owner and >= 1 as borrower.
- **DBMS Concept:** Correlated `EXISTS` subqueries.

### Q11. Overdue Loan Aging Report
```sql
SELECT t.id AS transaction_id, r.title AS resource_title,
       borrower.full_name AS borrower_name, owner.full_name AS owner_name,
       t.due_date, (CURRENT_DATE - t.due_date) AS days_overdue
FROM transactions t
INNER JOIN resources r ON r.id = t.resource_id
INNER JOIN profiles borrower ON borrower.id = t.borrower_id
INNER JOIN profiles owner ON owner.id = t.owner_id
WHERE t.status = 'overdue'
ORDER BY days_overdue DESC;
```
- **Purpose:** Assist moderators in prioritizing overdue follow-ups.
- **Expected Result:** Overdue loans ordered by days past due.
- **DBMS Concept:** Multi-alias self-table `INNER JOIN` on `profiles` + date arithmetic.

### Q12. Campus Impact & Student Activity Views
```sql
SELECT * FROM campus_impact_stats;
SELECT * FROM student_activity_summary ORDER BY listings_count DESC;
```
- **Purpose:** Serve landing page live statistics and student dashboards without duplicated SQL.
- **Expected Result:** Single-row global counters + per-student activity summary.
- **DBMS Concept:** Relational `VIEW` abstraction.
