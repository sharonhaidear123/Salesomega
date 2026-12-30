// Trade engine. Runs unchanged in the server and in the browser preview.
(function (root) {
  const RULES = typeof module !== 'undefined' ? require('./rules.js') : root.RULES;
  class Err extends Error { constructor(status, message) { super(message); this.status = status; } }
  const bad = (m) => { throw new Err(400, m); };

  /* ---------- no-money guard ---------- */
  const CUR = '(?:[$€£₹¥]|\\b(?:rs\\.?|inr|usd|eur|gbp|aud|cad|sgd|rupees?|dollars?|euros?|pounds? sterling|quid|bucks)(?![a-z]))';
  const MONEY = [
    new RegExp(CUR + '\\s*\\d', 'i'), new RegExp('\\d[\\d,.]*\\s*(?:k|lakh|crore)?\\s*' + CUR, 'i'),
    /\b(cash|paypal|venmo|zelle|gpay|google pay|phonepe|paytm|upi|western union|moneygram|bank transfer|wire transfer|iban|ifsc|credit card|debit card|bitcoin|btc|usdt|ethereum|crypto)\b/i,
    /\bpay (me|you|extra|the (rest|difference|balance))\b/i, /\b(send|transfer|give)( me| you)? (the (difference|balance)|extra money)\b/i, /\b(for sale|selling price|asking price|top[- ]?up|money)\b/i,
    /\b[\w.-]{2,}@(ok\w+|ybl|paytm|upi|ibl|axl)\b/i,
  ];
  const hasMoney = (s) => MONEY.some((r) => r.test(String(s).normalize('NFKC')));
  const noMoney = (s, where) => { if (hasMoney(s)) bad(`Salesomega is barter only. Remove the mention of money or payment from the ${where}.`); };
  const only = (body, keys) => { // unknown fields (price, cash, currency...) are refused, not ignored
    if (!body || typeof body !== 'object' || Array.isArray(body)) bad('Invalid request.');
    for (const k of Object.keys(body)) if (!keys.includes(k)) bad(`Field "${k}" is not accepted. Trades contain goods only, never money.`);
  };
  const text = (v, name, min, max) => { v = String(v ?? '').trim(); if (v.length < min || v.length > max) bad(`${name} must be ${min} to ${max} characters.`); return v; };
  const num = (v, name, min, max) => { v = Number(v); if (!(v >= min && v <= max)) bad(`${name} must be between ${min} and ${max}.`); return v; };

  /* ---------- law of both countries ---------- */
  function assess(A, B, give, want, now = Date.now()) {
    const out = [], cross = A.country !== B.country;
    const add = (id, level, party, country, text, src = null) => { if (!out.some((f) => f.id === id && f.party === party)) out.push({ id, level, party, country, text, src }); };
    const CA = RULES.countries[A.country], CB = RULES.countries[B.country];
    for (const [m, c, p] of [[A, CA, 'a'], [B, CB, 'b']])
      if (!c) add('country-' + m.country, 'block', p, m.country, `${RULES.sanctioned[m.country] ? 'Trade with ' + RULES.sanctioned[m.country] + ' is restricted by sanctions.' : 'No reviewed rules exist for ' + m.country + ' yet, so trades there are refused.'}`);
    for (const [m, c, p] of [[A, CA, 'a'], [B, CB, 'b']]) if (c && !RULES.open.includes(m.country)) add('closed-' + m.country, 'block', p, m.country, `Trading is not open in ${c.name} yet.`);
    if (!CA || !CB) return finish(out);
    const age = (now - Date.parse(RULES.reviewed)) / 864e5;
    if (cross && age > RULES.maxAgeDays) add('stale', 'block', 'both', '', `The legal rules were last reviewed on ${RULES.reviewed}. Cross-border trades pause until they are reviewed again.`);
    // each leg: exporter -> importer
    for (const [exp, imp, items, ep, ip] of [[A, B, give, 'a', 'b'], [B, A, want, 'b', 'a']]) {
      const E = RULES.countries[exp.country], I = RULES.countries[imp.country], customs = cross && !(E.eu && I.eu);
      for (const [c, code, p, role] of [[E, exp.country, ep, 'export'], [I, imp.country, ip, 'import']]) {
        const applies = (w) => w === 'any' || (customs && (w === 'cross' || w === role || (w === 'import-used' && role === 'import' && items.some((i) => i.condition !== 'new'))));
        for (const [id, t, src, w] of c.ack || []) if (applies(w)) add(id, 'acknowledge', p, code, t, src);
        for (const [id, t, src, w] of c.docs || []) if (applies(w)) add(id, 'document', p, code, t, src);
        for (const [id, t, w, re] of c.block || []) if (applies(w) && items.some((i) => re.test(i.title + ' ' + i.description))) add(id, 'block', p, code, t);
      }
      for (const i of items) {
        const cat = RULES.categories[i.category];
        if (customs && cat.noCross) add('cat-' + i.category, 'block', ep, exp.country, cat.noCross);
        if (customs && cat.hold) add('hold-' + i.category, 'document', ep, exp.country, cat.hold);
        if (cat.battery) add('battery', 'acknowledge', ep, exp.country, 'Lithium batteries must travel inside the device, switched off, with the carrier\'s battery label. Loose or damaged batteries are refused.');
        if (customs && cat.wildlife) add('cites', 'acknowledge', ep, exp.country, 'I confirm the item contains no protected wood, ivory, shell or other CITES-listed material.');
      }
      if (customs) add('declare', 'acknowledge', ep, exp.country, 'I will complete the customs declaration (CN22, CN23 or commercial invoice) with the true market value and the word "barter".');
    }
    for (const p of ['a', 'b']) add('own', 'acknowledge', p, '', `I own these items outright, they are lawful in ${cross ? 'both countries' : CA.name}, and no money changes hands between us.`);
    return finish(out);
  }
  const finish = (f) => ({ verdict: f.some((x) => x.level === 'block') ? 'blocked' : f.some((x) => x.level === 'document') ? 'documents' : 'clear', findings: f });

  const photoBytes = (u) => { const d = u.slice(u.indexOf(',') + 1); return (d.length * 3) / 4 - (/=*$/.exec(d)[0].length); };

  /* ---------- shipping ---------- */
  const chargeable = (i) => Math.max(i.weightKg, (i.l * i.w * i.h) / 5000);
  const near = { 'NA-NA': 1, 'EU-EU': 1, 'OC-SE': 2, 'SA-SE': 2, 'EU-SA': 2, 'EU-NA': 2 };
  function estimate(items, from, to) { // planning rates, used only when no carrier answers
    const F = RULES.countries[from.country], T = RULES.countries[to.country];
    if (!F || !T) return null;
    const zone = from.country === to.country ? 0 : near[[F.region, T.region].sort().join('-')] ?? 3;
    const fx = RULES.inrPerUsd, [base, perKg] = from.country === 'IN' && zone === 0 ? [70, 80] : [[4, 1.2], [14, 5], [22, 8.5], [28, 11]][zone].map((x) => x * fx); // rupees
    const kg = items.reduce((s, i) => s + Math.max(0.5, Math.ceil(chargeable(i) * 2) / 2), 0);
    return { live: false, carrier: 'Planning estimate', service: ['Domestic', 'Regional', 'Continental', 'Long haul'][zone], inr: Math.round(base * items.length + perKg * kg), kg: +kg.toFixed(2), days: ['2-6', '4-8', '6-12', '7-14'][zone] };
  }
  function importTax(items, ship, from, to) {
    const F = RULES.countries[from.country], T = RULES.countries[to.country];
    if (from.country === to.country || (F.eu && T.eu)) return null;
    const value = items.reduce((s, i) => s + i.valueInr, 0);
    const tax = value <= (T.vatFrom || 0) * RULES.inrPerUsd ? 0 : (value + ship) * T.vat;
    return { value, name: T.vatName, rate: T.vat, tax: Math.round(tax), note: 'Customs duty is extra and depends on the tariff code.' };
  }
  function fitsCarrier(i) { return i.weightKg <= 30 && i.l + 2 * (i.w + i.h) <= 300 && Math.max(i.l, i.w, i.h) <= 150; }

  /* ---------- engine: store = {get(kind,id), put(kind,obj), all(kind)} ---------- */
  function Engine(store, { id, now = () => Date.now() }) {
    const get = (k, i) => store.get(k, i) || (() => { throw new Err(404, 'Not found.'); })();
    const first = (m) => ({ id: m.id, name: m.name, country: m.country, partners: (m.partners || []).length }); // partners: different members they completed a swap with
    const pubItem = (i, me) => { const { valueInr, ...r } = i; return { ...r, owner: first(get('member', i.owner)), ...(me && me.id === i.owner ? { valueInr } : {}) }; };
    const side = (t, me) => (t.a === me.id ? 'a' : t.b === me.id ? 'b' : (() => { throw new Err(404, 'Not found.'); })()); // outsiders learn nothing
    const log = (t, who, what) => t.log.push({ at: now(), who, what });
    const items = (ids) => ids.map((i) => get('item', i));

    const sameCity = (A, B) => A.country === B.country && A.city.toLowerCase() === B.city.toLowerCase();
    function view(t, me) {
      const s = side(t, me), A = get('member', t.a), B = get('member', t.b), give = items(t.give), want = items(t.want), sealed = t.status !== 'open' && t.status !== 'cancelled';
      const who = (m) => ({ ...first(m), ...(sealed ? { city: m.city, postcode: m.postcode, street: m.street, email: m.email } : {}) });
      const show = (i) => ({ ...pubItem(i), valueInr: i.valueInr, fits: fitsCarrier(i) });
      return { ...t, me: s, near: sameCity(A, B), A: who(A), B: who(B), give: give.map(show), want: want.map(show), law: assess(A, B, give, want, now()) };
    }
    function pick(ids, name) { if (!Array.isArray(ids) || !ids.length || ids.length > 5 || new Set(ids).size !== ids.length) bad(`Choose 1 to 5 different ${name}.`); return items(ids.map(String)); }
    function sides(meId, otherId, give, want) {
      const g = pick(give, 'items to give'), w = pick(want, 'items to receive');
      if (g.some((i) => i.owner !== meId)) bad('You can only give your own items.');
      if (w.some((i) => i.owner !== w[0].owner) || (otherId && w[0].owner !== otherId)) bad('A trade has exactly two members. All items you receive must belong to one other member.');
      if (w[0].owner === meId) bad('A trade needs two different members.');
      if ([...g, ...w].some((i) => i.status !== 'available')) bad('One of these items is no longer available.');
      return w[0].owner;
    }
    const step = (t, ok, msg) => { if (!ok) throw new Err(409, msg); return t; };

    const api = {
      member(b) {
        only(b, ['name', 'email', 'country', 'city', 'postcode', 'street', 'adult']);
        const m = { id: id(), name: text(b.name, 'Name', 2, 40), email: text(b.email, 'Email', 5, 120).toLowerCase(), country: String(b.country), city: text(b.city, 'City', 2, 60), postcode: text(b.postcode, 'Postcode', 3, 12), street: text(b.street, 'Street address', 3, 120), at: now() };
        if (!/^\S+@\S+\.\S+$/.test(m.email)) bad('Enter a valid email address.');
        if (!RULES.countries[m.country] || !RULES.open.includes(m.country)) bad('Membership is not open in that country yet.');
        if (m.country === 'IN' && !/^[1-9]\d{5}$/.test((m.postcode = m.postcode.replace(/\s/g, '')))) bad('Enter a 6-digit PIN code.');
        if (RULES.city) { // PIN decides, then the city name is made uniform so neighbours always match
          const starts = (p) => m.postcode.startsWith(p);
          if (!RULES.pins.some(starts) || RULES.pinExcept.some(starts)) bad(RULES.testPins ? `Salesomega is in a campus test, open only to PIN code ${RULES.testPins.join(', ')}.` : `Salesomega is starting in ${RULES.city}. Your PIN code is outside the pilot area.`);
          m.city = RULES.city;
        }
        if (b.adult !== true) bad('Members must be 18 or older.');
        noMoney(m.name, 'name');
        store.put('member', m); return m;
      },
      addItem(me, b) {
        only(b, ['title', 'description', 'category', 'condition', 'weightKg', 'l', 'w', 'h', 'valueInr', 'wants', 'photo']);
        const i = { id: id(), owner: me.id, status: 'available', at: now(), title: text(b.title, 'Title', 3, 80), description: text(b.description, 'Description', 10, 1000), wants: text(b.wants, 'What you want in return', 3, 200),
          category: String(b.category), condition: String(b.condition), weightKg: num(b.weightKg, 'Weight (kg)', 0.05, 30), l: num(b.l, 'Length (cm)', 1, 150), w: num(b.w, 'Width (cm)', 1, 150), h: num(b.h, 'Height (cm)', 1, 150), valueInr: num(b.valueInr, 'Market value (₹)', 1, 500000), photo: null };
        if (!Object.hasOwn(RULES.categories, i.category)) bad('Choose a category.');
        if (!['new', 'like-new', 'used'].includes(i.condition)) bad('Choose a condition.');
        if (!fitsCarrier(i)) bad('Too large for parcel carriers: length plus girth must be 300 cm or less.');
        const all = [i.title, i.description, i.wants].join(' \n ');
        for (const [name, re] of RULES.prohibited) if (re.test(all)) bad(`Not allowed on Salesomega: ${name}.`);
        noMoney(all, 'listing');
        if (b.photo) { if (!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(b.photo) || photoBytes(b.photo) >= RULES.photoMaxBytes) bad(`The photo must be a JPEG under ${RULES.photoMaxBytes / 1000} KB.`); i.photo = true; store.put('photo', { id: i.id, data: b.photo }); }
        store.put('item', i); return pubItem(i, me);
      },
      withdraw(me, iid) { const i = get('item', iid); if (i.owner !== me.id) throw new Err(404, 'Not found.'); step(i, i.status === 'available', 'This item is in a trade.'); i.status = 'withdrawn'; if (i.photo) { store.del('photo', i.id); i.photo = false; } store.put('item', i); return pubItem(i, me); },
      // Wanted board: say what you need and let others come to you. Answering one is an ordinary two-member offer.
      wants(me) {
        const stock = {}; for (const i of store.all('item')) if (i.status === 'available') (stock[i.owner] ??= []).push({ id: i.id, title: i.title });
        return store.all('want').filter((w) => w.until > now() && (stock[w.owner] || (me && me.id === w.owner))).sort((x, y) => y.at - x.at).slice(0, 200).map((w) => ({ ...w, owner: first(get('member', w.owner)), gives: (stock[w.owner] || []).slice(0, 5) }));
      },
      addWant(me, b) {
        only(b, ['need', 'details', 'category']);
        const w = { id: id(), owner: me.id, at: now(), until: now() + 30 * 864e5, need: text(b.need, 'What you need', 3, 80), details: text(b.details, 'Details', 0, 300), category: String(b.category) };
        if (!Object.hasOwn(RULES.categories, w.category)) bad('Choose a category.');
        for (const [name, re] of RULES.prohibited) if (re.test(w.need + ' \n ' + w.details)) bad(`Not allowed on Salesomega: ${name}.`);
        noMoney(w.need + ' \n ' + w.details, 'request');
        if (!store.all('item').some((i) => i.owner === me.id && i.status === 'available')) bad('List an item first, so people who have what you need can choose something in return.');
        const mine = store.all('want').filter((x) => x.owner === me.id); for (const x of mine) if (x.until <= now()) store.del('want', x.id);
        if (mine.filter((x) => x.until > now()).length >= 3) bad('You can have 3 open requests. Close one first.');
        store.put('want', w); return { ...w, owner: first(me) };
      },
      closeWant(me, wid) { const w = get('want', wid); if (w.owner !== me.id) throw new Err(404, 'Not found.'); store.del('want', wid); return { closed: true }; },
      stats() { // pilot scorecard: counts only, no personal data
        const T = store.all('trade'), done = T.filter((t) => t.status === 'complete'), at = (t) => Math.max(t.received.a, t.received.b), day90 = now() - 90 * 864e5;
        return { members: store.all('member').length, itemsAvailable: store.all('item').filter((i) => i.status === 'available').length, offers: T.length, swapsCompleted: done.length, swapsCompletedLast90Days: done.filter((t) => at(t) >= day90).length, problemsReported: T.filter((t) => t.status === 'disputed').length };
      },
      items(me) { return store.all('item').filter((i) => i.status === 'available' || (me && i.owner === me.id && i.status !== 'withdrawn')).sort((x, y) => y.at - x.at).slice(0, 500).map((i) => pubItem(i, me)); },
      trades(me) { return store.all('trade').filter((t) => t.a === me.id || t.b === me.id).sort((x, y) => y.at - x.at).map((t) => view(t, me)); },
      trade(me, tid) { return view(get('trade', tid), me); },
      propose(me, b) {
        only(b, ['give', 'want']);
        const other = sides(me.id, null, b.give, b.want);
        const t = { id: id(), a: me.id, b: other, give: b.give, want: b.want, status: 'open', ok: {}, shipped: {}, received: {}, log: [], chat: [], at: now() };
        log(t, 'a', 'proposed the swap'); store.put('trade', t); return view(t, me);
      },
      revise(me, tid, b) { // `give` and `want` are from the caller's point of view
        only(b, ['give', 'want']); const t = get('trade', tid), s = side(t, me); step(t, t.status === 'open', 'This trade is already settled.');
        sides(me.id, s === 'a' ? t.b : t.a, b.give, b.want);
        [t.give, t.want] = s === 'a' ? [b.give, b.want] : [b.want, b.give];
        t.ok = {}; log(t, s, 'changed the items; both must accept again'); store.put('trade', t); return view(t, me);
      },
      accept(me, tid, b, quotes) {
        only(b, ['acks', 'docs']); const t = get('trade', tid), s = side(t, me); step(t, t.status === 'open', 'This trade is already settled.');
        const v = view(t, me); step(t, v.law.verdict !== 'blocked', 'This trade is not lawful in both countries: ' + (v.law.findings.find((f) => f.level === 'block') || {}).text);
        step(t, [...v.give, ...v.want].every((i) => i.status === 'available'), 'One of these items is no longer available.');
        const docs = {};
        for (const f of v.law.findings.filter((f) => f.party === s || f.party === 'both')) {
          if (f.level === 'acknowledge' && !(b.acks || []).includes(f.id)) bad('Confirm every legal statement before accepting.');
          if (f.level === 'document') docs[f.id] = text((b.docs || {})[f.id], 'Document reference', 6, 120);
        }
        t.ok[s] = { at: now(), acks: b.acks, docs, quotes }; log(t, s, 'accepted');
        if (t.ok.a && t.ok.b) {
          t.status = 'agreed'; log(t, null, 'Both members accepted. The swap is binding and the items are reserved.');
          for (const i of items([...t.give, ...t.want])) { i.status = 'reserved'; store.put('item', i); }
        }
        store.put('trade', t); return view(t, me);
      },
      cancel(me, tid) {
        const t = get('trade', tid), s = side(t, me); step(t, ['open', 'agreed'].includes(t.status) && !t.shipped.a && !t.shipped.b, 'A parcel is already on its way, so this trade can no longer be cancelled.');
        if (t.status === 'agreed') for (const i of items([...t.give, ...t.want])) { i.status = 'available'; store.put('item', i); }
        t.status = 'cancelled'; log(t, s, 'cancelled the trade'); store.put('trade', t); return view(t, me);
      },
      ship(me, tid, b) { only(b, ['carrier', 'tracking', 'meet']); const t = get('trade', tid), s = side(t, me); step(t, t.status === 'agreed' && !t.shipped[s], 'Not ready to ship.');
        if (b.meet === true) { // same city: hand over in person, no carrier
          const A = get('member', t.a), B = get('member', t.b); step(t, sameCity(A, B), 'You are not in the same city.');
          for (const p of ['a', 'b']) t.shipped[p] ??= { carrier: 'In person', tracking: '', at: now() };
          log(t, s, 'chose to hand over in person'); store.put('trade', t); return view(t, me);
        } t.shipped[s] = { carrier: text(b.carrier, 'Carrier', 2, 40), tracking: text(b.tracking, 'Tracking number', 5, 40), at: now() }; log(t, s, 'shipped their parcel'); store.put('trade', t); return view(t, me); },
      received(me, tid) {
        const t = get('trade', tid), s = side(t, me), o = s === 'a' ? 'b' : 'a'; step(t, t.status === 'agreed' && t.shipped[o] && !t.received[s], 'The other parcel has not shipped yet.');
        t.received[s] = now(); log(t, s, 'confirmed receipt');
        if (t.received.a && t.received.b) { t.status = 'complete'; log(t, null, 'Swap complete.'); for (const i of items([...t.give, ...t.want])) { i.status = 'swapped'; store.put('item', i); }
          for (const [x, y] of [[t.a, t.b], [t.b, t.a]]) { const m = get('member', x); if (!(m.partners || []).includes(y)) { m.partners = [...(m.partners || []), y]; store.put('member', m); } } }
        store.put('trade', t); return view(t, me);
      },
      problem(me, tid, b) { only(b, ['text']); const t = get('trade', tid), s = side(t, me); step(t, t.status === 'agreed', 'Only an agreed trade can be reported.'); const why = text(b.text, 'Description', 10, 500); t.status = 'disputed'; log(t, s, 'reported a problem: ' + why); store.put('trade', t); return view(t, me); },
      say(me, tid, b) { only(b, ['text']); const t = get('trade', tid), s = side(t, me); const x = text(b.text, 'Message', 1, 500); noMoney(x, 'message'); if (t.chat.length >= 500) bad('This conversation is full.'); t.chat.push({ s, text: x, at: now() }); store.put('trade', t); return view(t, me); },
      // quoteFn(items, from, to) -> best quotes; default is the planning estimate
      async quotes(me, tid, quoteFn) {
        const t = get('trade', tid); side(t, me); const A = get('member', t.a), B = get('member', t.b);
        const leg = async (ids, from, to) => { const it = items(ids); const r = (quoteFn && (await quoteFn(it, from, to))) || [estimate(it, from, to)]; return { options: r, tax: importTax(it, r[0].inr, from, to) }; };
        const [a, b] = await Promise.all([leg(t.give, A, B), leg(t.want, B, A)]); return { at: now(), a, b };
      },
      agreement(me, tid) {
        const t = view(get('trade', tid), me); step(t, ['agreed', 'complete', 'disputed'].includes(t.status), 'The agreement exists once both members accept.');
        const list = (x) => x.map((i) => `  - ${i.title} (${i.condition}, ${i.weightKg} kg; market value for customs and tax only: ₹${i.valueInr.toLocaleString('en-IN')})`).join('\n');
        const C = (m) => RULES.countries[m.country];
        return { text: `BARTER AGREEMENT ${t.id}\n\nThis agreement has exactly two parties:\n(A) ${t.A.name}, ${t.A.street}, ${t.A.city} ${t.A.postcode}, ${C(t.A).name}\n(B) ${t.B.name}, ${t.B.street}, ${t.B.city} ${t.B.postcode}, ${C(t.B).name}\n\n1. A transfers to B:\n${list(t.give)}\n\n2. B transfers to A:\n${list(t.want)}\n\n3. No money. Neither party pays the other any sum. Each party pays its own carrier, and the taxes and duties its own country charges on what it receives.\n4. Each party warrants that it owns its items free of claims and that they may lawfully be sent, received and owned in both countries.\n5. Mandatory law of both countries applies. A: ${C(t.A).contract}. B: ${C(t.B).contract}.\n6. Ownership passes on delivery. Until then the sender bears the risk.\n\nAccepted by A: ${new Date(t.ok.a.at).toISOString()}\nAccepted by B: ${new Date(t.ok.b.at).toISOString()}\n${['a', 'b'].flatMap((p) => Object.entries(t.ok[p].docs).map(([k, v]) => `Document ${k} (${p.toUpperCase()}): ${v}`)).join('\n')}` };
      },
    };
    // one routing table for server and preview
    api.route = async (me, method, path, body, quoteFn) => {
      const [, r, i, act] = path.split('/'), k = method + ' ' + r + (i ? '/:id' : '') + (act ? '/' + act : '');
      if (k === 'GET items') return api.items(me);
      if (k === 'GET wants') return api.wants(me);
      if (k === 'GET stats') return api.stats();
      if (!me) throw new Err(401, 'Sign in first.');
      switch (k) {
        case 'POST items': return api.addItem(me, body);
        case 'POST items/:id/withdraw': return api.withdraw(me, i);
        case 'POST wants': return api.addWant(me, body);
        case 'POST wants/:id/close': return api.closeWant(me, i);
        case 'GET trades': return api.trades(me);
        case 'POST trades': return api.propose(me, body);
        case 'GET trades/:id': return api.trade(me, i);
        case 'GET trades/:id/quotes': return api.quotes(me, i, quoteFn);
        case 'GET trades/:id/agreement': return api.agreement(me, i);
        case 'POST trades/:id/revise': return api.revise(me, i, body);
        case 'POST trades/:id/accept': { const q = await api.quotes(me, i, quoteFn); return api.accept(me, i, body, q); }
        case 'POST trades/:id/cancel': return api.cancel(me, i);
        case 'POST trades/:id/ship': return api.ship(me, i, body);
        case 'POST trades/:id/received': return api.received(me, i);
        case 'POST trades/:id/problem': return api.problem(me, i, body);
        case 'POST trades/:id/say': return api.say(me, i, body);
      }
      throw new Err(404, 'Not found.');
    };
    return api;
  }
  const Core = { Engine, Err, assess, estimate, importTax, hasMoney, chargeable, RULES };
  if (typeof module !== 'undefined') module.exports = Core; else root.Core = Core;
})(globalThis);
