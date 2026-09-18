const DEFAULT_TIMEOUT_MS = 8000;

// Shared by the live-data tools: a hung or unreachable upstream must fail
// fast with a clear error rather than leaving the whole chat request (which
// awaits the tool call before replying) hanging indefinitely.
//
// Non-ok responses still return `data` (when the body parses as JSON) and
// `status`, since some callers need to tell "service is down/unreachable"
// apart from a meaningful non-2xx response (e.g. Frankfurter's 404 for an
// unsupported currency code is a real answer, not an outage).
export async function fetchJson(url, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { signal: controller.signal });
    const data = await res.json().catch(() => null);

    if (!res.ok) {
      return { ok: false, status: res.status, data, error: `request failed (${res.status})` };
    }

    return { ok: true, status: res.status, data };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, status: null, data: null, error: `timed out after ${timeoutMs}ms` };
    }
    return { ok: false, status: null, data: null, error: `network error: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}
