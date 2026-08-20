import { describeCharge } from "./charges.ts";
import { todayInTimeZone, formatBrDate } from "./dates.ts";
import { formatBrl } from "./money.ts";
import { isValidBrPhone } from "./phone.ts";
import type { Store } from "./store.ts";
import { renderChargeMessage, templateParameters } from "./templates.ts";
import type { Charge, Client, SendKind } from "./types.ts";
import type { WhatsAppClient } from "./whatsapp.ts";

export function buildChargeVars(client: Client, charge: Charge) {
  return {
    nome: client.name,
    valor: formatBrl(charge.amountCents),
    vencimento: formatBrDate(charge.dueDate),
    descricao: charge.description,
    link: charge.invoiceUrl,
  };
}

export async function sendChargeMessage(
  store: Store,
  whatsapp: WhatsAppClient,
  chargeId: string,
  kind: SendKind,
  timeZone: string,
) {
  const charge = store.getCharge(chargeId);
  if (!charge) throw new Error("Cobrança não encontrada.");
  if (charge.status !== "pendente") throw new Error("Só é possível cobrar cobranças pendentes.");

  const client = store.getClient(charge.clientId);
  if (!client) throw new Error("Cliente da cobrança não encontrado.");
  if (!isValidBrPhone(client.phone)) {
    throw new Error("Cliente sem celular válido no Asaas.");
  }

  const settings = store.settings();
  const vars = buildChargeVars(client, charge);
  const preview = renderChargeMessage(settings.messageText, vars);

  try {
    if (whatsapp.configured) {
      await whatsapp.sendTemplate(
        client.phone,
        settings.templateName,
        settings.templateLanguage,
        templateParameters(vars),
      );
    }

    const log = store.addLog({
      chargeId: charge.id,
      clientId: client.id,
      kind,
      preview,
      status: whatsapp.configured ? "enviado" : "simulado",
    });

    return {
      log,
      preview,
      simulated: !whatsapp.configured,
      ...describeCharge(charge, todayInTimeZone(timeZone)),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao enviar.";
    store.addLog({
      chargeId: charge.id,
      clientId: client.id,
      kind,
      preview,
      status: "falhou",
      error: message,
    });
    throw error;
  }
}
