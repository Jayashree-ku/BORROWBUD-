-- ============================================================================
-- BORROWBUD — Runnable DBMS SQL Demonstration Script (Supabase SQL Editor)
-- Target Schema: supabase/migrations/0001_schema.sql .. 0004_seed_reference.sql
-- ============================================================================

-- 1. DDL & Constraints Inspection (PKs, FKs, CHECKs, UNIQUEs)
SELECT
  tc.table_name,
  tc.constraint_type,
  tc.constraint_name
FROM information_schema.table_constraints tc
WHERE tc.table_schema = 'public'
ORDER BY tc.table_name, tc.constraint_type;

-- 2. DML: INSERT, UPDATE, DELETE inside explicit Transaction Control (ROLLBACK demo)
BEGIN;
  INSERT INTO branches (code, name)
  VALUES ('BT', 'Biotechnology Engineering');

  UPDATE branches
  SET name = 'Biotech & Life Sciences'
  WHERE code = 'BT';

  DELETE FROM branches
  WHERE code = 'BT';
ROLLBACK;

-- 3. Transaction Atomicity Demonstration (accept_request RPC)
-- Note: Executed by resource owner via `SELECT accept_request('<request-uuid>');`
-- Locks both borrow_requests and resources with FOR UPDATE, accepts 1 request,
-- auto-rejects competing pending requests, creates 1 transaction, updates resource status.

-- 4. EXPLAIN ANALYZE — Index Performance Comparison (Category + Status B-Tree & GIN FTS)
EXPLAIN ANALYZE
SELECT id, title, sharing_type, status
FROM resources
WHERE category_id = 1 AND status = 'available'
ORDER BY created_at DESC;

EXPLAIN ANALYZE
SELECT id, title, ts_rank(search, plainto_tsquery('english', 'database textbook')) AS rank
FROM resources
WHERE search @@ plainto_tsquery('english', 'database textbook')
  AND status = 'available'
ORDER BY rank DESC;

-- ============================================================================
-- 12 ANALYTICAL QUERIES
-- ============================================================================

-- Q1: Most-borrowed categories (INNER JOIN, GROUP BY, COUNT, ORDER BY)
SELECT
  c.name AS category_name,
  COUNT(t.id) AS total_transactions,
  COUNT(t.id) FILTER (WHERE t.status = 'completed') AS completed_transactions
FROM categories c
INNER JOIN resources r ON r.category_id = c.id
INNER JOIN transactions t ON t.resource_id = r.id
GROUP BY c.id, c.name
ORDER BY total_transactions DESC, c.name ASC;

-- Q2: All students and any currently overdue loans (LEFT JOIN + NULL handling)
SELECT
  p.full_name,
  b.code AS branch,
  COUNT(t.id) FILTER (WHERE t.status = 'overdue') AS overdue_count,
  COALESCE(MIN(t.due_date) FILTER (WHERE t.status = 'overdue')::text, 'None') AS earliest_overdue_due_date
FROM profiles p
INNER JOIN branches b ON b.id = p.branch_id
LEFT JOIN transactions t ON t.borrower_id = p.id
WHERE p.role = 'student'
GROUP BY p.id, p.full_name, b.code
ORDER BY overdue_count DESC, p.full_name ASC;

-- Q3: Owners with highest completion rate (GROUP BY + HAVING)
SELECT
  p.full_name AS owner_name,
  COUNT(t.id) AS total_loans,
  COUNT(t.id) FILTER (WHERE t.status = 'completed') AS completed_loans,
  ROUND(
    (COUNT(t.id) FILTER (WHERE t.status = 'completed')::numeric / COUNT(t.id)::numeric) * 100,
    1
  ) AS completion_rate_pct
FROM profiles p
INNER JOIN transactions t ON t.owner_id = p.id
GROUP BY p.id, p.full_name
HAVING COUNT(t.id) >= 1
ORDER BY completion_rate_pct DESC, total_loans DESC;

-- Q4: Available resources never requested yet (LEFT JOIN anti-join)
SELECT
  r.id,
  r.title,
  c.name AS category,
  r.sharing_type,
  r.created_at
