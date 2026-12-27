import { getValkeyClient } from "./valkey";

export const CACHE_KEYS = {
  categoriesAll: "catalog:categories:all",
  productsListPattern: "catalog:products:list:*",
  productsList: (category: string, q: string, page: number, limit: number) =>
    `catalog:products:list:c=${encodeURIComponent(category)}:q=${encodeURIComponent(q)}:p=${page}:l=${limit}`,
  productBySlug: (slug: string) => `catalog:product:slug:${slug}`,
} as const;

export const DEFAULT_CATALOG_TTL_SECONDS = 300;

async function ensureConnected() {
  const client = getValkeyClient();
  if (client.status === "wait" || client.status === "end" || client.status === "close") {
    await client.connect();
  }
  return client;
}

async function deleteByPattern(pattern: string): Promise<void> {
  const client = await ensureConnected();
  let cursor = "0";
  do {
    const [nextCursor, keys] = await client.scan(cursor, "MATCH", pattern, "COUNT", 100);
    cursor = nextCursor;
    if (keys.length > 0) {
      await client.del(...keys);
    }
  } while (cursor !== "0");
}

/**
 * Reads a cached JSON payload from Valkey. Fails open (returns null) if unreachable.
 * Valkey is never the source of truth for stock, prices, orders, or totals.
 */
export async function readCatalogCache<T>(key: string): Promise<T | null> {
  try {
    const client = await ensureConnected();
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Writes a JSON payload to Valkey with TTL. Fails open safely if unreachable.
 */
export async function writeCatalogCache<T>(
  key: string,
  value: T,
  ttlSeconds = DEFAULT_CATALOG_TTL_SECONDS
): Promise<void> {
  try {
    const client = await ensureConnected();
    await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Best-effort cache write.
  }
}

/**
 * Selectively invalidates public category and product listing caches in Valkey.
 * Fails open safely if Valkey is unreachable so admin DB writes remain consistent.
 */
export async function invalidateCategoryCache(): Promise<void> {
  try {
    const client = await ensureConnected();
    await client.del(CACHE_KEYS.categoriesAll);
    await deleteByPattern(CACHE_KEYS.productsListPattern);
  } catch {
    // Cache invalidation is best-effort; Valkey is never the source of truth.
  }
}

/**
 * Selectively invalidates public product detail and listing caches in Valkey.
 */
export async function invalidateProductCache(slugs: string[]): Promise<void> {
  try {
    const client = await ensureConnected();
    const uniqueKeys = [...new Set(slugs.filter((s) => s.length > 0).map(CACHE_KEYS.productBySlug))];
    if (uniqueKeys.length > 0) {
      await client.del(...uniqueKeys);
    }
    await deleteByPattern(CACHE_KEYS.productsListPattern);
  } catch {
    // Cache invalidation is best-effort; Valkey is never the source of truth.
  }
}
