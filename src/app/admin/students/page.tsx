import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminStudentsClient } from "@/components/admin/admin-students-client";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const [, navUser] = await Promise.all([requireAdmin(), getNavbarUser()]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("profiles")
    .select(
      `
      id, full_name, personal_email, academic_year, section, role, status, identity_verified, created_at,
      branches(code),
      student_private(srn)
      `
    )
    .order("created_at", { ascending: false })
    .limit(100);

  const students = (data ?? []).map((s) => {
    const branch = Array.isArray(s.branches) ? s.branches[0] : s.branches;
    const priv = Array.isArray(s.student_private) ? s.student_private[0] : s.student_private;
    return {
      id: s.id,
      fullName: s.full_name,
      personalEmail: s.personal_email,
      srn: priv?.srn ?? "—",
      branchCode: branch?.code ?? "—",
      academicYear: s.academic_year,
      section: s.section,
      role: s.role,
      status: s.status,
      identityVerified: s.identity_verified,
    };
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Student Directory &amp; Status</h1>
        <AdminNav />
        <AdminStudentsClient initialStudents={students} />
      </main>
      <Footer />
    </div>
  );
}
