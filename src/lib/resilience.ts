import CircuitBreaker from "opossum";
import { logger } from "./logger";

export interface CircuitBreakerOptions {
  name: string;
  timeoutMs?: number;
  errorThresholdPercentage?: number;
  resetTimeoutMs?: number;
  volumeThreshold?: number;
}

export class ExternalServiceTimeoutError extends Error {
  readonly serviceName: string;

  constructor(serviceName: string, timeoutMs: number) {
    super(`${serviceName} request timed out after ${timeoutMs}ms.`);
    this.name = "ExternalServiceTimeoutError";
    this.serviceName = serviceName;
  }
}

/**
 * Executes an async operation with an AbortController timeout signal.
 */
export async function withAbortTimeout<T>(
  serviceName: string,
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fn(controller.signal);
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ExternalServiceTimeoutError(serviceName, timeoutMs);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resilient fetch wrapper with AbortController timeout.
 */
export async function resilientFetch(
  serviceName: string,
  url: string,
  init: RequestInit,
  timeoutMs = 10_000
): Promise<Response> {
  return withAbortTimeout(serviceName, timeoutMs, (signal) =>
    fetch(url, {
      ...init,
      signal,
      cache: "no-store",
    })
  );
}

const breakerRegistry = new Map<
  string,
  CircuitBreaker<unknown[], unknown>
>();

/**
 * Creates or returns a named opossum circuit breaker wrapping an async action.
 * Logs state transitions (open / halfOpen / close) without leaking payloads or PII.
 */
export function getOrCreateCircuitBreaker<TArgs extends unknown[], TResult>(
  options: CircuitBreakerOptions,
  action: (...args: TArgs) => Promise<TResult>
): CircuitBreaker<TArgs, TResult> {
  const existing = breakerRegistry.get(options.name);
  if (existing) {
    return existing as unknown as CircuitBreaker<TArgs, TResult>;
  }

  const breaker = new CircuitBreaker<TArgs, TResult>(action, {
    timeout: options.timeoutMs ?? 12_000,
    errorThresholdPercentage: options.errorThresholdPercentage ?? 50,
    resetTimeout: options.resetTimeoutMs ?? 30_000,
    volumeThreshold: options.volumeThreshold ?? 5,
    name: options.name,
  });

  breaker.on("open", () => {
    logger.warn({ breaker: options.name, state: "open" }, "Circuit breaker opened");
  });
  breaker.on("halfOpen", () => {
    logger.info({ breaker: options.name, state: "halfOpen" }, "Circuit breaker half-open");
  });
  breaker.on("close", () => {
    logger.info({ breaker: options.name, state: "close" }, "Circuit breaker closed");
  });

  breakerRegistry.set(
    options.name,
    breaker as unknown as CircuitBreaker<unknown[], unknown>
  );
  return breaker;
}

/**
 * Executes a named external call protected by both an opossum circuit breaker
 * and an AbortController timeout passed into `fn`.
 */
export async function executeResilientCall<T>(
  options: CircuitBreakerOptions,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const breaker = getOrCreateCircuitBreaker(
    { ...options, timeoutMs: timeoutMs + 2_000 },
    async (task: () => Promise<T>) => task()
  );

  return breaker.fire(() => withAbortTimeout(options.name, timeoutMs, fn));
}
