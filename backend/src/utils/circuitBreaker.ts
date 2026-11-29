import CircuitBreaker from "opossum";
import { logger } from "./logger";

export interface CircuitBreakerOptions {
  timeout?: number;
  errorThresholdPercentage?: number;
  resetTimeout?: number;
}

const defaultOptions: CircuitBreakerOptions = {
  timeout: 45000, // 45s max
  errorThresholdPercentage: 50,
  resetTimeout: 30000, // try again after 30s
};

/**
 * Creates a Circuit Breaker around an async service function.
 */
export function createCircuitBreaker<TArgs extends any[], TReturn>(
  fn: (...args: TArgs) => Promise<TReturn>,
  name: string,
  options?: CircuitBreakerOptions
): CircuitBreaker<TArgs, TReturn> {
  const breaker = new CircuitBreaker(fn, {
    ...defaultOptions,
    ...options,
    name,
  });

  breaker.on("open", () => {
    logger.warn({ msg: `Circuit breaker OPEN for ${name}. Upstream calls will fast-fail.` });
  });

  breaker.on("halfOpen", () => {
    logger.info({ msg: `Circuit breaker HALF-OPEN for ${name}. Probing upstream.` });
  });

  breaker.on("close", () => {
    logger.info({ msg: `Circuit breaker CLOSED for ${name}. Normal operation restored.` });
  });

  breaker.on("fallback", (result) => {
    logger.warn({ msg: `Circuit breaker fallback triggered for ${name}`, result });
  });

  return breaker;
}
