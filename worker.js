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
export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    try { return await env.EXCHANGE.get(env.EXCHANGE.idFromName('main'), { locationHint: 'apac' }).fetch(req); }
    catch (e) { // details go to the Cloudflare log, never to visitors
      console.error(e);
      const full = /free tier|exceeded/i.test(String(e?.message));
      return Response.json({ error: full ? 'Salesomega has reached its free limit for today. It reopens by 5:30 am IST. Nothing you agreed is lost.' : 'The Salesomega server could not start (code DO). The owner should check the Cloudflare log.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
