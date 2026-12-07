// Minimal HTTP helpers: error type, JSON body parsing, validation, rate limiting.
export class HttpError extends Error {
  constructor(status, message, field) { super(message); this.status = status; this.field = field; }
}
export const bad = (message, field) => new HttpError(400, message, field);

export async function readJson(req, limit = 100_000) {
  const type = req.headers['content-type'] || '';
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'Request body too large');
    chunks.push(c);
  }
  if (!size) return {};
  if (!type.includes('application/json')) throw new HttpError(415, 'Content-Type must be application/json');
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (v === null || typeof v !== 'object' || Array.isArray(v)) throw 0;
    return v;
  } catch { throw bad('Invalid JSON body'); }
}

/** Number in [min,max] or throw a field-level 400. Accepts numeric strings. */
export function num(v, min, max, field, label = field) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw bad(`${label} must be a number between ${min} and ${max}`, field);
  return n;
}

export function makeLimiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  return (key) => {
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) { h = { count: 0, reset: now + windowMs }; hits.set(key, h); }
    h.count++;
    if (h.count > max) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  };
}

export class Raw { constructor(type, body, headers = {}) { this.type = type; this.body = body; this.headers = headers; } }
