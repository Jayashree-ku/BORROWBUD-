import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForms } from "@/components/auth/auth-forms";
import { getBranches } from "@/lib/queries/lookups";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const [branches, params] = await Promise.all([getBranches(), searchParams]);
  return (
    <AuthShell>
      <AuthForms
        defaultTab="login"
        branches={branches}
        bannerError={params.error}
        bannerMessage={params.message}
      />
    </AuthShell>
  );
}
