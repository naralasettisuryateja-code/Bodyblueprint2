// BodyBlueprint server: static files + REST API on node:http. Zero dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { createApi, DEMO_EMAIL, DEMO_PASSWORD } from './api.js';
import { HttpError, readJson, Raw } from './http.js';
import { seedDemo } from './seed.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data:", "connect-src 'self'",
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const db = openDb(config.dbFile);
  const api = createApi({ db, config });
  if (config.demoEnabled) seedDemo(db);

  function sendJson(res, status, data, extra = {}) {
    const body = JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...extra });
    res.end(body);
  }

  async function handleApi(req, res, url) {
    const ctx = {
      req, res, url, ip: req.socket.remoteAddress || 'unknown', cookies: [], status: 200,
      query: Object.fromEntries(url.searchParams), body: {}, user: api.userFromRequest(req),
    };
    const started = process.hrtime.bigint();
    let status = 200;
    try {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) ctx.body = await readJson(req);
      const out = await api.handle(ctx);
      status = ctx.status;
      const extra = ctx.cookies.length ? { 'Set-Cookie': ctx.cookies } : {};
      if (out instanceof Raw) {
        res.writeHead(status, { 'Content-Type': out.type, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...out.headers, ...extra });
        res.end(out.body);
      } else sendJson(res, status, out, extra);
    } catch (e) {
      if (e instanceof HttpError) {
        status = e.status;
        sendJson(res, e.status, { error: e.message, ...(e.field ? { field: e.field } : {}) });
      } else {
        status = 500;
        console.error('API error:', e);
        sendJson(res, 500, { error: 'Something went wrong on our side. Please try again.' });
      }
    } finally {
      if (!config.quiet) {
        const ms = Number(process.hrtime.bigint() - started) / 1e6;
        const col = status >= 500 ? 31 : status >= 400 ? 33 : 32;
        console.log(`  \x1b[${col}m${status}\x1b[0m ${req.method.padEnd(6)} ${url.pathname}${url.search} \x1b[90m${ms.toFixed(1)}ms\x1b[0m`);
      }
    }
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SECURITY_HEADERS); return res.end(); }
    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400, SECURITY_HEADERS); return res.end(); }
    if (rel === '/') rel = '/index.html';
    let file = path.join(config.publicDir, rel);
    if (file !== config.publicDir && !file.startsWith(config.publicDir + path.sep)) { res.writeHead(403, SECURITY_HEADERS); return res.end(); }
    if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html'; // clean URLs: /bmi -> bmi.html
    let st;
    try { st = fs.statSync(file); if (st.isDirectory()) { file = path.join(file, 'index.html'); st = fs.statSync(file); } } catch { st = null; }
    if (!st) {
      const nf = path.join(config.publicDir, '404.html');
      res.writeHead(404, { 'Content-Type': MIME['.html'], ...SECURITY_HEADERS });
      return res.end(fs.existsSync(nf) && req.method === 'GET' ? fs.readFileSync(nf) : 'Not found');
    }
    const etag = `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`;
    const headers = {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache', ETag: etag, ...SECURITY_HEADERS,
    };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) handleApi(req, res, url);
    else serveStatic(req, res, url);
  });

  return {
    config, db, server,
    listen: () => new Promise((resolve) => server.listen(config.port, () => resolve(server.address().port))),
    close: () => new Promise((resolve) => { server.close(() => { db.close(); resolve(); }); server.closeAllConnections?.(); }),
  };
}

/* ---------- run directly ---------- */
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const app = createApp();
  const port = await app.listen();
  const c = (n, s) => `\x1b[${n}m${s}\x1b[0m`;
  console.log(`\n  ${c('1;36', 'BodyBlueprint')} ${c(90, 'HealthHub')} is running`);
  console.log(`\n  ${c(90, 'App   ')} ${c('4;36', `http://localhost:${port}`)}`);
  console.log(`  ${c(90, 'API   ')} http://localhost:${port}/api/health`);
  console.log(`  ${c(90, 'DB    ')} ${path.relative(process.cwd(), app.config.dbFile)}`);
  if (app.config.demoEnabled) console.log(`  ${c(90, 'Demo  ')} ${DEMO_EMAIL} / ${DEMO_PASSWORD}  ${c(90, '(or click "Try the demo" on the login page)')}`);
  console.log('');
  const stop = async () => { console.log('\n  Shutting down...'); await app.close(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
