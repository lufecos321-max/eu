import type { AppConfig } from "./config.ts";
import { isValidBrPhone, normalizeBrPhone } from "./phone.ts";
import type { ChargeStatus } from "./types.ts";

export interface AsaasPayment {
  id: string;
  customer: string;
  value: number;
  dueDate: string;
  status: string;
  billingType?: string;
  description?: string | null;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
}

export interface AsaasCustomer {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  mobilePhone?: string | null;
}

export interface AsaasListResponse<T> {
  data?: T[];
  hasMore?: boolean;
  totalCount?: number;
}

export interface AsaasClient {
  configured: boolean;
  listPayments(params: Record<string, string | number>): Promise<AsaasPayment[]>;
  getCustomer(id: string): Promise<AsaasCustomer>;
  getPayment(id: string): Promise<AsaasPayment>;
}

const PAID_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);
const PENDING_STATUSES = new Set(["PENDING", "OVERDUE"]);
const CANCELED_STATUSES = new Set(["REFUNDED", "DELETED", "REFUND_REQUESTED"]);

export function createAsaasClient(config: AppConfig, fetchImpl: typeof fetch = fetch): AsaasClient {
  const configured = Boolean(config.asaasApiKey);

  async function request<T>(path: string, query: Record<string, string | number> = {}): Promise<T> {
    if (!configured) {
      throw new Error("Configure ASAAS_API_KEY no arquivo .env.");
    }

    const url = new URL(`/v3${path}`, config.asaasBaseUrl);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, String(value));
    }

    const response = await fetchImpl(url, {
      method: "GET",
      headers: {
        access_token: config.asaasApiKey,
        "Content-Type": "application/json",
        "User-Agent": "BotCobrancaWhatsApp/1.0",
      },
    });

    const body = (await response.json()) as T & { errors?: Array<{ description?: string }> };
    if (!response.ok) {
      throw new Error(body.errors?.[0]?.description || `Falha na API do Asaas (${response.status}).`);
    }

    return body;
  }

  async function listAll(path: string, query: Record<string, string | number>): Promise<AsaasPayment[]> {
    const items: AsaasPayment[] = [];
    let offset = 0;
    const limit = 100;

    while (true) {
      const page = await request<AsaasListResponse<AsaasPayment>>(path, { ...query, offset, limit });
      const rows = page.data ?? [];
      items.push(...rows);
      if (!page.hasMore || rows.length === 0) break;
      offset += rows.length;
    }

    return items;
  }

  return {
    configured,
    listPayments(params) {
      return listAll("/payments", params);
    },
    getCustomer(id) {
      return request<AsaasCustomer>(`/customers/${id}`);
    },
    getPayment(id) {
      return request<AsaasPayment>(`/payments/${id}`);
    },
  };
}

export function asaasStatusToCharge(status: string): ChargeStatus | "ignorar" {
  if (PENDING_STATUSES.has(status)) return "pendente";
  if (PAID_STATUSES.has(status)) return "pago";
  if (CANCELED_STATUSES.has(status)) return "cancelado";
  return "ignorar";
}

export function asaasValueToCents(value: number): number {
  return Math.round(Number(value) * 100);
}

export function pickCustomerPhone(customer: AsaasCustomer): string | null {
  for (const candidate of [customer.mobilePhone, customer.phone]) {
    if (candidate && isValidBrPhone(candidate)) {
      return normalizeBrPhone(candidate);
    }
  }
  return null;
}

export function paymentLink(payment: AsaasPayment): string {
  return payment.invoiceUrl || payment.bankSlipUrl || "";
}

export function parseAsaasWebhook(payload: unknown): { event: string; payment?: AsaasPayment } | null {
  const body = payload as { event?: string; payment?: AsaasPayment };
  if (!body?.event) return null;
  return { event: body.event, payment: body.payment };
}

export function isPaidAsaasEvent(event: string): boolean {
  return event === "PAYMENT_RECEIVED" || event === "PAYMENT_CONFIRMED" || event === "PAYMENT_RECEIVED_IN_CASH";
}

export function isCanceledAsaasEvent(event: string): boolean {
  return event === "PAYMENT_DELETED" || event === "PAYMENT_REFUNDED";
}

export function isUpsertAsaasEvent(event: string): boolean {
  return (
    event === "PAYMENT_CREATED" ||
    event === "PAYMENT_UPDATED" ||
    event === "PAYMENT_OVERDUE" ||
    isPaidAsaasEvent(event)
  );
}
