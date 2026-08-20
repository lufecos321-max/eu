import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  asaasStatusToCharge,
  asaasValueToCents,
  isCanceledAsaasEvent,
  isPaidAsaasEvent,
  parseAsaasWebhook,
  paymentLink,
  pickCustomerPhone,
} from "../src/asaas.ts";

describe("Asaas", () => {
  it("converte status de cobrança", () => {
    assert.equal(asaasStatusToCharge("PENDING"), "pendente");
    assert.equal(asaasStatusToCharge("OVERDUE"), "pendente");
    assert.equal(asaasStatusToCharge("RECEIVED"), "pago");
    assert.equal(asaasStatusToCharge("CONFIRMED"), "pago");
    assert.equal(asaasStatusToCharge("REFUNDED"), "cancelado");
    assert.equal(asaasStatusToCharge("AWAITING_RISK_ANALYSIS"), "ignorar");
  });

  it("converte valor em reais para centavos", () => {
    assert.equal(asaasValueToCents(39.9), 3990);
    assert.equal(asaasValueToCents(149.9), 14990);
  });

  it("prefere o celular do cliente", () => {
    assert.equal(
      pickCustomerPhone({ id: "cus_1", name: "Ana", mobilePhone: "11999887766", phone: "1133334444" }),
      "5511999887766",
    );
    assert.equal(pickCustomerPhone({ id: "cus_2", name: "Sem fone" }), null);
  });

  it("usa o link da fatura Asaas", () => {
    assert.equal(
      paymentLink({
        id: "pay_1",
        customer: "cus_1",
        value: 10,
        dueDate: "2026-08-20",
        status: "PENDING",
        invoiceUrl: "https://www.asaas.com/i/abc",
      }),
      "https://www.asaas.com/i/abc",
    );
  });

  it("reconhece eventos de webhook", () => {
    const parsed = parseAsaasWebhook({
      event: "PAYMENT_RECEIVED",
      payment: { id: "pay_1", customer: "cus_1", value: 10, dueDate: "2026-08-20", status: "RECEIVED" },
    });
    assert.equal(parsed?.event, "PAYMENT_RECEIVED");
    assert.equal(isPaidAsaasEvent("PAYMENT_RECEIVED"), true);
    assert.equal(isPaidAsaasEvent("PAYMENT_CONFIRMED"), true);
    assert.equal(isCanceledAsaasEvent("PAYMENT_DELETED"), true);
  });
});
