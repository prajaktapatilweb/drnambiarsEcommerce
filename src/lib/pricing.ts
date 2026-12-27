/**
 * Formats integer paise to INR string for display only.
 * All server arithmetic stays strictly in integer paise.
 */
export function formatPaiseToInr(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const rupees = Math.floor(Math.abs(safe) / 100);
  const remainder = Math.abs(safe) % 100;
  const sign = safe < 0 ? "-" : "";
  return `${sign}₹${rupees.toLocaleString("en-IN")}.${String(remainder).padStart(2, "0")}`;
}

export function computeEffectivePricePaise(mrpPaise: number, salePricePaise?: number | null): number {
  if (typeof salePricePaise === "number" && salePricePaise > 0 && salePricePaise < mrpPaise) {
    return salePricePaise;
  }
  return mrpPaise;
}
