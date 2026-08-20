import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { AsaasClient, AsaasCustomer, AsaasPayment } from "../src/asaas.ts";
import { runDailyCycle } from "../src/scheduler.ts";
import { createStore } from "../src/store.ts";
import { syncFromAsaas } from "../src/sync.ts";
import type { WhatsAppClient } from "../src/whatsapp.ts";

function mockAsaas(payments: AsaasPayment[], customers: AsaasCustomer[]): AsaasClient {
  return {
    configured: true,
    async listPayments(params) {
      return payments.filter((payment) => {
        if (params.status && payment.status !== params.status) return false;
        const from = params["dueDate[ge]"];
        const to = params["dueDate[le]"];
        if (from && payment.dueDate < String(from)) return false;
        if (to && payment.dueDate > String(to)) return false;
        return true;
      });
    },
    async getCustomer(id) {
      const customer = customers.find((item) => item.id === id);
      if (!customer) throw new Error("Cliente Asaas não encontrado.");
      return customer;
    },
    async getPayment(id) {
      const payment = payments.find((item) => item.id === id);
      if (!payment) throw new Error("Cobrança Asaas não encontrada.");
      return payment;
    },
  };
}

describe("sincronização Asaas", () => {
  it("importa quem está para vencer e dispara no WhatsApp", async () => {
    const store = createStore(join(mkdtempSync(join(tmpdir(), "asaas-sync-")), "store.json"));
    store.updateSettings({ remindBeforeDays: 3, overdueEveryDays: 3, autoSendEnabled: true });

    const asaas = mockAsaas(
      [
        {
          id: "pay_vence",
          customer: "cus_ana",
          value: 39.9,
          dueDate: "2026-08-23",
          status: "PENDING",
          invoiceUrl: "https://www.asaas.com/i/vence",
          billingType: "PIX",
          description: "Mensalidade",
        },
        {
          id: "pay_atraso",
          customer: "cus_bruno",
          value: 80,
          dueDate: "2026-08-17",
          status: "OVERDUE",
          invoiceUrl: "https://www.asaas.com/i/atraso",
          billingType: "BOLETO",
        },
      ],
      [
        { id: "cus_ana", name: "Ana Souza", mobilePhone: "11999887766" },
        { id: "cus_bruno", name: "Bruno Lima", mobilePhone: "11988776655" },
      ],
    );

    const sent: string[] = [];
    const whatsapp: WhatsAppClient = {
      configured: true,
      async sendTemplate(to, _name, _language, parameters) {
        sent.push(`${to}:${parameters[0]}`);
        return { simulated: false, messageId: "wamid.1" };
      },
      async sendText() {
        return { simulated: false };
      },
    };

    const sync = await syncFromAsaas(store, asaas, "2026-08-20");
    assert.equal(sync.imported, 2);
    assert.equal(store.listCharges().length, 2);

    const cycle = await runDailyCycle({
      store,
      asaas,
      whatsapp,
      timeZone: "America/Sao_Paulo",
      sleepMs: 0,
      today: "2026-08-20",
    });

    assert.equal(cycle.sent, 2);
    assert.equal(sent.length, 2);
    assert.equal(store.listLogs().every((log) => log.status === "enviado"), true);
  });

  it("não envia para cliente sem celular no Asaas", async () => {
    const store = createStore(join(mkdtempSync(join(tmpdir(), "asaas-nophone-")), "store.json"));
    const asaas = mockAsaas(
      [
        {
          id: "pay_sem_fone",
          customer: "cus_sem",
          value: 10,
          dueDate: "2026-08-20",
          status: "PENDING",
        },
      ],
      [{ id: "cus_sem", name: "Sem Celular" }],
    );

    const result = await syncFromAsaas(store, asaas, "2026-08-20");
    assert.equal(result.skippedNoPhone, 1);
    assert.equal(store.listClients()[0].phone, "");
  });
});