FROM resources r
INNER JOIN categories c ON c.id = r.category_id
LEFT JOIN borrow_requests br ON br.resource_id = r.id
WHERE r.status = 'available'
  AND br.id IS NULL
ORDER BY r.created_at DESC;

-- Q5: Branch-wise sharing activity & estimated student savings
SELECT
  b.code AS branch_code,
  b.name AS branch_name,
  COUNT(DISTINCT r.id) AS resources_listed,
  COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') AS completed_shares,
  COALESCE(SUM(r.estimated_value) FILTER (WHERE t.status = 'completed'), 0) AS total_estimated_savings
FROM branches b
LEFT JOIN profiles p ON p.branch_id = b.id
LEFT JOIN resources r ON r.owner_id = p.id AND r.status <> 'removed'
LEFT JOIN transactions t ON t.resource_id = r.id
GROUP BY b.id, b.code, b.name
ORDER BY resources_listed DESC, b.code ASC;

-- Q6: Average peer rating & review count per student (HAVING)
SELECT
  p.full_name,
  COUNT(rev.id) AS review_count,
  ROUND(AVG(rev.rating)::numeric, 2) AS avg_rating
FROM profiles p
INNER JOIN reviews rev ON rev.reviewee_id = p.id
GROUP BY p.id, p.full_name
HAVING COUNT(rev.id) >= 1
ORDER BY avg_rating DESC, review_count DESC;

-- Q7: Above-average resource contributors (Scalar Subquery in HAVING)
SELECT
  p.full_name,
  COUNT(r.id) AS listed_count
FROM profiles p
INNER JOIN resources r ON r.owner_id = p.id
WHERE r.status <> 'removed'
GROUP BY p.id, p.full_name
HAVING COUNT(r.id) >= (
  SELECT COALESCE(AVG(cnt), 0)
  FROM (
    SELECT COUNT(*) AS cnt
    FROM resources
    WHERE status <> 'removed'
    GROUP BY owner_id
  ) sub
)
ORDER BY listed_count DESC;

-- Q8: Full-text search ranked results using generated tsvector + GIN index
SELECT
  r.id,
  r.title,
  r.sharing_type,
  ts_rank(r.search, plainto_tsquery('english', 'calculator')) AS relevance
FROM resources r
WHERE r.status = 'available'
  AND r.search @@ plainto_tsquery('english', 'calculator')
ORDER BY relevance DESC;

-- Q9: Category availability matrix across sharing types (FILTER aggregates)
SELECT
  c.name AS category,
  COUNT(r.id) FILTER (WHERE r.sharing_type = 'lend') AS lend_count,
  COUNT(r.id) FILTER (WHERE r.sharing_type = 'borrow') AS borrow_wanted_count,
  COUNT(r.id) FILTER (WHERE r.sharing_type = 'exchange') AS exchange_count,
  COUNT(r.id) FILTER (WHERE r.sharing_type = 'donate') AS donate_count
FROM categories c
LEFT JOIN resources r ON r.category_id = c.id AND r.status = 'available'
GROUP BY c.id, c.name
ORDER BY c.id;

-- Q10: Reciprocal sharers — students who have both lent and borrowed (EXISTS subqueries)
SELECT p.id, p.full_name
FROM profiles p
WHERE EXISTS (
  SELECT 1 FROM transactions t1 WHERE t1.owner_id = p.id AND t1.status = 'completed'
)
AND EXISTS (
  SELECT 1 FROM transactions t2 WHERE t2.borrower_id = p.id AND t2.status = 'completed'
);

-- Q11: Overdue loan aging report
SELECT
  t.id AS transaction_id,
  r.title AS resource_title,
  borrower.full_name AS borrower_name,
  owner.full_name AS owner_name,
  t.due_date,
  (CURRENT_DATE - t.due_date) AS days_overdue
FROM transactions t
INNER JOIN resources r ON r.id = t.resource_id
INNER JOIN profiles borrower ON borrower.id = t.borrower_id
INNER JOIN profiles owner ON owner.id = t.owner_id
WHERE t.status = 'overdue'
ORDER BY days_overdue DESC;

-- Q12: Live Views & Stored Function Audit
SELECT * FROM campus_impact_stats;
SELECT * FROM student_activity_summary ORDER BY listings_count DESC;
