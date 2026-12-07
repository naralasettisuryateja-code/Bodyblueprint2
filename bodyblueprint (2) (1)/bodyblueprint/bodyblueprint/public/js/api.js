// Tiny fetch wrapper around the BodyBlueprint REST API.
export class ApiError extends Error {
  constructor(status, message, field) { super(message); this.status = status; this.field = field; }
}

async function call(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bodyblueprint' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is it running?');
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    location.replace('/login.html?next=' + encodeURIComponent(location.pathname));
    return new Promise(() => {});
  }
  if (!res.ok) throw new ApiError(res.status, data?.error || 'Request failed', data?.field);
  return data;
}

export const api = {
  get: (u) => call('GET', u),
  post: (u, b = {}) => call('POST', u, b),
  put: (u, b = {}) => call('PUT', u, b),
  del: (u) => call('DELETE', u),
};

/** The user's local calendar day, YYYY-MM-DD (the server stores logs by this key). */
export const today = (ago = 0) => {
  const d = new Date(); d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
