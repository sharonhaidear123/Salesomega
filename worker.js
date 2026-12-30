// Cloudflare host. Pages are static assets (free, unlimited). /api goes to one Durable Object holding the SQLite database.
import { DurableObject } from 'cloudflare:workers';
import apiModule from './lib/api.js';
export class Exchange extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const sql = ctx.storage.sql;
    this.api = apiModule.createApi({ exec: (s) => sql.exec(s), run: (s, ...a) => { sql.exec(s, ...a); }, all: (s, ...a) => sql.exec(s, ...a).toArray(), tx: (fn) => ctx.storage.transactionSync(fn) });
  }
  async fetch(req) {
    const u = new URL(req.url), h = req.headers;
    const r = await this.api.handle({ method: req.method, path: u.pathname, origin: h.get('origin'), self: u.origin, type: h.get('content-type'), cookie: h.get('cookie'), secure: u.protocol === 'https:', ip: h.get('cf-connecting-ip') || 'local',
      text: async (max) => { if (+h.get('content-length') > max) return null; const t = await req.text(); return t.length > max ? null : t; } });
    return new Response(r.bytes || JSON.stringify(r.json), { status: r.status, headers: { 'X-Content-Type-Options': 'nosniff', ...(r.bytes ? {} : { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }), ...r.headers } });
  }
}
export default { fetch(req, env) { return new URL(req.url).pathname.startsWith('/api/') ? env.EXCHANGE.get(env.EXCHANGE.idFromName('main'), { locationHint: 'apac' }).fetch(req) : new Response('Not found', { status: 404 }); } };
