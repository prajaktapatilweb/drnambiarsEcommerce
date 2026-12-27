const FORBIDDEN_ANALYTICS_KEYS = new Set([
  "productname",
  "product_name",
  "name",
  "title",
  "item_name",
  "email",
  "phone",
  "address",
]);

/**
 * Sanitizes analytics event parameters to guarantee no product names or PII
 * are ever included in analytics payloads or logs (DPDP / AGENTS.md §2.6).
 */
export function sanitizeAnalyticsPayload(
  params: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (FORBIDDEN_ANALYTICS_KEYS.has(key.toLowerCase())) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

/**
 * Checks whether the user has explicitly granted optional analytics consent.
 * Consent defaults to false (unticked) until explicitly accepted.
 */
export function hasAnalyticsConsentCookie(cookieString: string): boolean {
  const parts = cookieString.split(";");
  for (const part of parts) {
    const [rawKey, rawVal] = part.split("=");
    if (rawKey?.trim() === "dn_analytics_consent") {
      return rawVal?.trim() === "granted";
    }
  }
  return false;
}
