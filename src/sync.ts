import {
  asaasStatusToCharge,
  asaasValueToCents,
  paymentLink,
  pickCustomerPhone,
  type AsaasClient,
  type AsaasCustomer,
  type AsaasPayment,
} from "./asaas.ts";
import { addDays } from "./dates.ts";
import { isValidBrPhone } from "./phone.ts";
import type { Store } from "./store.ts";

export interface SyncResult {
  imported: number;
  updated: number;
  skippedNoPhone: number;
  paid: number;
  errors: string[];
}

export async function syncFromAsaas(
  store: Store,
  asaas: AsaasClient,
  today: string,
): Promise<SyncResult> {
  const result: SyncResult = {
    imported: 0,
    updated: 0,
    skippedNoPhone: 0,
    paid: 0,
    errors: [],
  };

  if (!asaas.configured) {
    result.errors.push("Asaas não configurado. Defina ASAAS_API_KEY.");
    return result;
  }

  const settings = store.settings();
  const until = addDays(today, Math.max(0, settings.remindBeforeDays));
  const since = addDays(today, -90);

  const payments = uniqueById([
    ...(await asaas.listPayments({ status: "PENDING", "dueDate[ge]": today, "dueDate[le]": until })),
    ...(await asaas.listPayments({ status: "OVERDUE", "dueDate[ge]": since, "dueDate[le]": today })),
  ]);

  const customers = new Map<string, AsaasCustomer>();

  for (const payment of payments) {
    try {
      const outcome = await upsertPayment(store, asaas, payment, customers);
      result[outcome] += 1;
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  for (const charge of store.listCharges().filter((item) => item.status === "pendente" && item.asaasPaymentId)) {
    if (payments.some((payment) => payment.id === charge.asaasPaymentId)) continue;
    try {
      const payment = await asaas.getPayment(charge.asaasPaymentId!);
      const outcome = await upsertPayment(store, asaas, payment, customers);
      result[outcome] += 1;
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return result;
}

export async function upsertPayment(
  store: Store,
  asaas: AsaasClient,
  payment: AsaasPayment,
  cache: Map<string, AsaasCustomer>,
): Promise<"imported" | "updated" | "skippedNoPhone" | "paid"> {
  const mappedStatus = asaasStatusToCharge(payment.status);
  if (mappedStatus === "ignorar") {
    return "updated";
  }

  if (!cache.has(payment.customer)) {
    cache.set(payment.customer, await asaas.getCustomer(payment.customer));
  }

  const customer = cache.get(payment.customer)!;
  const phone = pickCustomerPhone(customer) ?? "";
  const client = store.upsertAsaasClient({
    asaasCustomerId: customer.id,
    name: customer.name,
    phone,
    notes: phone ? "" : "Sem celular válido no Asaas — o WhatsApp não será enviado.",
  });

  const existed = Boolean(store.getChargeByAsaasId(payment.id));
  store.upsertAsaasCharge({
    asaasPaymentId: payment.id,
    asaasCustomerId: customer.id,
    clientId: client.id,
    amountCents: asaasValueToCents(payment.value),
    dueDate: payment.dueDate,
    description: payment.description || billingLabel(payment.billingType),
    invoiceUrl: paymentLink(payment),
    billingType: payment.billingType || "",
    status: mappedStatus,
    paidAt: mappedStatus === "pago" ? new Date().toISOString() : undefined,
  });

  if (mappedStatus === "pago") return "paid";
  if (!phone || !isValidBrPhone(phone)) return "skippedNoPhone";
  return existed ? "updated" : "imported";
}

function uniqueById(payments: AsaasPayment[]): AsaasPayment[] {
  const map = new Map<string, AsaasPayment>();
  for (const payment of payments) map.set(payment.id, payment);
  return [...map.values()];
}

function billingLabel(type?: string): string {
  if (type === "PIX") return "Cobrança PIX";
  if (type === "BOLETO") return "Boleto";
  if (type === "CREDIT_CARD") return "Cartão";
  return "Cobrança Asaas";
}
