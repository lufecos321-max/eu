const DIGITS = /\D/g;

export function onlyDigits(value: string): string {
  return String(value ?? "").replace(DIGITS, "");
}

/**
 * Normaliza telefone brasileiro para E.164 sem '+': 5511999999999.
 * Aceita 11, 11999999999, 5511999999999, (11) 99999-9999, +55 11 99999-9999.
 */
export function normalizeBrPhone(input: string): string {
  let digits = onlyDigits(input);

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  if (digits.startsWith("0") && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1);
  }

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  throw new Error(
    "Telefone inválido. Use DDD + número, por exemplo 11999999999.",
  );
}

export function isValidBrPhone(value: string): boolean {
  try {
    const phone = normalizeBrPhone(value);
    return /^55\d{10,11}$/.test(phone);
  } catch {
    return false;
  }
}

export function formatBrPhone(value: string): string {
  const phone = normalizeBrPhone(value);
  const ddd = phone.slice(2, 4);
  const rest = phone.slice(4);

  if (rest.length === 9) {
    return `+55 (${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
  }

  return `+55 (${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
}

export function toWhatsAppTo(value: string): string {
  return normalizeBrPhone(value);
}
