import { describe, expect, it } from "vitest";
import {
  createTestPgDatabase,
  seedVerifiedStudent,
  setAuthUser,
} from "./helpers/pg-test-db";

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
const CAROL = "33333333-3333-3333-3333-333333333333";

describe("Milestone 2 & 6 & 9: PostgreSQL Schema, RPCs, Triggers, and RLS", () => {
  it("applies all migrations, seeds reference data, and triggers profile creation on email confirmation", async () => {
    const db = await createTestPgDatabase();

    const branches = await db.query<{ code: string }>(`select code from branches order by id`);
    expect(branches.rows.map((r) => r.code)).toContain("CSE");

    const cats = await db.query<{ slug: string }>(`select slug from categories order by id`);
    expect(cats.rows).toHaveLength(8);

    await seedVerifiedStudent(db, {
      id: ALICE,
      fullName: "Alice Rao",
      email: "alice@example.com",
      srn: "SNPSU23CS001",
      contact: "+919800000011",
    });

    const profile = await db.query<{ full_name: string; role: string }>(
      `select full_name, role from profiles where id = $1`,
      [ALICE]
    );
    expect(profile.rows[0]).toEqual({ full_name: "Alice Rao", role: "student" });

    const priv = await db.query<{ srn: string; contact_number: string }>(
      `select srn, contact_number from student_private where student_id = $1`,
      [ALICE]
    );
    expect(priv.rows[0]).toEqual({ srn: "SNPSU23CS001", contact_number: "+919800000011" });
    await db.close();
  });

  it("blocks own-resource requests, handles double-accept race, and completes only after both confirm return", async () => {
    const db = await createTestPgDatabase();
    await seedVerifiedStudent(db, {
      id: ALICE,
      fullName: "Alice Rao",
      email: "alice@example.com",
      srn: "SNPSU23CS001",
      contact: "+919800000011",
    });
    await seedVerifiedStudent(db, {
      id: BOB,
      fullName: "Bob Verma",
      email: "bob@example.com",
      srn: "SNPSU23CS002",
      contact: "+919800000022",
    });
    await seedVerifiedStudent(db, {
      id: CAROL,
      fullName: "Carol Iyer",
      email: "carol@example.com",
      srn: "SNPSU23EC003",
      contact: "+919800000033",
    });

    await setAuthUser(db, ALICE);
    const resInsert = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type, max_loan_days, estimated_value)
       values ($1, 1, 'DBMS Textbook', 'Silberschatz 7th edition', 'like_new', 'lend', 10, 650)
       returning id`,
      [ALICE]
    );
    const resourceId = resInsert.rows[0].id;

    // 1. Guard trigger prevents requesting own resource
    await expect(
      db.query(
        `insert into borrow_requests (resource_id, requester_id, requested_days) values ($1, $2, 5)`,
        [resourceId, ALICE]
      )
    ).rejects.toThrow(/own resource/i);

    // 2. Bob and Carol both send pending requests
    await setAuthUser(db, BOB);
    const bobReq = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, message, requested_days)
       values ($1, $2, 'Need for DBMS lab prep', 7) returning id`,
      [resourceId, BOB]
    );

    await setAuthUser(db, CAROL);
    const carolReq = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, message, requested_days)
       values ($1, $2, 'Need for unit test', 5) returning id`,
      [resourceId, CAROL]
    );

    // 3. Alice accepts Bob's request -> creates 1 transaction, auto-rejects Carol's, marks resource on_loan
    await setAuthUser(db, ALICE);
    const txRes = await db.query<{ accept_request: string }>(
      `select accept_request($1)`,
      [bobReq.rows[0].id]
    );
    const txId = txRes.rows[0].accept_request;
    expect(txId).toBeTruthy();

    // 4. Attempting to accept Carol's auto-rejected request fails
    await expect(
      db.query(`select accept_request($1)`, [carolReq.rows[0].id])
    ).rejects.toThrow(/pending/i);

    // 5. Mutual contact reveal stays null until BOTH consent
    const contactBefore = await db.query<{ other_contact_number: string | null }>(
      `select other_contact_number from reveal_contact($1)`,
      [txId]
    );
    expect(contactBefore.rows[0].other_contact_number).toBeNull();

    await db.query(`insert into contact_consents (transaction_id, user_id) values ($1, $2)`, [txId, ALICE]);
    await setAuthUser(db, BOB);
    await db.query(`insert into contact_consents (transaction_id, user_id) values ($1, $2)`, [txId, BOB]);

    const contactAfter = await db.query<{ other_contact_number: string | null }>(
      `select other_contact_number from reveal_contact($1)`,
      [txId]
    );
    expect(contactAfter.rows[0].other_contact_number).toBe("+919800000011");

    // 6. Both-party return confirmation (Bob confirms -> return_pending; duplicate ignored; Alice confirms -> completed)
    const s1 = await db.query<{ confirm_return: string }>(`select confirm_return($1)`, [txId]);
    expect(s1.rows[0].confirm_return).toBe("return_pending");

    const sDup = await db.query<{ confirm_return: string }>(`select confirm_return($1)`, [txId]);
    expect(sDup.rows[0].confirm_return).toBe("return_pending");

    await setAuthUser(db, ALICE);
    const s2 = await db.query<{ confirm_return: string }>(`select confirm_return($1)`, [txId]);
    expect(s2.rows[0].confirm_return).toBe("completed");

    const resAfter = await db.query<{ status: string }>(
      `select status from resources where id = $1`,
      [resourceId]
    );
    expect(resAfter.rows[0].status).toBe("available");

    // 7. Live stats view reflects completed borrow + estimated savings
    await db.exec(`reset role;`);
    const stats = await db.query<{ completed_borrows: string; estimated_savings: string }>(
      `select completed_borrows, estimated_savings from campus_impact_stats`
    );
    expect(Number(stats.rows[0].completed_borrows)).toBe(1);
    expect(Number(stats.rows[0].estimated_savings)).toBe(650);

    await db.close();
  });

  it("enforces RLS isolation: user A cannot read user B's SRN/contact or update B's listing", async () => {
    const db = await createTestPgDatabase();
    await seedVerifiedStudent(db, {
      id: ALICE,
      fullName: "Alice Rao",
      email: "alice@example.com",
      srn: "SNPSU23CS001",
      contact: "+919800000011",
    });
    await seedVerifiedStudent(db, {
      id: BOB,
      fullName: "Bob Verma",
      email: "bob@example.com",
      srn: "SNPSU23CS002",
      contact: "+919800000022",
    });

    await setAuthUser(db, BOB);
    const bobRes = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type)
       values ($1, 3, 'Casio fx-991EX', 'Scientific calculator', 'good', 'lend') returning id`,
      [BOB]
    );

    // Switch to Alice
    await setAuthUser(db, ALICE);

    // Alice CAN read her own student_private row
    const alicesPrivate = await db.query<{ srn: string }>(
      `select srn from student_private where student_id = $1`,
      [ALICE]
    );
    expect(alicesPrivate.rows).toHaveLength(1);
    expect(alicesPrivate.rows[0].srn).toBe("SNPSU23CS001");

    // Alice cannot see Bob's student_private row
    const bobsPrivate = await db.query(
      `select * from student_private where student_id = $1`,
      [BOB]
    );
    expect(bobsPrivate.rows).toHaveLength(0);

    // Alice cannot see Bob's raw profiles row (with personal_email)
    const bobsProfile = await db.query(`select * from profiles where id = $1`, [BOB]);
    expect(bobsProfile.rows).toHaveLength(0);

    // Alice CAN see Bob's safe public_profiles row (no SRN/email/phone)
    const bobsPublic = await db.query<{ full_name: string }>(
      `select full_name from public_profiles where id = $1`,
      [BOB]
    );
    expect(bobsPublic.rows[0].full_name).toBe("Bob Verma");

    // Alice cannot update Bob's listing (0 rows affected under RLS)
    const upd = await db.query(
      `update resources set title = 'Hacked Title' where id = $1 returning id`,
      [bobRes.rows[0].id]
    );
    expect(upd.rows).toHaveLength(0);

    // Direct UPDATE on transactions is revoked
    await expect(
      db.query(`update transactions set status = 'completed'`)
    ).rejects.toThrow(/permission denied/i);

    // Anon cannot read student_private at all
    await db.exec(`reset role; set role anon;`);
    await expect(db.query(`select * from student_private`)).rejects.toThrow(/permission denied/i);

    await db.close();
  });
});
