/* Small, dependency-free HTTP helpers: timeouts, retries with exponential backoff, polite spacing. */

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PermanentError extends Error {}

export async function withRetry<T>(label: string, fn: () => Promise<T>, tries = 8): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof PermanentError) throw e;
      lastErr = e;
      const wait = Math.min(60_000, 1000 * 2 ** i) + Math.floor(Math.random() * 500);
      console.warn(`  ! ${label} failed (attempt ${i + 1}/${tries}): ${String((e as Error).message ?? e).slice(0, 160)}; retrying in ${wait}ms`);
      await sleep(wait);
    }
  }
  throw lastErr;
}

/** Serialises calls to one host and keeps at least `minGapMs` between them. */
export function throttle(minGapMs: number) {
  let chain: Promise<unknown> = Promise.resolve();
  let last = 0;
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(async () => {
      const gap = last + minGapMs - Date.now();
      if (gap > 0) await sleep(gap);
      try {
        return await fn();
      } finally {
        last = Date.now();
      }
    });
    chain = run.catch(() => undefined);
    return run;
  };
}

export async function fetchJson(url: string, init?: RequestInit, timeoutMs = 45_000): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`HTTP ${res.status}, not JSON: ${text.slice(0, 120)}`);
  }
}
