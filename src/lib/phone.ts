/** Uzbekistan phone helpers (+998 XX XXX XX XX). */
export const UZ_PHONE_REGEX = /^\+998\d{9}$/;

const OPERATOR_CODES = new Set([
  "20",
  "33",
  "50",
  "55",
  "61",
  "62",
  "65",
  "66",
  "67",
  "69",
  "70",
  "71",
  "72",
  "73",
  "74",
  "75",
  "76",
  "77",
  "78",
  "79",
  "88",
  "90",
  "91",
  "93",
  "94",
  "95",
  "97",
  "98",
  "99",
]);

/** Normalises user input (spaces, dashes, missing +/998) into E.164 or returns null. */
export function normalizeUzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let national: string;
  if (digits.length === 12 && digits.startsWith("998")) national = digits.slice(3);
  else if (digits.length === 9) national = digits;
  else return null;
  if (!OPERATOR_CODES.has(national.slice(0, 2))) return null;
  return `+998${national}`;
}

export function isValidUzPhone(input: string): boolean {
  return normalizeUzPhone(input) !== null;
}

/** "+998901234567" → "+998 90 123 45 67" */
export function formatUzPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const n = normalizeUzPhone(phone);
  if (!n) return phone;
  const d = n.slice(4);
  return `+998 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
}

/** "+998901234567" → "+998 90 123 •• ••" */
export function maskUzPhone(phone: string | null | undefined): string {
  const formatted = formatUzPhone(phone);
  if (!formatted) return "";
  return formatted.replace(/\d{2} \d{2}$/, "•• ••");
}
