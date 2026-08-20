import cron from "node-cron";
import type { AsaasClient } from "./asaas.ts";
import { shouldAutoSend } from "./charges.ts";
import { todayInTimeZone } from "./dates.ts";
import { sendChargeMessage } from "./sender.ts";
import type { Store } from "./store.ts";
import { syncFromAsaas } from "./sync.ts";
import type { WhatsAppClient } from "./whatsapp.ts";

export interface CycleResult {
  synced: Awaited<ReturnType<typeof syncFromAsaas>> | null;
  sent: number;
  skipped: number;
  failed: number;
}

export function startScheduler(options: {
  store: Store;
  asaas: AsaasClient;
  whatsapp: WhatsAppClient;
  timeZone: string;
}) {
  const { store, asaas, whatsapp, timeZone } = options;

  cron.schedule("10 9 * * *", () => {
    runDailyCycle({ store, asaas, whatsapp, timeZone }).catch((error) => {
      console.error("Falha no ciclo automático:", error);
    });
  }, { timezone: timeZone });

  cron.schedule("0 */4 * * *", () => {
    if (!asaas.configured) return;
    syncFromAsaas(store, asaas, todayInTimeZone(timeZone)).catch((error) => {
      console.error("Falha na sincronização Asaas:", error);
    });
  }, { timezone: timeZone });
}

export async function runDailyCycle(options: {
  store: Store;
  asaas: AsaasClient;
  whatsapp: WhatsAppClient;
  timeZone: string;
  sleepMs?: number;
  today?: string;
}): Promise<CycleResult> {
  const { store, asaas, whatsapp, timeZone, sleepMs = 1200 } = options;
  const today = options.today ?? todayInTimeZone(timeZone);
  const synced = asaas.configured ? await syncFromAsaas(store, asaas, today) : null;

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const charge of store.listCharges()) {
    const decision = shouldAutoSend(charge, store.data.logs, store.settings(), today);
    if (!decision.send || !decision.kind) {
      skipped += 1;
      continue;
    }

    try {
      await sendChargeMessage(store, whatsapp, charge.id, decision.kind, timeZone);
      sent += 1;
      if (sleepMs > 0) await delay(sleepMs);
    } catch (error) {
      failed += 1;
      console.error(`Falha ao cobrar ${charge.id}:`, error);
    }
  }

  return { synced, sent, skipped, failed };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
