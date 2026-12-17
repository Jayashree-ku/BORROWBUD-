import type { SupabaseClient } from "@supabase/supabase-js";
import { createWhatsAppProvider, type WhatsAppProvider } from "./whatsapp-provider";

export const WHATSAPP_TEMPLATE_NOT_INTERESTED = "borrowbud_not_interested";
export const WHATSAPP_TEMPLATE_CONTACT_CONSENT = "borrowbud_contact_consent";
export const WHATSAPP_TEMPLATE_COORDINATION_UPDATE = "borrowbud_coordination_update";

/**
 * Sends an approved zero-placeholder English WhatsApp template to an opted-in student.
 * Respects WhatsApp opt-in, fetches contact_number server-side only, and never logs phone numbers or secrets.
 */
export async function sendOptedInStudentTemplate(options: {
  admin: SupabaseClient;
  studentId: string;
  templateName: string;
  quickReplyPayloads?: string[];
  provider?: WhatsAppProvider;
}): Promise<boolean> {
  const provider = options.provider ?? createWhatsAppProvider();
  if (!provider.isBaseConfigured()) {
    return false;
  }

  try {
    const [{ data: pref, error: prefErr }, { data: priv, error: privErr }] = await Promise.all([
      options.admin
        .from("notification_preferences")
        .select("whatsapp_opt_in, whatsapp_consent_updated_at")
        .eq("user_id", options.studentId)
        .maybeSingle(),
      options.admin
        .from("student_private")
        .select("contact_number")
        .eq("student_id", options.studentId)
        .maybeSingle(),
    ]);

    if (
      prefErr ||
      privErr ||
      !pref?.whatsapp_opt_in ||
      !pref.whatsapp_consent_updated_at ||
      !priv?.contact_number
    ) {
      return false;
    }

    const res = await provider.sendTemplateMessage({
      toPhone: priv.contact_number,
      templateName: options.templateName,
      languageCode: "en",
      bodyParams: [],
      quickReplyPayloads: options.quickReplyPayloads,
    });

    if (!res.ok) {
      console.error("[whatsapp-template] Failed to send template", {
        templateName: options.templateName,
        error: res.error ?? "Unknown error",
      });
      return false;
    }

    return true;
  } catch (err) {
    console.error("[whatsapp-template] Unexpected error sending template", {
      templateName: options.templateName,
      error: err instanceof Error ? err.message : "Unknown error",
    });
    return false;
  }
}
