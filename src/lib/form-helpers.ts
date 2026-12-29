/**
 * Converts a non-negative INR string (e.g. "499", "499.5", "499.50") to integer paise
 * using exact integer arithmetic (no floating-point multiplication).
 */
export function parseInrToPaise(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;
  const rupees = Number.parseInt(match[1] ?? "0", 10);
  const paiseStr = (match[2] ?? "").padEnd(2, "0");
  const paise = Number.parseInt(paiseStr, 10);
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) return null;
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Converts a human-readable name into a lowercase hyphenated URL slug.
 */
export function toUrlSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
