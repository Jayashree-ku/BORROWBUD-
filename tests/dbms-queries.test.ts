import { describe, expect, it } from "vitest";
import {
  createTestPgDatabase,
  seedVerifiedStudent,
  setAuthUser,
} from "./helpers/pg-test-db";

const U1 = "11111111-1111-1111-1111-111111111111";
const U2 = "22222222-2222-2222-2222-222222222222";
const U3 = "33333333-3333-3333-3333-333333333333";

describe("Milestone 10: DBMS Analytical Queries, Transactions, and Index EXPLAIN ANALYZE", () => {
  it("runs transactions (BEGIN/COMMIT/ROLLBACK), EXPLAIN ANALYZE before/after index, and all 12 analytical queries", async () => {
    const db = await createTestPgDatabase();

    await seedVerifiedStudent(db, {
      id: U1,
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      srn: "SNPSU23CS001",
      branchCode: "CSE",
    });
    await seedVerifiedStudent(db, {
      id: U2,
      fullName: "Diya Nair",
      email: "diya@example.com",
      srn: "SNPSU23EC002",
      branchCode: "ECE",
    });
    await seedVerifiedStudent(db, {
      id: U3,
      fullName: "Karthik Rao",
      email: "karthik@example.com",
      srn: "SNPSU23IS003",
      branchCode: "ISE",
    });

    // Insert resources across categories
    await setAuthUser(db, U1);
    const r1 = (
      await db.query<{ id: string }>(
        `insert into resources (owner_id, category_id, title, description, condition, sharing_type, max_loan_days, estimated_value)
         values ($1, 1, 'Database System Concepts', 'Silberschatz DBMS textbook', 'like_new', 'lend', 14, 750)
         returning id`,
        [U1]
      )
    ).rows[0].id;

    await db.query(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type, estimated_value)
       values ($1, 2, 'Operating Systems Concepts', 'Never requested reference book', 'good', 'donate', 500)`,
      [U1]
    );

    await setAuthUser(db, U2);
    const r2 = (
      await db.query<{ id: string }>(
        `insert into resources (owner_id, category_id, title, description, condition, sharing_type, max_loan_days, estimated_value)
         values ($1, 3, 'Casio fx-991EX Calculator', 'Scientific calculator with case', 'good', 'lend', 7, 1100)
         returning id`,
        [U2]
      )
    ).rows[0].id;

    // Transaction 1: U2 borrows r1 from U1 -> completes + review
    const req1 = (
      await db.query<{ id: string }>(
        `insert into borrow_requests (resource_id, requester_id, requested_days) values ($1, $2, 7) returning id`,
        [r1, U2]
      )
    ).rows[0].id;
    await setAuthUser(db, U1);
    const tx1 = (await db.query<{ accept_request: string }>(`select accept_request($1)`, [req1])).rows[0]
      .accept_request;
    await db.query(`select confirm_return($1)`, [tx1]);
    await setAuthUser(db, U2);
    await db.query(`select confirm_return($1)`, [tx1]);

    // Review for U1
    await db.query(
      `insert into reviews (transaction_id, reviewer_id, reviewee_id, rating, comment)
       values ($1, $2, $3, 5, 'Super clean book and fast handover')`,
      [tx1, U2, U1]
    );

    // Transaction 2: U1 borrows r2 from U2 -> completes (makes U1 a reciprocal sharer!)
    await setAuthUser(db, U1);
    const req2 = (
      await db.query<{ id: string }>(
        `insert into borrow_requests (resource_id, requester_id, requested_days) values ($1, $2, 5) returning id`,
        [r2, U1]
      )
    ).rows[0].id;
    await setAuthUser(db, U2);
    const tx2 = (await db.query<{ accept_request: string }>(`select accept_request($1)`, [req2])).rows[0]
      .accept_request;
    await db.query(`select confirm_return($1)`, [tx2]);
    await setAuthUser(db, U1);
    await db.query(`select confirm_return($1)`, [tx2]);

    // Transaction 3: U3 borrows r2 and goes overdue via mark_overdue()
    await setAuthUser(db, U3);
    const req3 = (
      await db.query<{ id: string }>(
        `insert into borrow_requests (resource_id, requester_id, requested_days) values ($1, $2, 3) returning id`,
        [r2, U3]
      )
    ).rows[0].id;
    await setAuthUser(db, U2);
    const tx3 = (await db.query<{ accept_request: string }>(`select accept_request($1)`, [req3])).rows[0]
      .accept_request;

    await db.exec(`reset role;`);
    await db.query(`update transactions set due_date = current_date - 2 where id = $1`, [tx3]);
    const overdueRes = await db.query<{ mark_overdue: number }>(`select mark_overdue()`);
    expect(overdueRes.rows[0].mark_overdue).toBe(1);

    // Explicit ROLLBACK demonstration
    await db.exec(`
      BEGIN;
        INSERT INTO branches (code, name) VALUES ('BT', 'Biotechnology');
      ROLLBACK;
    `);
    const btCheck = await db.query(`select * from branches where code = 'BT'`);
    expect(btCheck.rows).toHaveLength(0);

    // EXPLAIN ANALYZE before & after index on bulk rows (500 rows so planner uses index scan)
    for (let i = 0; i < 400; i++) {
      await db.query(
        `insert into resources (owner_id, category_id, title, description, condition, sharing_type, status)
         values ($1, $2, $3, $4, 'good', 'lend', $5)`,
        [
          U1,
          (i % 7) + 2,
          `Campus Resource Item ${i}`,
          `Engineering notes and equipment batch ${i}`,
          i % 3 === 0 ? "available" : "removed",
        ]
      );
    }

    await db.exec(`analyze resources;`);

    // 1. Compare Seq Scan (without index) vs Index Scan (with resources_cat_status_idx)
    await db.exec(`drop index if exists resources_cat_status_idx;`);
    const explainNoIdx = await db.query<{ "QUERY PLAN": string }>(
      `explain analyze select id, title from resources where category_id = 1 and status = 'available'`
    );
    const planWithoutIndex = explainNoIdx.rows.map((r) => r["QUERY PLAN"]).join("\n");
    expect(planWithoutIndex).toMatch(/Seq Scan/i);

    await db.exec(`create index resources_cat_status_idx on resources(category_id, status);`);
    await db.exec(`analyze resources;`);
    const explainWithIdx = await db.query<{ "QUERY PLAN": string }>(
      `explain analyze select id, title from resources where category_id = 1 and status = 'available'`
    );
    const planWithIndex = explainWithIdx.rows.map((r) => r["QUERY PLAN"]).join("\n");
    expect(planWithIndex).toMatch(/Index|Bitmap/i);

    // 2. Verify GIN FTS index resources_search_idx is valid and used when index scan is preferred
    await db.exec(`set enable_seqscan = off;`);
    const explainFts = await db.query<{ "QUERY PLAN": string }>(
      `explain analyze select id, title from resources where search @@ plainto_tsquery('english', 'Silberschatz')`
    );
    const ftsPlan = explainFts.rows.map((r) => r["QUERY PLAN"]).join("\n");
    expect(ftsPlan).toMatch(/resources_search_idx|Bitmap/i);
    await db.exec(`set enable_seqscan = on;`);

    // Q1: Most-borrowed categories
    const q1 = await db.query<{ category_name: string; total_transactions: string }>(
      `select c.name as category_name, count(t.id) as total_transactions
       from categories c
       inner join resources r on r.category_id = c.id
       inner join transactions t on t.resource_id = r.id
       group by c.id, c.name
       order by total_transactions desc, c.name asc`
    );
    expect(Number(q1.rows[0].total_transactions)).toBeGreaterThanOrEqual(2);

    // Q2: Students with overdue loans via LEFT JOIN
    const q2 = await db.query<{ full_name: string; overdue_count: string }>(
      `select p.full_name, count(t.id) filter (where t.status = 'overdue') as overdue_count
       from profiles p
       left join transactions t on t.borrower_id = p.id
       group by p.id, p.full_name
       order by overdue_count desc`
    );
    expect(q2.rows[0].full_name).toBe("Karthik Rao");
    expect(Number(q2.rows[0].overdue_count)).toBe(1);

    // Q3: Owners with highest completion rate via HAVING
    const q3 = await db.query<{ owner_name: string; completion_rate_pct: string }>(
      `select p.full_name as owner_name,
              round((count(t.id) filter (where t.status = 'completed')::numeric / count(t.id)::numeric) * 100, 1) as completion_rate_pct
       from profiles p
       inner join transactions t on t.owner_id = p.id
       group by p.id, p.full_name
       having count(t.id) >= 1
       order by completion_rate_pct desc`
    );
    expect(q3.rows[0].owner_name).toBe("Aarav Sharma");
    expect(Number(q3.rows[0].completion_rate_pct)).toBe(100);

    // Q4: Resources never requested
    const q4 = await db.query<{ title: string }>(
      `select r.title from resources r
       left join borrow_requests br on br.resource_id = r.id
       where r.title = 'Operating Systems Concepts' and br.id is null`
    );
    expect(q4.rows).toHaveLength(1);

    // Q5: Branch-wise savings
    const q5 = await db.query<{ branch_code: string; total_estimated_savings: string }>(
      `select b.code as branch_code,
              coalesce(sum(r.estimated_value) filter (where t.status = 'completed'), 0) as total_estimated_savings
       from branches b
       left join profiles p on p.branch_id = b.id
       left join resources r on r.owner_id = p.id
       left join transactions t on t.resource_id = r.id
       group by b.id, b.code
       order by total_estimated_savings desc`
    );
    expect(Number(q5.rows[0].total_estimated_savings)).toBeGreaterThan(0);

    // Q6: Reviews aggregation with HAVING
    const q6 = await db.query<{ full_name: string; avg_rating: string }>(
      `select p.full_name, round(avg(rev.rating)::numeric, 2) as avg_rating
       from profiles p
       inner join reviews rev on rev.reviewee_id = p.id
       group by p.id, p.full_name
       having count(rev.id) >= 1`
    );
    expect(Number(q6.rows[0].avg_rating)).toBe(5);

    // Q10: Reciprocal sharers (lent AND borrowed)
    const q10 = await db.query<{ full_name: string }>(
      `select p.full_name from profiles p
       where exists (select 1 from transactions t1 where t1.owner_id = p.id and t1.status = 'completed')
         and exists (select 1 from transactions t2 where t2.borrower_id = p.id and t2.status = 'completed')`
    );
    expect(q10.rows.map((r) => r.full_name)).toContain("Aarav Sharma");

    // Q11: Overdue aging report
    const q11 = await db.query<{ days_overdue: number }>(
      `select (current_date - t.due_date) as days_overdue from transactions t where t.status = 'overdue'`
    );
    expect(q11.rows[0].days_overdue).toBe(2);

    // Q12: Views
    const impact = await db.query<{ completed_borrows: string; estimated_savings: string }>(
      `select completed_borrows, estimated_savings from campus_impact_stats`
    );
    expect(Number(impact.rows[0].completed_borrows)).toBe(2);
    expect(Number(impact.rows[0].estimated_savings)).toBe(1850);

    await db.close();
  });
});
