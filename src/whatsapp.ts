import type { AppConfig } from "./config.ts";

export interface WhatsAppClient {
  configured: boolean;
  sendTemplate(to: string, name: string, language: string, parameters: string[]): Promise<WhatsAppResult>;
  sendText(to: string, body: string): Promise<WhatsAppResult>;
}

export interface WhatsAppResult {
  simulated: boolean;
  messageId?: string;
}

export function createWhatsAppClient(config: AppConfig, fetchImpl: typeof fetch = fetch): WhatsAppClient {
  const configured = Boolean(config.whatsappToken && config.phoneNumberId);

  async function request(payload: Record<string, unknown>): Promise<WhatsAppResult> {
    if (!configured) {
      return { simulated: true };
    }

    const url = `https://graph.facebook.com/${config.graphVersion}/${config.phoneNumberId}/messages`;
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.whatsappToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
    });

    const body = (await response.json()) as {
      error?: { message?: string };
      messages?: Array<{ id?: string }>;
    };

    if (!response.ok) {
      throw new Error(body.error?.message || `Falha na API do WhatsApp (${response.status}).`);
    }

    return { simulated: false, messageId: body.messages?.[0]?.id };
  }

  return {
    configured,
    sendTemplate(to, name, language, parameters) {
      return request({
        to,
        type: "template",
        template: {
          name,
          language: { code: language },
          components: [
            {
              type: "body",
              parameters: parameters.map((text) => ({ type: "text", text })),
            },
          ],
        },
      });
    },
    sendText(to, body) {
      return request({
        to,
        type: "text",
        text: { body, preview_url: true },
      });
    },
  };
}

export function incomingTextAndFrom(payload: unknown): { from: string; text: string } | null {
  const root = payload as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          messages?: Array<{ from?: string; type?: string; text?: { body?: string } }>;
        };
      }>;
    }>;
  };

  const message = root.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (!message?.from || message.type !== "text" || !message.text?.body) {
    return null;
  }

  return { from: message.from, text: message.text.body.trim() };
}

export function interpretInbound(text: string): "pago" | "sair" | "outro" {
  const normalized = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

  if (/\b(pago|pagou|ja paguei|realizado)\b/.test(normalized)) return "pago";
  if (/\b(sair|parar|stop|nao quero)\b/.test(normalized)) return "sair";
  return "outro";
}
