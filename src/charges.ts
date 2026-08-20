import { chargeLabel, daysUntilDue } from "./dates.ts";
import type { Charge, MessageLog, SendKind, Settings } from "./types.ts";

export function shouldAutoSend(
  charge: Charge,
  logs: MessageLog[],
  settings: Settings,
  today: string,
): { send: boolean; kind: SendKind | null } {
  if (!settings.autoSendEnabled || charge.status !== "pendente") {
    return { send: false, kind: null };
  }

  const chargeLogs = logs.filter((log) => log.chargeId === charge.id && log.status !== "falhou");
  if (chargeLogs.some((log) => log.createdAt.slice(0, 10) === today)) {
    return { send: false, kind: null };
  }

  const days = daysUntilDue(charge.dueDate, today);

  if (days === settings.remindBeforeDays && !hasKind(chargeLogs, "antes")) {
    return { send: true, kind: "antes" };
  }

  if (days === 0 && !hasKind(chargeLogs, "vencimento")) {
    return { send: true, kind: "vencimento" };
  }

  if (days < 0) {
    const overdueDays = Math.abs(days);
    const every = Math.max(1, settings.overdueEveryDays);
    if (overdueDays % every === 0) {
      return { send: true, kind: "atraso" };
    }
  }

  return { send: false, kind: null };
}

export function summarizeCharges(charges: Charge[], today: string) {
  const pending = charges.filter((charge) => charge.status === "pendente");
  const overdue = pending.filter((charge) => daysUntilDue(charge.dueDate, today) < 0);
  const dueToday = pending.filter((charge) => daysUntilDue(charge.dueDate, today) === 0);

  return {
    pendingCount: pending.length,
    overdueCount: overdue.length,
    dueTodayCount: dueToday.length,
    pendingCents: sumCents(pending),
    overdueCents: sumCents(overdue),
  };
}

export function describeCharge(charge: Charge, today: string) {
  const days = daysUntilDue(charge.dueDate, today);
  return { daysUntilDue: days, label: chargeLabel(days) };
}

function hasKind(logs: MessageLog[], kind: SendKind): boolean {
  return logs.some((log) => log.kind === kind);
}

function sumCents(charges: Charge[]): number {
  return charges.reduce((total, charge) => total + charge.amountCents, 0);
}
