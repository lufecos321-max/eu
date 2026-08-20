import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { addDays, todayInTimeZone } from "./dates.ts";
import { DEFAULT_MESSAGE_TEXT, type Charge, type Client, type MessageLog, type Settings, type StoreData } from "./types.ts";

export function createStore(filePath: string) {
  mkdirSync(dirname(filePath), { recursive: true });
  let data = load(filePath);

  function persist() {
    const tmp = `${filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2));
    renameSync(tmp, filePath);
  }

  return {
    get data(): StoreData {
      return data;
    },
    settings(): Settings {
      return data.settings;
    },
    updateSettings(patch: Partial<Settings>): Settings {
      const clean = Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined),
      ) as Partial<Settings>;
      data.settings = { ...data.settings, ...clean };
      persist();
      return data.settings;
    },
    listClients(): Client[] {
      return [...data.clients].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    },
    getClient(id: string): Client | undefined {
      return data.clients.find((client) => client.id === id);
    },
    getClientByAsaasId(asaasCustomerId: string): Client | undefined {
      return data.clients.find((client) => client.asaasCustomerId === asaasCustomerId);
    },
    upsertAsaasClient(input: Omit<Client, "id" | "createdAt"> & { asaasCustomerId: string }): Client {
      const existing = this.getClientByAsaasId(input.asaasCustomerId);
      if (existing) {
        existing.name = input.name;
        existing.phone = input.phone;
        existing.notes = input.notes;
        persist();
        return existing;
      }

      const client: Client = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        ...input,
      };
      data.clients.push(client);
      persist();
      return client;
    },
    listCharges(): Charge[] {
      return [...data.charges].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    },
    getCharge(id: string): Charge | undefined {
      return data.charges.find((charge) => charge.id === id);
    },
    getChargeByAsaasId(asaasPaymentId: string): Charge | undefined {
      return data.charges.find((charge) => charge.asaasPaymentId === asaasPaymentId);
    },
    upsertAsaasCharge(
      input: Omit<Charge, "id" | "createdAt"> & { asaasPaymentId: string },
    ): Charge {
      const existing = this.getChargeByAsaasId(input.asaasPaymentId);
      if (existing) {
        existing.clientId = input.clientId;
        existing.asaasCustomerId = input.asaasCustomerId;
        existing.amountCents = input.amountCents;
        existing.dueDate = input.dueDate;
        existing.description = input.description;
        existing.invoiceUrl = input.invoiceUrl;
        existing.billingType = input.billingType;
        existing.status = input.status;
        if (input.paidAt) existing.paidAt = input.paidAt;
        persist();
        return existing;
      }

      const charge: Charge = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        ...input,
      };
      data.charges.push(charge);
      persist();
      return charge;
    },
    markPaid(id: string, paidAt = new Date().toISOString()): Charge {
      const charge = must(data.charges.find((item) => item.id === id), "Cobrança não encontrada.");
      charge.status = "pago";
      charge.paidAt = paidAt;
      persist();
      return charge;
    },
    markPaidByAsaasId(asaasPaymentId: string, paidAt = new Date().toISOString()): Charge | undefined {
      const charge = this.getChargeByAsaasId(asaasPaymentId);
      if (!charge) return undefined;
      return this.markPaid(charge.id, paidAt);
    },
    cancelByAsaasId(asaasPaymentId: string): Charge | undefined {
      const charge = this.getChargeByAsaasId(asaasPaymentId);
      if (!charge) return undefined;
      charge.status = "cancelado";
      persist();
      return charge;
    },
    latestPendingByPhone(phone: string): Charge | undefined {
      const client = data.clients.find((item) => item.phone === phone);
      if (!client) return undefined;
      return data.charges
        .filter((charge) => charge.clientId === client.id && charge.status === "pendente")
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    },
    optOutClientByPhone(phone: string): Client | undefined {
      const client = data.clients.find((item) => item.phone === phone);
      if (!client) return undefined;
      for (const charge of data.charges.filter((item) => item.clientId === client.id && item.status === "pendente")) {
        charge.status = "cancelado";
      }
      persist();
      return client;
    },
    listLogs(limit = 80): MessageLog[] {
      return [...data.logs]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    addLog(input: Omit<MessageLog, "id" | "createdAt">): MessageLog {
      const log: MessageLog = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        ...input,
      };
      data.logs.push(log);
      persist();
      return log;
    },
    seedDemoIfEmpty() {
      if (data.clients.length > 0 || data.charges.length > 0) return;

      const ana = this.upsertAsaasClient({
        asaasCustomerId: "cus_demo_ana",
        name: "Ana Souza",
        phone: "5511999887766",
        notes: "Cliente de exemplo — some quando sincronizar o Asaas.",
      });
      const bruno = this.upsertAsaasClient({
        asaasCustomerId: "cus_demo_bruno",
        name: "Bruno Lima",
        phone: "5511988776655",
        notes: "Cliente de exemplo — some quando sincronizar o Asaas.",
      });

      const today = todayInTimeZone();
      this.upsertAsaasCharge({
        asaasPaymentId: "pay_demo_ana",
        asaasCustomerId: ana.asaasCustomerId,
        clientId: ana.id,
        amountCents: 14990,
        dueDate: addDays(today, 3),
        description: "Mensalidade agosto",
        invoiceUrl: "https://www.asaas.com/i/exemplo-ana",
        billingType: "PIX",
        status: "pendente",
      });
      this.upsertAsaasCharge({
        asaasPaymentId: "pay_demo_bruno",
        asaasCustomerId: bruno.asaasCustomerId,
        clientId: bruno.id,
        amountCents: 3990,
        dueDate: addDays(today, -3),
        description: "Plano mensal em atraso",
        invoiceUrl: "https://www.asaas.com/i/exemplo-bruno",
        billingType: "BOLETO",
        status: "pendente",
      });
    },
  };
}

export type Store = ReturnType<typeof createStore>;

function load(filePath: string): StoreData {
  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Partial<StoreData>;
    return {
      clients: (parsed.clients ?? []).map(normalizeClient),
      charges: (parsed.charges ?? []).map(normalizeCharge),
      logs: parsed.logs ?? [],
      settings: { ...defaultSettings(), ...parsed.settings },
    };
  } catch {
    return {
      clients: [],
      charges: [],
      logs: [],
      settings: defaultSettings(),
    };
  }
}

function normalizeClient(client: Client): Client {
  return {
    ...client,
    notes: client.notes ?? "",
  };
}

function normalizeCharge(charge: Charge): Charge {
  return {
    ...charge,
    invoiceUrl: charge.invoiceUrl ?? "",
    billingType: charge.billingType ?? "",
  };
}

function defaultSettings(): Settings {
  return {
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || "lembrete_cobranca",
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "pt_BR",
    remindBeforeDays: Number(process.env.REMIND_BEFORE_DAYS || 3),
    overdueEveryDays: Number(process.env.OVERDUE_EVERY_DAYS || 3),
    autoSendEnabled: process.env.AUTO_SEND_ENABLED !== "false",
    messageText: DEFAULT_MESSAGE_TEXT,
  };
}

function must<T>(value: T | undefined, message: string): T {
  if (!value) throw new Error(message);
  return value;
}
