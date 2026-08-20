import { resolve } from "node:path";

export interface AppConfig {
  port: number;
  dashboardToken: string;
  dataFile: string;
  timeZone: string;
  whatsappToken: string;
  phoneNumberId: string;
  graphVersion: string;
  webhookVerifyToken: string;
  asaasApiKey: string;
  asaasBaseUrl: string;
  asaasWebhookToken: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const sandbox = env.ASAAS_ENV !== "production";
  return {
    port: Number(env.PORT || 3000),
    dashboardToken: env.DASHBOARD_TOKEN || "troque-esta-senha",
    dataFile: resolve(env.DATA_FILE || "data/store.json"),
    timeZone: env.TZ || "America/Sao_Paulo",
    whatsappToken: env.WHATSAPP_TOKEN || "",
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || "",
    graphVersion: env.WHATSAPP_GRAPH_VERSION || "v21.0",
    webhookVerifyToken: env.WEBHOOK_VERIFY_TOKEN || "troque-este-token-do-webhook",
    asaasApiKey: env.ASAAS_API_KEY || "",
    asaasBaseUrl: env.ASAAS_BASE_URL || (sandbox ? "https://api-sandbox.asaas.com" : "https://api.asaas.com"),
    asaasWebhookToken: env.ASAAS_WEBHOOK_TOKEN || "",
  };
}

export function isWhatsAppConfigured(config: AppConfig): boolean {
  return Boolean(config.whatsappToken && config.phoneNumberId);
}

export function isAsaasConfigured(config: AppConfig): boolean {
  return Boolean(config.asaasApiKey);
}
