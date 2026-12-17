/**
 * Server-only official WhatsApp Business Cloud API provider interface.
 * WhatsApp is ONLY used for one-way campus alert notifications linking back to BORROWBUD.
 * Delivery remains disabled until WHATSAPP_ENABLED=true, credentials, and an approved
 * template are configured in server environment variables.
 */

export interface WhatsAppTemplatePayload {
  toPhone: string;
  templateName: string;
  languageCode: string;
  bodyParams: string[];
  /** Relative BORROWBUD path appended to the template CTA URL button, e.g. "requests/<uuid>" */
  buttonUrlSuffix?: string;
  /** Optional Quick Reply button payloads in index order (e.g. INTERESTED:<id>, NOT_INTERESTED:<id>) */
  quickReplyPayloads?: string[];
}

export interface WhatsAppInteractiveButtonsPayload {
  toPhone: string;
  bodyText: string;
  buttons: Array<{ id: string; title: string }>;
}

export interface WhatsAppSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  retryable?: boolean;
}

export interface WhatsAppProvider {
  isBaseConfigured(): boolean;
  isConfigured(): boolean;
  getTemplateConfig(): { name: string; languageCode: string };
  sendTemplateMessage(payload: WhatsAppTemplatePayload): Promise<WhatsAppSendResult>;
  sendInteractiveButtons(payload: WhatsAppInteractiveButtonsPayload): Promise<WhatsAppSendResult>;
}

function normalizeE164Digits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  // Default Indian country code if a 10-digit local number was stored
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export class WhatsAppCloudProvider implements WhatsAppProvider {
  private readonly enabled: boolean;
  private readonly phoneNumberId: string;
  private readonly accessToken: string;
  private readonly templateName: string;
  private readonly languageCode: string;

  constructor(config?: {
    enabled?: boolean;
    phoneNumberId?: string;
    accessToken?: string;
    templateName?: string;
    languageCode?: string;
  }) {
    if (typeof window !== "undefined") {
      throw new Error("WhatsAppCloudProvider must only be instantiated on the server.");
    }
    this.enabled = config?.enabled ?? process.env.WHATSAPP_ENABLED === "true";
    this.phoneNumberId = (config?.phoneNumberId ?? process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim();
    this.accessToken = (config?.accessToken ?? process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
    this.templateName = (config?.templateName ?? process.env.WHATSAPP_ALERT_TEMPLATE_NAME ?? "").trim();
    this.languageCode = (config?.languageCode ?? process.env.WHATSAPP_ALERT_TEMPLATE_LANG ?? "en").trim();
  }

  isBaseConfigured(): boolean {
    return Boolean(this.enabled && this.phoneNumberId && this.accessToken);
  }

  isConfigured(): boolean {
    if (!this.isBaseConfigured() || !this.templateName) {
      return false;
    }
    // Skip pending initial broadcast template while it is IN REVIEW unless explicitly activated
    if (
      this.templateName === "borrow_request_alert" &&
      process.env.WHATSAPP_BROADCAST_TEMPLATE_ACTIVE !== "true"
    ) {
      return false;
    }
    return true;
  }

  getTemplateConfig(): { name: string; languageCode: string } {
    return { name: this.templateName, languageCode: this.languageCode };
  }

  async sendTemplateMessage(payload: WhatsAppTemplatePayload): Promise<WhatsAppSendResult> {
    if (!this.isBaseConfigured()) {
      return {
        ok: false,
        error: "WhatsApp provider disabled: base credentials not configured.",
        retryable: false,
      };
    }

    const templateName = (payload.templateName || this.templateName).trim();
    const languageCode = (payload.languageCode || this.languageCode || "en").trim();
    if (!templateName || !languageCode) {
      return {
        ok: false,
        error: "WhatsApp template name or language not configured.",
        retryable: false,
      };
    }

    if (
      templateName === "borrow_request_alert" &&
      process.env.WHATSAPP_BROADCAST_TEMPLATE_ACTIVE !== "true"
    ) {
      return {
        ok: false,
        error: "Broadcast template borrow_request_alert is pending Meta approval.",
        retryable: false,
      };
    }

    const to = normalizeE164Digits(payload.toPhone);
    if (to.length < 10) {
      return { ok: false, error: "Invalid recipient phone number format.", retryable: false };
    }

    const components: Array<Record<string, unknown>> = [];

    if (payload.bodyParams.length > 0) {
      components.push({
        type: "body",
        parameters: payload.bodyParams.map((text) => ({ type: "text", text })),
      });
    }

    if (payload.buttonUrlSuffix) {
      components.push({
        type: "button",
        sub_type: "url",
        index: "0",
        parameters: [{ type: "text", text: payload.buttonUrlSuffix.replace(/^\/+/, "") }],
      });
    }

    if (payload.quickReplyPayloads?.length) {
      const startIndex = payload.buttonUrlSuffix ? 1 : 0;
      payload.quickReplyPayloads.forEach((btnPayload, i) => {
        components.push({
          type: "button",
          sub_type: "quick_reply",
          index: String(startIndex + i),
          parameters: [{ type: "payload", payload: btnPayload }],
        });
      });
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(this.phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to,
            type: "template",
            template: {
              name: templateName,
              language: { code: languageCode },
              ...(components.length > 0 ? { components } : {}),
            },
          }),
        }
      );

      const json = (await res.json().catch(() => null)) as
        | { messages?: Array<{ id?: string }>; error?: { message?: string } }
        | null;

      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        return {
          ok: false,
          error: json?.error?.message || `WhatsApp Cloud API error (${res.status})`,
          retryable,
        };
      }

      return {
        ok: true,
        messageId: json?.messages?.[0]?.id,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "WhatsApp Cloud API network error",
        retryable: true,
      };
    }
  }

  async sendInteractiveButtons(payload: WhatsAppInteractiveButtonsPayload): Promise<WhatsAppSendResult> {
    if (!this.isBaseConfigured()) {
      return {
        ok: false,
        error: "WhatsApp provider disabled: base credentials not configured.",
        retryable: false,
      };
    }

    const to = normalizeE164Digits(payload.toPhone);
    if (to.length < 10) {
      return { ok: false, error: "Invalid recipient phone number format.", retryable: false };
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(this.phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to,
            type: "interactive",
            interactive: {
              type: "button",
              body: { text: payload.bodyText },
              action: {
                buttons: payload.buttons.slice(0, 3).map((b) => ({
                  type: "reply",
                  reply: { id: b.id, title: b.title.slice(0, 20) },
                })),
              },
            },
          }),
        }
      );

      const json = (await res.json().catch(() => null)) as
        | { messages?: Array<{ id?: string }>; error?: { message?: string } }
        | null;

      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        return {
          ok: false,
          error: json?.error?.message || `WhatsApp Cloud API error (${res.status})`,
          retryable,
        };
      }

      return { ok: true, messageId: json?.messages?.[0]?.id };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "WhatsApp Cloud API network error",
        retryable: true,
      };
    }
  }
}

export function createWhatsAppProvider(): WhatsAppProvider {
  return new WhatsAppCloudProvider();
}
