// Thin fetch wrapper for the gate API. Every call has a timeout so the UI never
// waits forever, and every failure becomes an ApiError with a stable `code`.

export class ApiError extends Error {
  constructor(code, message, status = 0, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const DEFAULT_TIMEOUT = 15_000;

export async function request(path, { method = 'GET', body, token, timeout = DEFAULT_TIMEOUT, signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('timeout', 'TimeoutError')), timeout);
  const onAbort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', onAbort);

  let response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      credentials: 'same-origin',
    });
  } catch (err) {
    if (controller.signal.aborted && controller.signal.reason?.name === 'TimeoutError') {
      throw new ApiError('timeout', 'The gate service took too long to respond.');
    }
    if (signal?.aborted) throw err;
    throw new ApiError('offline', 'The gate service is not reachable. Is the backend running?');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    // The dev proxy answers 500/502/504 with a non-JSON body when the API is down.
    if (!isJson && response.status >= 500) {
      throw new ApiError('offline', 'The gate service is not reachable. Is the backend running?', response.status);
    }
    const err = payload?.error;
    throw new ApiError(err?.code ?? 'http_error', err?.message ?? `Request failed (${response.status}).`, response.status, err?.details);
  }
  if (!isJson) throw new ApiError('bad_response', 'The gate service returned an unexpected response.', response.status);
  return payload;
}

export const api = {
  health: () => request('/api/health', { timeout: 5000 }),
  config: () => request('/api/config', { timeout: 8000 }),
  tree: () => request('/api/tree'),
  credential: (commitment) => request(`/api/credentials/${commitment}`),
  passes: (address) => request(`/api/passes/${address}`),
  relay: (body) => request('/api/relay', { method: 'POST', body, timeout: 90_000 }),
  logEntry: (nullifier) => request(`/api/log/${nullifier}`),
  nonce: (address, purpose) => request('/api/auth/nonce', { method: 'POST', body: { address, purpose } }),
  verifySignature: (body) => request('/api/auth/verify', { method: 'POST', body }),
  archive: (token) => request('/api/archive', { token }),
  admin: {
    overview: (token) => request('/api/admin/overview', { token }),
    members: (token) => request('/api/admin/members', { token }),
    addMember: (token, body) => request('/api/admin/members', { method: 'POST', token, body }),
    revokeMember: (token, id) => request(`/api/admin/members/${id}/revoke`, { method: 'POST', token, body: {} }),
    groups: (token) => request('/api/admin/groups', { token }),
    addGroup: (token, body) => request('/api/admin/groups', { method: 'POST', token, body }),
    root: (token) => request('/api/admin/root', { token }),
    prepareRoot: (token) => request('/api/admin/root/prepare', { method: 'POST', token, body: {} }),
    log: (token) => request('/api/admin/log', { token }),
  },
};
