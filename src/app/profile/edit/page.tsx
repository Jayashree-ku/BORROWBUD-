import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getBranches } from "@/lib/queries/lookups";
import { getNavbarUser } from "@/lib/queries/public";
import { ProfileEditForm } from "@/components/profile/profile-edit-form";

export const dynamic = "force-dynamic";

export default async function EditProfilePage() {
  const [{ userId, profile }, branches, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getBranches(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();
  const { data: priv } = await supabase
    .from("student_private")
    .select("contact_number")
    .eq("student_id", userId)
    .maybeSingle();

  if (!priv) redirect("/complete-profile");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <ProfileEditForm
          userId={userId}
          branches={branches}
          initial={{
            fullName: profile.full_name,
            collegeEmail: profile.college_email ?? "",
            branchId: profile.branch_id,
            academicYear: profile.academic_year,
            section: profile.section,
            classNumber: profile.class_number,
            contactNumber: priv.contact_number,
            avatarUrl: profile.avatar_url,
          }}
        />
      </main>
      <Footer />
    </div>
  );
}
