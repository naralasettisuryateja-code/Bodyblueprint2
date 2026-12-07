// Central configuration. Everything is optional - sensible defaults for local demos.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Tiny .env loader (no dependency)
function loadDotEnv() {
  const f = path.join(ROOT, '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (m && process.env[m[1]] === undefined && m[2] !== '') process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export function loadConfig(overrides = {}) {
  loadDotEnv();
  const dataDir = path.resolve(overrides.dataDir || process.env.DATA_DIR || path.join(ROOT, 'data'));
  fs.mkdirSync(dataDir, { recursive: true });

  let secret = overrides.secret || process.env.SESSION_SECRET;
  if (!secret) {
    const f = path.join(dataDir, '.secret');
    if (fs.existsSync(f)) secret = fs.readFileSync(f, 'utf8').trim();
    else { secret = crypto.randomBytes(48).toString('hex'); fs.writeFileSync(f, secret, { mode: 0o600 }); }
  }

  const flag = (v, d) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
  return {
    port: Number(overrides.port ?? process.env.PORT ?? 3000),
    dataDir,
    dbFile: overrides.dbFile || path.join(dataDir, 'bodyblueprint.db'),
    publicDir: path.join(ROOT, 'public'),
    secret,
    secureCookies: flag(overrides.secureCookies ?? process.env.COOKIE_SECURE, false),
    demoEnabled: flag(overrides.demoEnabled ?? process.env.DEMO_MODE, true),
    sessionDays: 7,
    authRateLimit: overrides.authRateLimit ?? 40, // attempts per 10 min per IP
    quiet: !!overrides.quiet,
  };
}
