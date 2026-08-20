export type ChargeStatus = "pendente" | "pago" | "cancelado";
export type SendKind = "antes" | "vencimento" | "atraso" | "manual";
export type SendStatus = "enviado" | "falhou" | "simulado" | "ignorado";

export interface Client {
  id: string;
  asaasCustomerId?: string;
  name: string;
  phone: string;
  notes: string;
  createdAt: string;
}

export interface Charge {
  id: string;
  asaasPaymentId?: string;
  asaasCustomerId?: string;
  clientId: string;
  amountCents: number;
  dueDate: string;
  description: string;
  invoiceUrl: string;
  billingType: string;
  status: ChargeStatus;
  paidAt?: string;
  createdAt: string;
}

export interface MessageLog {
  id: string;
  chargeId: string;
  clientId: string;
  kind: SendKind;
  preview: string;
  status: SendStatus;
  error?: string;
  createdAt: string;
}

export interface Settings {
  templateName: string;
  templateLanguage: string;
  remindBeforeDays: number;
  overdueEveryDays: number;
  autoSendEnabled: boolean;
  messageText: string;
}

export interface StoreData {
  clients: Client[];
  charges: Charge[];
  logs: MessageLog[];
  settings: Settings;
}

export const DEFAULT_MESSAGE_TEXT = `Olá {{nome}}!

Sua cobrança no valor de R$ {{valor}} vence em {{vencimento}}.
{{descricao}}

Pague pelo link:
{{link}}

Se já pagou, ignore esta mensagem.`;
