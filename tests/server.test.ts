import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { AsaasClient } from "../src/asaas.ts";
import { loadConfig } from "../src/config.ts";
import { createServer } from "../src/server.ts";
import { createStore } from "../src/store.ts";
import type { WhatsAppClient } from "../src/whatsapp.ts";

const silentAsaas: AsaasClient = {
  configured: false,
  listPayments: async () => [],
  getCustomer: async () => {
    throw new Error("não usado");
  },
  getPayment: async () => {
    throw new Error("não usado");
  },
};

const silentWhatsApp: WhatsAppClient = {
  configured: false,
  sendTemplate: async () => ({ simulated: true }),
  sendText: async () => ({ simulated: true }),
};

describe("servidor", () => {
  it("marca cobrança como paga no webhook do Asaas", async () => {
    const store = createStore(join(mkdtempSync(join(tmpdir(), "asaas-http-")), "store.json"));
    const client = store.upsertAsaasClient({
      asaasCustomerId: "cus_1",
      name: "Ana",
      phone: "5511999999999",
      notes: "",
    });
    store.upsertAsaasCharge({
      asaasPaymentId: "pay_1",
      asaasCustomerId: "cus_1",
      clientId: client.id,
      amountCents: 3990,
      dueDate: "2026-08-22",
      description: "Plano",
      invoiceUrl: "https://www.asaas.com/i/1",
      billingType: "PIX",
      status: "pendente",
    });

    const app = createServer({
      config: { ...loadConfig({ DASHBOARD_TOKEN: "segredo" }), dashboardToken: "segredo" },
      store,
      asaas: silentAsaas,
      whatsapp: silentWhatsApp,
    });

    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;

    const webhook = await fetch(`http://127.0.0.1:${port}/webhook/asaas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "PAYMENT_RECEIVED", payment: { id: "pay_1" } }),
    });
    assert.equal(webhook.status, 200);
    assert.equal(store.getChargeByAsaasId("pay_1")?.status, "pago");

    const denied = await fetch(`http://127.0.0.1:${port}/api/overview`);
    assert.equal(denied.status, 401);

    const login = await fetch(`http://127.0.0.1:${port}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "segredo" }),
    });
    assert.equal(login.status, 200);

    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  });
});
