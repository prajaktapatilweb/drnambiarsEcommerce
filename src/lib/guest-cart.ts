export const GUEST_CART_STORAGE_KEY = "dn_guest_cart_v1";
export const GUEST_CART_MAX_LINE_QTY = 10;
export const GUEST_CART_MAX_ITEMS = 25;

export interface GuestCartItem {
  productId: string;
  variantId: string;
  qty: number;
  label?: string;
}

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function readGuestCart(): GuestCartItem[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(GUEST_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid: GuestCartItem[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "object" || entry === null) continue;
      const item = entry as Record<string, unknown>;
      const productId = typeof item.productId === "string" ? item.productId.trim() : "";
      const variantId = typeof item.variantId === "string" ? item.variantId.trim() : "";
      const qty = typeof item.qty === "number" ? Math.trunc(item.qty) : 0;
      const label = typeof item.label === "string" ? item.label.slice(0, 120) : undefined;
      if (
        OBJECT_ID_REGEX.test(productId) &&
        OBJECT_ID_REGEX.test(variantId) &&
        qty >= 1 &&
        qty <= GUEST_CART_MAX_LINE_QTY
      ) {
        valid.push(label ? { productId, variantId, qty, label } : { productId, variantId, qty });
      }
      if (valid.length >= GUEST_CART_MAX_ITEMS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

export function writeGuestCart(items: GuestCartItem[]): void {
  if (!isBrowser()) return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      GUEST_CART_STORAGE_KEY,
      JSON.stringify(items.slice(0, GUEST_CART_MAX_ITEMS))
    );
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

export function addItemToGuestCart(item: GuestCartItem): {
  items: GuestCartItem[];
  capped: boolean;
  limitReached: boolean;
} {
  const current = readGuestCart();
  const idx = current.findIndex(
    (entry) =>
      entry.productId === item.productId && entry.variantId === item.variantId
  );

  let capped = false;
  if (idx >= 0) {
    const combined = current[idx]!.qty + Math.max(1, Math.trunc(item.qty));
    if (combined > GUEST_CART_MAX_LINE_QTY) {
      capped = true;
    }
    current[idx]!.qty = Math.min(GUEST_CART_MAX_LINE_QTY, combined);
    if (item.label) {
      current[idx]!.label = item.label.slice(0, 120);
    }
  } else {
    if (current.length >= GUEST_CART_MAX_ITEMS) {
      return { items: current, capped: false, limitReached: true };
    }
    const qty = Math.min(GUEST_CART_MAX_LINE_QTY, Math.max(1, Math.trunc(item.qty)));
    capped = qty < item.qty;
    current.push({
      productId: item.productId,
      variantId: item.variantId,
      qty,
      ...(item.label ? { label: item.label.slice(0, 120) } : {}),
    });
  }

  writeGuestCart(current);
  return { items: current, capped, limitReached: false };
}

export function clearGuestCart(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
  } catch {
    // Ignore errors.
  }
}

/**
 * Merges any pending guest cart items from localStorage into the signed-in user's
 * MongoDB cart via POST /api/cart/merge, then clears localStorage on success.
 */
export async function mergeGuestCartIntoAccount(): Promise<{
  mergedCount: number;
  notices: string[];
}> {
  const items = readGuestCart();
  if (items.length === 0) {
    return { mergedCount: 0, notices: [] };
  }

  try {
    const res = await fetch("/api/cart/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map(({ productId, variantId, qty }) => ({
          productId,
          variantId,
          qty,
        })),
      }),
    });

    if (!res.ok) {
      return { mergedCount: 0, notices: [] };
    }

    const json = (await res.json()) as {
      mergedCount?: number;
      notices?: string[];
    };
    clearGuestCart();
    return {
      mergedCount: json.mergedCount ?? 0,
      notices: Array.isArray(json.notices) ? json.notices : [],
    };
  } catch {
    return { mergedCount: 0, notices: [] };
  }
}
