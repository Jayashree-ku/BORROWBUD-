import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { NotificationsClient } from "@/components/notifications/notifications-client";
import { createWhatsAppProvider } from "@/lib/alerts/whatsapp-provider";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const [{ userId }, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();
  const [{ data }, { data: pref }] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("notification_preferences")
      .select(
        "in_app_alerts_enabled, in_app_alerts_updated_at, whatsapp_opt_in, whatsapp_consent_updated_at"
      )
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <NotificationsClient
          userId={userId}
          initialItems={data ?? []}
          initialPreferences={{
            inAppAlertsEnabled: pref?.in_app_alerts_enabled ?? true,
            inAppAlertsUpdatedAt: pref?.in_app_alerts_updated_at ?? null,
            whatsappOptIn: pref?.whatsapp_opt_in ?? false,
            whatsappConsentUpdatedAt: pref?.whatsapp_consent_updated_at ?? null,
            whatsappProviderEnabled: createWhatsAppProvider().isConfigured(),
          }}
        />
      </main>
      <Footer />
    </div>
  );
}
