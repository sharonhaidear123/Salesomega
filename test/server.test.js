const test = require('node:test'), assert = require('node:assert'), { create } = require('../server.js'), { site } = require('../lib/site.js');
const R = require('../lib/rules.js'), PIN = (R.city ? R.pins[0] : '682').padEnd(6, '001');
if (!process.env.BASE_URL) process.env.INVITE_CODE = 'TEST-CODE-2026, CLASS-B-2026';
const EXT = process.env.BASE_URL; // set to run the same checks against a running Cloudflare worker
test('HTTP: join, sessions, CSRF, privacy, database two-party check', { timeout: 30000 }, async (tt) => {
  const app = EXT ? null : create(); if (app) await new Promise((r) => app.server.listen(0, r)); const base = EXT || 'http://127.0.0.1:' + app.server.address().port;
  tt.after(() => { app?.server.close(); app?.server.closeAllConnections(); });
  const call = async (method, p, body, cookie, extra = {}) => { const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}), ...extra }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json(), c: r.headers.get('set-cookie')?.split(';')[0] }; };
  const m = (n) => ({ name: n, email: n + '@example.com', password: 'long-enough-pass', country: 'IN', city: 'x city', postcode: PIN, street: '1 Test Road', adult: true, invite: 'test code 2026' });
  const a = await call('POST', '/api/join', m('Anu')), b = await call('POST', '/api/join', m('Bala')), c = await call('POST', '/api/join', m('Chand')); assert.equal(a.s, 200);
  assert.equal((await call('POST', '/api/join', m('Anu'))).s, 409); assert.equal((await call('POST', '/api/join', { ...m('Kid'), adult: false })).s, 400);
  assert.equal((await call('POST', '/api/join', { ...m('Abroad'), country: 'GB' })).s, 400);
  for (const invite of [undefined, '', 'WRONG-CODE-1', 'TEST', 'TESTCODE2026,CLASSB2026']) assert.equal((await call('POST', '/api/join', { ...m('Gate'), invite })).s, 403, String(invite));
  for (const f of ['/rules.js', '/config.js', '/app.js']) assert(!/TEST-?CODE/i.test(await (await fetch(base + f)).text()), f);
  assert.equal((await call('POST', '/api/login', { email: 'anu@example.com', password: 'wrong' })).s, 401); assert.equal((await call('POST', '/api/login', { email: 'Anu@example.com', password: 'long-enough-pass' })).s, 200);
  const item = { title: 'Brass lamp', description: 'A solid brass lamp', category: 'home', condition: 'used', weightKg: 1, l: 10, w: 10, h: 10, valueInr: 20, wants: 'Books' };
  assert.equal((await call('POST', '/api/items', item)).s, 401); assert.equal((await call('POST', '/api/items', item, a.c, { origin: 'https://evil.example' })).s, 403);
  assert.equal((await call('POST', '/api/items', { ...item, price: 5 }, a.c)).s, 400);
  const x = (await call('POST', '/api/items', item, a.c)).j, y = (await call('POST', '/api/items', item, b.c)).j;
  const pub = (await call('GET', '/api/items')).j; assert.equal(pub.length, 2); assert(!JSON.stringify(pub).includes('customsValue') && !JSON.stringify(pub).includes('example.com'));
  const t = (await call('POST', '/api/trades', { give: [x.id], want: [y.id] }, a.c)).j; assert.equal((await call('GET', '/api/trades/' + t.id, null, c.c)).s, 404);
  const acks = t.law.findings.map((f) => f.id); assert.equal((await call('POST', `/api/trades/${t.id}/accept`, { acks }, a.c)).j.status, 'open'); assert.equal((await call('POST', `/api/trades/${t.id}/accept`, { acks }, b.c)).j.status, 'agreed');
  if (app) assert.throws(() => app.store.put('trade', { id: 'z', a: 'q', b: 'q' }), /CHECK/); if (app) assert.throws(() => app.store.put('trade', { id: 'z', a: 'q' }), /CHECK/);
  for (const f of ['/server.js', '/salesomega.db', '/lib/api.js', '/worker.js']) assert.equal((await fetch(base + f)).status, 404, f);
  const jpg = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 1, 2, 3]).toString('base64'), ph = (await call('POST', '/api/items', { ...item, photo: jpg }, a.c)).j; assert.equal(ph.photo, true);
  const got = await fetch(base + '/api/photo/' + ph.id); assert.equal(got.headers.get('content-type'), 'image/jpeg'); assert.equal((await got.arrayBuffer()).byteLength, 7);
  const big = (n) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(n - 4, 7)]).toString('base64');
  for (const n of [300000, 300001]) assert.match((await call('POST', '/api/items', { ...item, photo: big(n) }, a.c)).j.error, /under 300 KB/); assert.equal((await call('POST', '/api/items', { ...item, photo: big(500000) }, a.c)).s, 413);
  assert.equal((await call('POST', '/api/items', { ...item, photo: 'data:image/jpeg;base64,' + Buffer.from('<svg>not a photo</svg>').toString('base64') }, a.c)).s, 400);
  const max = (await call('POST', '/api/items', { ...item, photo: big(299999) }, a.c)).j; assert.equal((await (await fetch(base + '/api/photo/' + max.id)).arrayBuffer()).byteLength, 299999); await call('POST', `/api/items/${max.id}/withdraw`, {}, a.c);
  await call('POST', `/api/items/${ph.id}/withdraw`, {}, a.c); assert.equal((await fetch(base + '/api/photo/' + ph.id)).status, 404);
  for (const p of ['/', '/app', '/how-it-works', '/privacy', '/terms']) { const r = await fetch(base + p); assert.equal(r.status, 200, p); assert.match(r.headers.get('content-security-policy'), /object-src 'none'/, p); }
  assert.equal((await call('POST', '/api/wants', { need: 'Books', details: '', category: 'books' })).s, 401);
  assert.deepEqual((await call('GET', '/api/health')).j, { middleware: 'ok', backend: 'ok', database: 'ok', joining: 'open' });
  const st = (await call('GET', '/api/stats')).j; assert.equal(st.members, 3); assert(!JSON.stringify(st).includes('@'));
  await call('POST', '/api/logout', {}, a.c); assert.equal((await call('GET', '/api/trades', null, a.c)).s, 401);
});
test('ads: off by default; when on, only public pages allow third-party code', () => {
  assert.equal(site({})['/ads.txt'], undefined); assert(!site({})['/'].csp.includes('https:'));
  const f = site({ ADSENSE_CLIENT: 'ca-pub-1234567890123456', ADSENSE_SLOT: '1234567890' });
  assert(f['/'].csp.includes('https:')); for (const p of ['/app', '/privacy', '/terms']) assert(!f[p].csp.includes('https:'), p);
  assert.match(f['/ads.txt'].body.toString(), /^google\.com, pub-1234567890123456, DIRECT/); assert.equal(site({ ADSENSE_CLIENT: '"><script>', ADSENSE_SLOT: '1' })['/ads.txt'], undefined);
});
test('invites: second code works, joining closes without a code, member cap holds', async () => {
  const { createApi } = require('../lib/api.js'), { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(':memory:'), cap = R.maxMembers, code = process.env.INVITE_CODE;
  const api = createApi({ exec: (s) => d.exec(s), run: (s, ...a) => d.prepare(s).run(...a), all: (s, ...a) => d.prepare(s).all(...a), tx: (f) => f() });
  const join = async (n, invite) => (await api.handle({ method: 'POST', path: '/api/join', type: 'application/json', ip: 'campus', text: async () => JSON.stringify({ name: n, email: n + '@example.com', password: 'long-enough-pass', country: 'IN', city: 'x city', postcode: PIN, street: '1 Test Road', adult: true, invite }) }));
  try {
    process.env.INVITE_CODE = 'TEST-CODE-2026, CLASS-B-2026'; for (let i = 0; i < 12; i++) assert.equal((await join('Student' + i, 'class-b-2026')).status, 200); // one class, one address
    R.maxMembers = 12; assert.match((await join('Late', 'CLASSB2026')).json.error, /full/); R.maxMembers = cap;
    for (const c of ['', 'SHORT']) { process.env.INVITE_CODE = c; assert.match((await join('Nobody', c)).json.error, /closed/); }
  } finally { R.maxMembers = cap; if (code === undefined) delete process.env.INVITE_CODE; else process.env.INVITE_CODE = code; }
});
test('concept page: hidden until switched on, then strict and without ads', () => {
  const was = R.conceptPage; try {
    R.conceptPage = false; assert.equal(site({})['/concept'], undefined); assert.equal(site({})['/concept.js'], undefined);
    R.conceptPage = true; const f = site({ ADSENSE_CLIENT: 'ca-pub-1234567890123456', ADSENSE_SLOT: '1234567890' }); assert(!f['/concept'].csp.includes('https:')); assert.equal(f['/concept'].type.slice(0, 9), 'text/html');
  } finally { R.conceptPage = was; }
});
