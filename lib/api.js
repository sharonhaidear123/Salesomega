// The whole HTTP API, independent of host. Used by server.js (Node) and worker.js (Cloudflare).
// db = { exec(sql), run(sql, ...params), all(sql, ...params), tx(fn) }  - all synchronous
const crypto = require('node:crypto'), { promisify } = require('node:util');
const RULES = require('./rules.js'), { Engine, Err } = require('./core.js'), shipping = require('./shipping.js');
const scrypt = promisify(crypto.scrypt), id = () => crypto.randomBytes(9).toString('hex'), sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
// INVITE_CODE may hold several codes separated by commas, e.g. one per class. Codes under 8 characters are ignored.
const plain = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const codes = () => String(process.env.INVITE_CODE || '').split(',').map(plain).filter((c) => c.length >= 8);
const invited = (given) => { const g = Buffer.from(sha(plain(given))); return codes().filter((c) => crypto.timingSafeEqual(g, Buffer.from(sha(c)))).length > 0; };
const WRITES = ['member', 'addItem', 'withdraw', 'addWant', 'closeWant', 'propose', 'revise', 'accept', 'cancel', 'ship', 'received', 'problem', 'say'];

function createApi(db) {
  // The CHECK makes a one-party or no-party trade impossible even if application code is wrong.
  db.exec(`CREATE TABLE IF NOT EXISTS docs(kind TEXT NOT NULL,id TEXT NOT NULL,json TEXT NOT NULL,PRIMARY KEY(kind,id),
      CHECK(kind<>'trade' OR (json_extract(json,'$.a') IS NOT NULL AND json_extract(json,'$.b') IS NOT NULL AND json_extract(json,'$.a')<>json_extract(json,'$.b'))));`);
  db.exec('CREATE TABLE IF NOT EXISTS logins(email TEXT PRIMARY KEY,member TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);');
  db.exec('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,member TEXT NOT NULL,expires INTEGER NOT NULL);');

  // Items, members and trades are kept in memory after first use: free database quotas count every row read. Photos are not.
  let cache = {};
  const kind = (k) => (cache[k] ??= new Map(db.all('SELECT id,json FROM docs WHERE kind=?', k).map((r) => [r.id, r.json])));
  const store = {
    get: (k, i) => { const j = k === 'photo' ? db.all('SELECT json FROM docs WHERE kind=? AND id=?', k, String(i))[0]?.json : kind(k).get(String(i)); return j && JSON.parse(j); },
    put: (k, o) => { const j = JSON.stringify(o); db.run('INSERT INTO docs VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET json=excluded.json', k, o.id, j); if (k !== 'photo') kind(k).set(o.id, j); },
    del: (k, i) => { db.run('DELETE FROM docs WHERE kind=? AND id=?', k, String(i)); cache[k]?.delete(String(i)); },
    all: (k) => [...kind(k).values()].map((j) => JSON.parse(j)),
  };
  const tx = (fn) => { try { return db.tx(fn); } catch (e) { cache = {}; throw e; } };
  const eng = Engine(store, { id });
  // Every state change is one synchronous transaction, so two people cannot reserve the same item.
  eng.member_ = eng.member; // untransacted, for use inside the join transaction
  for (const f of WRITES) { const g = eng[f]; eng[f] = (...a) => tx(() => g(...a)); }

  let hits = new Map(), since = Date.now();
  const limit = (key, max) => { if (Date.now() - since > 6e5) { hits = new Map(); since = Date.now(); } const n = (hits.get(key) || 0) + 1; hits.set(key, n); if (n > max) throw new Err(429, 'Too many attempts. Try again in 10 minutes.'); };

  // req = { method, path, origin, self, type, cookie, ip, secure, text(limit) } -> { status, json | bytes, headers }
  async function handle(req) {
    const headers = {}, cookie = (t, age) => `sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${req.secure ? '; Secure' : ''}`;
    const open = (m) => { const t = crypto.randomBytes(32).toString('hex'); db.run('DELETE FROM sessions WHERE expires<?', Date.now()); db.run('INSERT INTO sessions VALUES(?,?,?)', sha(t), m, Date.now() + 7 * 864e5); headers['Set-Cookie'] = cookie(t, 7 * 86400); };
    const ok = (json) => ({ status: 200, json, headers });
    try {
      const route = req.path.slice(4), post = req.method === 'POST';
      if (post) { // cross-site request forgery guard
        if (req.origin && req.origin !== req.self) throw new Err(403, 'Cross-site request refused.');
        if (!/^application\/json/.test(req.type || '')) throw new Err(415, 'JSON only.');
      } else if (req.method !== 'GET') throw new Err(405, 'Method not allowed.');
      const ph = /^\/photo\/(\w{1,40})$/.exec(route);
      if (ph) { const p = store.get('photo', ph[1]); if (!p) throw new Err(404, 'Not found.'); return { status: 200, bytes: Buffer.from(p.data.split(',')[1], 'base64'), headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } }; }
      const tok = /(?:^|; )sid=([0-9a-f]{64})/.exec(req.cookie || '')?.[1], s = tok && db.all('SELECT member FROM sessions WHERE token=? AND expires>?', sha(tok), Date.now())[0], me = s ? store.get('member', s.member) : null;
      let b = {}; if (post) { const t = await req.text(route === '/items' ? RULES.photoMaxBytes * 1.4 : 3e4); if (t === null) throw new Err(413, 'Request too large.'); try { b = t ? JSON.parse(t) : {}; } catch { throw new Err(400, 'Invalid request.'); } }
      if (route === '/health') { // connection check: page -> this middleware -> engine -> database
        const n = db.all('SELECT COUNT(*) n FROM sqlite_master WHERE name=?', 'docs')[0].n; return ok({ middleware: 'ok', backend: typeof eng.route === 'function' ? 'ok' : 'down', database: n ? 'ok' : 'down', joining: !RULES.inviteOnly || codes().length ? 'open' : 'closed until INVITE_CODE is set' });
      }
      if (route === '/me') return ok({ me });
      if (route === '/logout' && post) { if (tok) db.run('DELETE FROM sessions WHERE token=?', sha(tok)); headers['Set-Cookie'] = cookie('', 0); return ok({}); }
      if (route === '/join' && post) {
        const { password, invite, ...m } = b || {}; limit('join' + req.ip, 200); // a campus shares one address, so this is generous
        if (RULES.inviteOnly) {
          if (!codes().length) throw new Err(403, 'Joining is closed for now.');
          if (!invited(invite)) { limit('invite' + req.ip, 40); throw new Err(403, 'That invite code is not right. Check it with the person who invited you.'); }
        }
        if (RULES.maxMembers && store.all('member').length >= RULES.maxMembers) throw new Err(403, 'The test group is full. Thank you for your interest.');
        if (typeof password !== 'string' || password.length < 10 || password.length > 200) throw new Err(400, 'Password must be at least 10 characters.');
        const salt = crypto.randomBytes(16).toString('hex'), hash = (await scrypt(password, salt, 64)).toString('hex');
        const n = tx(() => { if (db.all('SELECT 1 x FROM logins WHERE email=?', String(m.email).trim().toLowerCase()).length) throw new Err(409, 'That email is already registered.'); const n = eng.member_(m); db.run('INSERT INTO logins VALUES(?,?,?,?)', n.email, n.id, salt, hash); return n; });
        open(n.id); return ok({ me: n });
      }
      if (route === '/login' && post) {
        const email = String(b?.email).trim().toLowerCase(); limit('login' + req.ip, 300); limit('login' + email, 10);
        const l = db.all('SELECT * FROM logins WHERE email=?', email)[0], h = await scrypt(String(b.password), l ? l.salt : 'none', 64);
        if (!l || !crypto.timingSafeEqual(h, Buffer.from(l.hash, 'hex'))) throw new Err(401, 'Email or password is wrong.');
        open(l.member); return ok({ me: store.get('member', l.member) });
      }
      if (post) limit('post' + (me?.id || req.ip), 300);
      return ok(await eng.route(me, req.method, route, b, shipping.quote));
    } catch (e) { if (!e.status) console.error(e); return { status: e.status || 500, json: { error: e.status ? e.message : 'Something went wrong on our side.' }, headers }; }
  }
  return { handle, eng, store };
}
module.exports = { createApi };
