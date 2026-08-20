import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { shouldAutoSend, summarizeCharges } from "../src/charges.ts";
import { addDays, daysUntilDue, formatBrDate, todayInTimeZone } from "../src/dates.ts";
import { formatBrl, parseBrl } from "../src/money.ts";
import { formatBrPhone, normalizeBrPhone } from "../src/phone.ts";
import { createStore } from "../src/store.ts";
import { renderChargeMessage, templateParameters } from "../src/templates.ts";
import { DEFAULT_MESSAGE_TEXT, type Charge, type Settings } from "../src/types.ts";
import { interpretInbound } from "../src/whatsapp.ts";

const settings: Settings = {
  templateName: "lembrete_cobranca",
  templateLanguage: "pt_BR",
  remindBeforeDays: 3,
  overdueEveryDays: 3,
  autoSendEnabled: true,
  messageText: DEFAULT_MESSAGE_TEXT,
};

function charge(overrides: Partial<Charge> = {}): Charge {
  return {
    id: "c1",
    clientId: "cli1",
    amountCents: 3990,
    dueDate: "2026-08-23",
    description: "Plano",
    invoiceUrl: "https://www.asaas.com/i/x",
    billingType: "PIX",
    status: "pendente",
    createdAt: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("regras de negócio", () => {
  it("normaliza telefone brasileiro", () => {
    assert.equal(normalizeBrPhone("(11) 99999-8888"), "5511999998888");
    assert.equal(formatBrPhone("11988887777"), "+55 (11) 98888-7777");
  });

  it("formata dinheiro", () => {
    assert.equal(parseBrl("39,90"), 3990);
    assert.equal(formatBrl(14990), "149,90");
  });

  it("calcula vencimento e soma dias", () => {
    assert.equal(daysUntilDue("2026-08-23", "2026-08-20"), 3);
    assert.equal(addDays("2026-08-20", 3), "2026-08-23");
    assert.equal(formatBrDate("2026-08-20"), "20/08/2026");
    assert.match(todayInTimeZone("America/Sao_Paulo"), /^\d{4}-\d{2}-\d{2}$/);
  });

  it("monta a mensagem com o link do Asaas", () => {
    const vars = {
      nome: "Ana",
      valor: "39,90",
      vencimento: "20/08/2026",
      descricao: "Mensalidade",
      link: "https://www.asaas.com/i/abc",
    };
    const text = renderChargeMessage(DEFAULT_MESSAGE_TEXT, vars);
    assert.match(text, /Ana/);
    assert.match(text, /https:\/\/www\.asaas\.com\/i\/abc/);
    assert.deepEqual(templateParameters(vars)[4], "https://www.asaas.com/i/abc");
  });

  it("envia 3 dias antes, no dia e a cada 3 dias de atraso", () => {
    assert.deepEqual(shouldAutoSend(charge(), [], settings, "2026-08-20"), { send: true, kind: "antes" });
    assert.deepEqual(shouldAutoSend(charge({ dueDate: "2026-08-20" }), [], settings, "2026-08-20"), {
      send: true,
      kind: "vencimento",
    });
    assert.deepEqual(shouldAutoSend(charge({ dueDate: "2026-08-17" }), [], settings, "2026-08-20"), {
      send: true,
      kind: "atraso",
    });
    assert.equal(shouldAutoSend(charge({ dueDate: "2026-08-18" }), [], settings, "2026-08-20").send, false);
  });

  it("não reenvia no mesmo dia", () => {
    const decision = shouldAutoSend(
      charge(),
      [{ id: "l1", chargeId: "c1", clientId: "cli1", kind: "antes", preview: "x", status: "enviado", createdAt: "2026-08-20T12:00:00.000Z" }],
      settings,
      "2026-08-20",
    );
    assert.equal(decision.send, false);
  });

  it("resume valores pendentes", () => {
    const summary = summarizeCharges([
      charge({ amountCents: 10000, dueDate: "2026-08-10" }),
      charge({ id: "c2", amountCents: 5000, dueDate: "2026-08-20" }),
      charge({ id: "c3", status: "pago", amountCents: 8000, dueDate: "2026-08-01" }),
    ], "2026-08-20");
    assert.equal(summary.pendingCount, 2);
    assert.equal(summary.overdueCount, 1);
    assert.equal(summary.dueTodayCount, 1);
    assert.equal(summary.pendingCents, 15000);
  });

  it("entende respostas de pago e sair", () => {
    assert.equal(interpretInbound("Já paguei"), "pago");
    assert.equal(interpretInbound("SAIR"), "sair");
    assert.equal(interpretInbound("oi"), "outro");
  });

  it("grava cliente e cobrança do Asaas sem duplicar", () => {
    const store = createStore(join(mkdtempSync(join(tmpdir(), "cobranca-")), "store.json"));
    const first = store.upsertAsaasClient({
      asaasCustomerId: "cus_1",
      name: "Ana",
      phone: "5511999999999",
      notes: "",
    });
    const second = store.upsertAsaasClient({
      asaasCustomerId: "cus_1",
      name: "Ana Souza",
      phone: "5511999999999",
      notes: "",
    });
    assert.equal(first.id, second.id);
    assert.equal(second.name, "Ana Souza");

    store.upsertAsaasCharge({
      asaasPaymentId: "pay_1",
      asaasCustomerId: "cus_1",
      clientId: first.id,
      amountCents: 3990,
      dueDate: "2026-08-22",
      description: "Plano",
      invoiceUrl: "https://www.asaas.com/i/1",
      billingType: "PIX",
      status: "pendente",
    });
    store.upsertAsaasCharge({
      asaasPaymentId: "pay_1",
      asaasCustomerId: "cus_1",
      clientId: first.id,
      amountCents: 3990,
      dueDate: "2026-08-22",
      description: "Plano",
      invoiceUrl: "https://www.asaas.com/i/1",
      billingType: "PIX",
      status: "pago",
      paidAt: "2026-08-20T12:00:00.000Z",
    });
    assert.equal(store.listCharges().length, 1);
    assert.equal(store.listCharges()[0].status, "pago");
  });
});
