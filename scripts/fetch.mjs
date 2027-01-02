// Fetches a file from portwatch-vi.xyz, retrying transient failures. Used by build-data.mjs and check-drift.mjs.
// The site is a small hobby server and its connection sometimes drops: the run of 2027-01-01 18:30 UTC
// (53180818052) failed on ETIMEDOUT while the run before it had succeeded. Network errors, timeouts, 429
// and 5xx are retried up to ATTEMPTS times with a growing wait (2s, 4s, 8s); any other HTTP error
// (404 etc.) is fatal and thrown as `${path}: HTTP ${status}`. get(path, 'json') parses the body as JSON.
const BASE = 'https://portwatch-vi.xyz/';
const ATTEMPTS = 4;
const TIMEOUT_MS = 20_000;

export async function get(path, as) {
  let lastError;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** (attempt - 2)));
    try {
      const res = await fetch(BASE + path, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) return as === 'json' ? await res.json() : await res.text();
      lastError = new Error(`${path}: HTTP ${res.status}`);
      if (res.status !== 429 && res.status < 500) break; // a client error other than rate limiting will not fix itself
    } catch (err) {
      const code = err.cause?.code ?? err.cause?.errors?.[0]?.code;
      const what = err.name === 'TimeoutError' ? 'timed out' : err.message;
      lastError = new Error(`${path}: ${what}${code ? ` (${code})` : ''}`, { cause: err });
    }
  }
  throw lastError;
}