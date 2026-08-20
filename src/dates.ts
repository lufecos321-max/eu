const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function todayInTimeZone(timeZone = "America/Sao_Paulo", now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function assertIsoDate(value: string): string {
  if (!DATE_RE.test(value)) {
    throw new Error("Data deve estar no formato AAAA-MM-DD.");
  }

  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new Error("Data inválida.");
  }

  return value;
}

export function formatBrDate(isoDate: string): string {
  const [year, month, day] = assertIsoDate(isoDate).split("-");
  return `${day}/${month}/${year}`;
}

export function daysUntilDue(dueDate: string, today: string): number {
  const due = utcDay(assertIsoDate(dueDate));
  const current = utcDay(assertIsoDate(today));
  return Math.round((due.getTime() - current.getTime()) / 86_400_000);
}

export function chargeLabel(days: number): "futuro" | "hoje" | "atrasado" {
  if (days > 0) return "futuro";
  if (days === 0) return "hoje";
  return "atrasado";
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = assertIsoDate(isoDate).split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const yyyy = String(utc.getUTCFullYear()).padStart(4, "0");
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function utcDay(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}
