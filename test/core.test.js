const test = require('node:test'), assert = require('node:assert'), crypto = require('node:crypto');
const { Engine, assess, hasMoney, estimate, importTax, RULES } = require('../lib/core.js'), seed = require('../lib/seed.js'), shipping = require('../lib/shipping.js');
const PILOT = RULES.city, TEST_PINS = RULES.testPins; RULES.city = null; RULES.testPins = null; RULES.open = Object.keys(RULES.countries); // cross-border logic stays tested while launch is India-only
const mk = (now) => { const d = {}; const store = { get: (k, i) => d[k]?.[i] && structuredClone(d[k][i]), put: (k, o) => { (d[k] ??= {})[o.id] = structuredClone(o); }, del: (k, i) => { delete d[k]?.[i]; }, all: (k) => Object.values(d[k] || {}).map((x) => structuredClone(x)) }; const eng = Engine(store, { id: () => crypto.randomBytes(6).toString('hex'), now }); return { eng, store, m: seed(eng, store, true) }; };
const T0 = Date.parse('2026-12-31'), status = (s) => (e) => e.status === s;
const sign = (eng, me, tid, docs = {}) => { const t = eng.trade(me, tid); return eng.accept(me, tid, { acks: t.law.findings.filter((f) => f.level === 'acknowledge').map((f) => f.id), docs }); };
const between = (eng, x, y) => eng.trades(x).find((t) => [t.a, t.b].includes(y.id));

