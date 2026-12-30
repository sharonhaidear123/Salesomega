const http = require('node:http'), { DatabaseSync } = require('node:sqlite'), { createApi } = require('./lib/api.js'), { site } = require('./lib/site.js'), shipping = require('./lib/shipping.js');

function create({ db: file = ':memory:', secure = false, origin = null, trustProxy = false } = {}) {
  const d = new DatabaseSync(file), st = new Map(), p = (s) => st.get(s) || (st.set(s, d.prepare(s)), st.get(s)); d.exec('PRAGMA journal_mode=WAL');
  const api = createApi({ exec: (s) => d.exec(s), run: (s, ...a) => p(s).run(...a), all: (s, ...a) => p(s).all(...a), tx: (fn) => { d.exec('BEGIN IMMEDIATE'); try { const r = fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } } });
  const files = site(process.env);
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname, h = req.headers;
    if (!path.startsWith('/api/')) {
      const f = Object.hasOwn(files, path) && files[path]; if (!f || req.method !== 'GET') { res.writeHead(404); return res.end('Not found'); }
      const { 'Strict-Transport-Security': hsts, ...rest } = f.headers; res.writeHead(200, { ...rest, ...(secure ? { 'Strict-Transport-Security': hsts } : {}), 'Content-Type': f.type, 'Cache-Control': 'no-cache' }); return res.end(f.body);
    }
    const r = await api.handle({ method: req.method, path, origin: h.origin, self: origin || `http${secure ? 's' : ''}://${h.host}`, type: h['content-type'], cookie: h.cookie, secure,
      ip: (trustProxy && String(h['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress,
      text: async (max) => { let n = 0; const c = []; for await (const x of req) { n += x.length; if (n > 5e6) return null; if (n <= max) c.push(x); } if (n > max) return null; /* read to the end, so the sender gets an answer */ return Buffer.concat(c).toString(); } });
    res.writeHead(r.status, { 'X-Content-Type-Options': 'nosniff', ...(r.bytes ? {} : { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }), ...r.headers }); res.end(r.bytes || JSON.stringify(r.json));
  });
  return { server, ...api };
}
module.exports = { create };
if (require.main === module) {
  const E = process.env, port = E.PORT || 8080, app = create({ db: E.DB_FILE || 'salesomega.db', secure: E.NODE_ENV === 'production', origin: E.ORIGIN || null, trustProxy: E.TRUST_PROXY === '1' });
  app.server.listen(port, () => console.log(`Salesomega on http://localhost:${port} - live carriers: ${shipping.providers().map((f) => f.name).join(', ') || 'none configured, using planning estimates'}`));
}
