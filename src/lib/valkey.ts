import Redis from "ioredis";
import { getServerInfraEnv } from "./env";

declare global {
  var __valkeyClient: Redis | undefined;
}

/**
 * Returns a lazy-connecting Valkey client singleton (Valkey is wire-compatible with ioredis).
 * Note: Valkey is NEVER the source of truth for stock, prices, orders, totals, or sessions.
 */
export function getValkeyClient(): Redis {
  if (globalThis.__valkeyClient) {
    return globalThis.__valkeyClient;
  }

  const { VALKEY_URL } = getServerInfraEnv();

  const client = new Redis(VALKEY_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    connectTimeout: 3000,
    commandTimeout: 2000,
    enableReadyCheck: true,
    retryStrategy(times) {
      if (times > 3) {
        return null;
      }
      return Math.min(times * 200, 1000);
    },
  });

  client.on("error", () => {
    // Prevent unhandled EventEmitter crashes; callers handle errors explicitly.
    // Detailed structured logging via Pino is added in Phase 6.
  });

  globalThis.__valkeyClient = client;
  return client;
}

/**
 * Verifies live Valkey connectivity using PING with a bounded timeout.
 */
export async function pingValkey(): Promise<boolean> {
  const client = getValkeyClient();
  if (client.status === "wait" || client.status === "end" || client.status === "close") {
    await client.connect();
  }
  const response = await client.ping();
  return response === "PONG";
}