test('money is detected in many forms and ordinary text is not', () => {
  for (const s of ['₹500', 'Rs. 200 extra', '20 USD', '5k rupees', 'pay me the rest', 'cash', 'asha@okaxis', 'send you money', '$ 5', 'top-up', '100€']) assert(hasMoney(s), s);
  for (const s of ['cashmere scarf', 'pay attention to the hem', '24 books', 'weighs 3 pounds', 'record player', 'I will send you the parcel', 'cards and rsvp 12']) assert(!hasMoney(s), s);
});
test('unknown money fields are refused', () => {
  const { eng, m } = mk(() => T0), t = between(eng, m.asha, m.dev);
  assert.throws(() => eng.propose(m.asha, { give: [t.give[0].id], want: [t.want[0].id], cash: 5 }), /never money/);
  assert.throws(() => eng.accept(m.asha, t.id, { acks: [], docs: {}, amount: 5 }), /never money/);
  assert.throws(() => eng.say(m.asha, t.id, { text: 'I can add ₹500' }), /barter only/);
});
test('prohibited goods cannot be listed', () => {
  const { eng, m } = mk(() => T0), b = { title: 'Old pistol', description: 'A decorative piece', category: 'art', condition: 'used', weightKg: 1, l: 10, w: 10, h: 10, valueInr: 10, wants: 'Books' };
  assert.throws(() => eng.addItem(m.asha, b), /weapons/); assert.throws(() => eng.addItem(m.asha, { ...b, title: 'Amazon gift card' }), /money-like/);
  assert.throws(() => eng.addItem(m.asha, { ...b, title: 'Brass lamp', category: '__proto__' }), /category/); eng.addItem(m.asha, { ...b, title: 'Brass lamp' });
});
test('exactly two members: no third owner, no self-trade, no outsider access', () => {
  const { eng, m } = mk(() => T0), its = eng.items(), of = (x) => its.filter((i) => i.owner.id === x.id).map((i) => i.id);
  assert.throws(() => eng.propose(m.asha, { give: [of(m.asha)[0]], want: [of(m.dev)[0], of(m.maya)[0]] }), /exactly two/);
  assert.throws(() => eng.propose(m.asha, { give: [of(m.asha)[0]], want: [of(m.asha)[1]] }), /two different/);
  assert.throws(() => eng.propose(m.asha, { give: [], want: [of(m.dev)[0]] }), /Choose 1/);
  assert.throws(() => eng.propose(m.asha, { give: [of(m.maya)[0]], want: [of(m.dev)[0]] }), /your own/);
  const t = between(eng, m.asha, m.dev);
  for (const f of ['trade', 'cancel', 'received']) assert.throws(() => eng[f](m.maya, t.id), status(404));
  assert.throws(() => eng.revise(m.dev, t.id, { give: [of(m.dev)[0]], want: [of(m.maya)[0]] }), /exactly two/);
});
test('full domestic swap, addresses hidden until agreed, competing trade loses', () => {
  const { eng, m, store } = mk(() => T0), t = between(eng, m.asha, m.dev);
  const rival = eng.propose(m.maya, { give: [eng.items().find((i) => i.owner.id === m.maya.id).id], want: [t.want[0].id] });
  assert.throws(() => eng.accept(m.asha, t.id, { acks: [], docs: {} }), /Confirm every/);
  assert.equal(sign(eng, m.asha, t.id).status, 'open'); assert.equal(eng.trade(m.asha, t.id).B.street, undefined);
  assert.throws(() => eng.agreement(m.asha, t.id), status(409));
  assert.equal(sign(eng, m.dev, t.id).status, 'agreed'); assert(eng.trade(m.asha, t.id).B.street);
  assert.throws(() => sign(eng, m.maya, rival.id), /no longer available/);
  assert.match(eng.agreement(m.dev, t.id).text, /No money/);
  assert.throws(() => eng.received(m.asha, t.id), status(409));
  eng.ship(m.asha, t.id, { carrier: 'India Post', tracking: 'EX12345' }); assert.throws(() => eng.cancel(m.dev, t.id), /on its way/);
  eng.ship(m.dev, t.id, { carrier: 'India Post', tracking: 'EX12346' }); eng.received(m.asha, t.id); assert.equal(eng.received(m.dev, t.id).status, 'complete');
  assert.equal(store.get('item', t.give[0].id).status, 'swapped');
});
test('changing the items voids an earlier acceptance', () => {
  const { eng, m } = mk(() => T0), t = between(eng, m.asha, m.dev); sign(eng, m.asha, t.id);
  const other = eng.items().find((i) => i.owner.id === m.dev.id && i.id !== t.want[0].id);
  const r = eng.revise(m.dev, t.id, { give: [other.id], want: [t.give[0].id] }); assert.deepEqual(r.ok, {}); assert.equal(r.want[0].id, other.id); assert.equal(r.a, m.asha.id);
});
test('India cross-border needs RBI and used-goods documents', () => {
  const { eng, m } = mk(() => T0), t = between(eng, m.asha, m.grace); assert.equal(t.law.verdict, 'documents');
  assert.throws(() => sign(eng, m.asha, t.id), /Document reference/); assert.equal(sign(eng, m.asha, t.id, { 'in-rbi': 'RBI/TEST/001', 'in-used': 'DGFT/TEST/001' }).status, 'open');
  assert.equal(sign(eng, m.grace, t.id).status, 'agreed');
});
test('law: unknown and sanctioned countries, food, drones and stale rules are blocked', () => {
  const i = (o) => ({ title: 'Thing', description: '', category: 'home', condition: 'new', valueInr: 50, ...o }), IN = { country: 'IN' }, GB = { country: 'GB' };
  assert.equal(assess(IN, { country: 'IR' }, [i()], [i()], T0).verdict, 'blocked'); assert.equal(assess(IN, { country: 'BR' }, [i()], [i()], T0).verdict, 'blocked');
  assert.equal(assess(GB, { country: 'US' }, [i({ category: 'food' })], [i()], T0).verdict, 'blocked'); assert.equal(assess(GB, GB, [i({ category: 'food' })], [i()], T0).verdict, 'clear');
  assert.equal(assess(IN, GB, [i()], [i({ title: 'Camera drone' })], T0).verdict, 'blocked'); assert.notEqual(assess(IN, GB, [i({ title: 'Camera drone' })], [i()], T0).verdict, 'blocked');
  assert.equal(assess(GB, { country: 'US' }, [i()], [i()], T0 + 200 * 864e5).verdict, 'blocked');
  const eu = assess({ country: 'DE' }, { country: 'FR' }, [i()], [i()], T0); assert(!eu.findings.some((f) => ['declare', 'eu-low'].includes(f.id)));
});
test('launch switch: closed countries cannot join or trade', () => {
  const all = RULES.open; RULES.open = ['IN'];
  try {
    const store = { get: () => null, put() {}, all: () => [] }, eng = Engine(store, { id: () => 'x' }), b = { name: 'Test', email: 't@example.com', city: 'City', postcode: '123456', street: '1 Road', adult: true }, i = [{ title: 'Pan', description: '', category: 'home', condition: 'used', valueInr: 9 }];
    assert.throws(() => eng.member({ ...b, country: 'GB' }), /not open/); assert.equal(eng.member({ ...b, country: 'IN' }).country, 'IN');
    assert.equal(assess({ country: 'IN' }, { country: 'GB' }, i, i, T0).verdict, 'blocked'); assert.equal(assess({ country: 'IN' }, { country: 'IN' }, i, i, T0).verdict, 'clear');
  } finally { RULES.open = all; }
});
test('shipping estimate uses volumetric weight; import tax rules', () => {
  const light = [{ weightKg: 1, l: 50, w: 40, h: 30, valueInr: 1000 }]; assert.equal(estimate(light, { country: 'IN' }, { country: 'IN' }).kg, 12);
  assert.equal(importTax(light, 20, { country: 'IN' }, { country: 'GB' }).tax, 204); assert.equal(importTax(light, 20, { country: 'DE' }, { country: 'FR' }), null); assert.equal(importTax(light, 20, { country: 'GB' }, { country: 'AU' }).tax, 0);
});
test('live carrier quotes: parsed, converted, sorted; failures fall back', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; delete process.env.SHIPPO_TOKEN; });
  const it = [{ id: 'x', title: 'Bowl', l: 10, w: 10, h: 10, weightKg: 1, valueInr: 450 }], A = { id: 'a', country: 'IN' }, B = { id: 'b', country: 'GB' };
  assert.equal(await shipping.quote(it, A, B), null);
  process.env.SHIPPO_TOKEN = 'test'; let sent;
  globalThis.fetch = async (u, o) => (String(u).includes('goshippo') ? ((sent = JSON.parse(o.body)), Response.json({ rates: [{ provider: 'X', amount: '50', currency: 'GBP' }, { provider: 'Y', amount: '30', currency: 'USD' }] })) : Response.json({ rates: { USD: 1, GBP: 0.8, INR: 90 } }));
  const r = await shipping.quote(it, A, B); assert.deepEqual(r.map((x) => [x.carrier, x.inr, x.live]), [['Y', 2700, true], ['X', 5625, true]]); assert.equal(sent.customs_declaration.items[0].value_amount, '5.00');
  shipping.clear(); globalThis.fetch = async () => new Response('', { status: 500 }); assert.equal(await shipping.quote(it, A, B), null);
});
test('Shiprocket: domestic only, volumetric weight, common couriers, token refresh, unreadable prices dropped', async (t) => {
  const real = globalThis.fetch; process.env.SHIPROCKET_EMAIL = 'api@example.com'; process.env.SHIPROCKET_PASSWORD = 'x'; shipping.clear();
  t.after(() => { globalThis.fetch = real; delete process.env.SHIPROCKET_EMAIL; delete process.env.SHIPROCKET_PASSWORD; shipping.clear(); });
  const it = [{ id: '1', l: 50, w: 40, h: 30, weightKg: 1 }, { id: '2', l: 10, w: 10, h: 10, weightKg: 0.2 }], A = { id: 'a', country: 'IN', postcode: '560001' }, B = { id: 'b', country: 'IN', postcode: '682001' };
  let logins = 0; const weights = [];
  globalThis.fetch = async (u, o) => { u = new URL(u); if (u.pathname.endsWith('/login')) return Response.json({ token: 't' + ++logins }); if (o.headers.Authorization === 'Bearer t1') return new Response('', { status: 401 });
    assert.equal(u.searchParams.get('pickup_postcode'), '560001'); weights.push(u.searchParams.get('weight')); const big = +u.searchParams.get('weight') > 5;
    return Response.json({ data: { available_courier_companies: [{ courier_name: 'Delhivery', rate: big ? 600 : 62.5, estimated_delivery_days: '4' }, { courier_name: 'NoPrice', rate: null }, ...(big ? [] : [{ courier_name: 'SmallOnly', rate: 40 }])] } }); };
  const r = await shipping.quote(it, A, B); assert.deepEqual(r.map((x) => [x.carrier, x.inr, x.days, x.live]), [['Delhivery', 663, 4, true]]); assert.equal(logins, 2); assert.deepEqual(weights.sort(), ['0.50', '12.00']);
  assert.equal(await shipping.quote(it, A, { id: 'c', country: 'GB', postcode: 'LS1' }), null);
});
test('Indian members need a valid PIN code; domestic estimate is in rupees', () => {
  const { eng } = mk(() => T0), b = { name: 'Test', email: 't@example.com', country: 'IN', city: 'Kochi', street: '1 Road', adult: true };
  assert.throws(() => eng.member({ ...b, postcode: '01234' }), /PIN code/); assert.equal(eng.member({ ...b, postcode: '682 001' }).postcode, '682001');
  assert.equal(estimate([{ weightKg: 2, l: 10, w: 10, h: 10 }], { country: 'IN' }, { country: 'IN' }).inr, 230);
});
test('same-city members can meet instead of shipping; others cannot', () => {
  const { eng, m } = mk(() => T0), t = between(eng, m.asha, m.dev); sign(eng, m.asha, t.id); sign(eng, m.dev, t.id);
  assert.throws(() => eng.ship(m.asha, t.id, { meet: true }), /same city/);
  const b = { country: 'IN', postcode: '560001', street: '1 Road', adult: true }, x = eng.member({ ...b, name: 'Xa', email: 'x@example.com', city: 'Mysuru' }), y = eng.member({ ...b, name: 'Ya', email: 'y@example.com', city: 'mysuru ' });
  const it = { title: 'Brass lamp', description: 'A solid brass lamp', category: 'home', condition: 'used', weightKg: 1, l: 10, w: 10, h: 10, valueInr: 500, wants: 'Books' };
  const p = eng.propose(x, { give: [eng.addItem(x, it).id], want: [eng.addItem(y, it).id] }); sign(eng, x, p.id); sign(eng, y, p.id);
  assert.throws(() => eng.received(x, p.id), status(409)); eng.ship(x, p.id, { meet: true }); eng.received(x, p.id); assert.equal(eng.received(y, p.id).status, 'complete');
});
test('pilot city: decided by PIN code, name made uniform; scorecard counts swaps', () => {
  assert(!PILOT || RULES.cities[PILOT]); assert(!TEST_PINS || TEST_PINS.every((p) => /^\d{6}$/.test(p))); const { eng, m } = mk(() => T0); RULES.city = 'Pune';
  try {
    const b = { name: 'Test', email: 't@example.com', country: 'IN', city: 'poona', street: '1 Road', adult: true };
    assert.throws(() => eng.member({ ...b, postcode: '560001' }), /starting in Pune/); assert.equal(eng.member({ ...b, postcode: '411001' }).city, 'Pune');
    RULES.city = 'Kochi'; assert.throws(() => eng.member({ ...b, postcode: '682555' }), /outside the pilot/); assert.equal(eng.member({ ...b, postcode: '682001' }).city, 'Kochi');
    RULES.testPins = ['682042']; assert.throws(() => eng.member({ ...b, postcode: '682001' }), /campus test/); assert.equal(eng.member({ ...b, postcode: '682 042' }).postcode, '682042'); RULES.testPins = null;
  } finally { RULES.city = RULES.testPins = null; }
  const t = between(eng, m.asha, m.dev); sign(eng, m.asha, t.id); sign(eng, m.dev, t.id); for (const x of [m.asha, m.dev]) eng.ship(x, t.id, { carrier: 'India Post', tracking: 'EX12345' });
  assert.equal(eng.stats().swapsCompleted, 0); eng.received(m.asha, t.id); eng.received(m.dev, t.id); assert.equal(eng.stats().swapsCompletedLast90Days, 1);
});
test('wanted board: free of money, limited, answered by an ordinary two-member offer', () => {
  let at = T0; const { eng, m } = mk(() => at), w = { need: 'Scientific calculator', details: '', category: 'electronics' };
  assert.throws(() => eng.addWant(m.asha, { ...w, budget: 500 }), /never money/); assert.throws(() => eng.addWant(m.asha, { ...w, details: 'can pay Rs 500' }), /barter only/); assert.throws(() => eng.addWant(m.asha, { ...w, need: 'Old pistol' }), /weapons/);
  const x = eng.addWant(m.asha, w); eng.addWant(m.asha, w); eng.addWant(m.asha, w); assert.throws(() => eng.addWant(m.asha, w), /3 open/);
  assert.throws(() => eng.closeWant(m.dev, x.id), status(404)); assert(!JSON.stringify(eng.wants()).includes('example.com') && !JSON.stringify(eng.wants()).includes('valueInr'));
  const mine = eng.items().find((i) => i.owner.id === m.dev.id), seen = eng.wants(m.dev).find((v) => v.id === x.id), t = eng.propose(m.dev, { give: [mine.id], want: [seen.gives[0].id] }); assert.deepEqual([t.a, t.b], [m.dev.id, m.asha.id]);
  eng.closeWant(m.asha, x.id); assert.equal(eng.wants().filter((v) => v.owner.id === m.asha.id).length, 2); at += 31 * 864e5; assert.equal(eng.wants().filter((v) => v.owner.id === m.asha.id).length, 0); eng.addWant(m.asha, w);
  for (const i of eng.items(m.asha).filter((i) => i.owner.id === m.asha.id)) eng.withdraw(m.asha, i.id); assert.equal(eng.wants().filter((v) => v.owner.id === m.asha.id).length, 0); assert.throws(() => eng.addWant(m.asha, w), /List an item first/);
});
test('track record counts different partners from completed swaps only', () => {
  const { eng, m } = mk(() => T0), rec = (x) => { const t = between(eng, m.asha, m.dev); return (t.a === x.id ? t.A : t.B).partners; }, base = { description: 'A solid brass lamp', category: 'home', condition: 'used', weightKg: 1, l: 10, w: 10, h: 10, valueInr: 20, wants: 'Books' };
  for (let n = 1; n <= 2; n++) { const g = eng.addItem(m.asha, { ...base, title: 'Lamp ' + n }), w = eng.addItem(m.dev, { ...base, title: 'Vase ' + n }), t = eng.propose(m.asha, { give: [g.id], want: [w.id] }); if (n === 1) assert.equal(rec(m.asha), 0);
    sign(eng, m.asha, t.id); sign(eng, m.dev, t.id); for (const x of [m.asha, m.dev]) eng.ship(x, t.id, { carrier: 'India Post', tracking: 'EX12345' }); eng.received(m.asha, t.id); eng.received(m.dev, t.id); }
  assert.equal(rec(m.asha), 1); assert.equal(rec(m.dev), 1); assert.throws(() => eng.member({ partners: ['x'] }), /not accepted/);
});
