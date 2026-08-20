export function parseBrl(input: string | number): number {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) {
      throw new Error("Valor inválido.");
    }
    return Math.round(input * 100);
  }

  const raw = String(input ?? "").trim();
  if (!raw) {
    throw new Error("Informe o valor.");
  }

  const normalized = raw
    .replace(/R\$\s?/gi, "")
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Valor inválido.");
  }

  return Math.round(amount * 100);
}

export function formatBrl(cents: number): string {
  if (!Number.isFinite(cents)) {
    throw new Error("Valor inválido.");
  }

  return (cents / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatBrlCurrency(cents: number): string {
  return `R$ ${formatBrl(cents)}`;
}
