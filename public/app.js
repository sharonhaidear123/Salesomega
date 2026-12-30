{
const $ = (s, r = document) => r.querySelector(s), app = $('#app'), R = RULES, C = R.countries, OPEN = Object.entries(C).filter(([k]) => R.open.includes(k)), HOME = OPEN.length === 1 ? OPEN[0][1].name : null, PLACE = R.testPins ? `${R.city} ${R.testPins.join(', ')}` : R.city || HOME;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
// A reply that is not JSON did not come from our server. Say what actually happened, with a code the owner can look up.
const outage = (status, raw) => {
  const code = /error code: (\d{4})/i.exec(raw)?.[1] || /\b(1027|1101|1102)\b/.exec(raw)?.[1];
  if (code === '1027') return 'Salesomega has reached its free limit for today. It reopens by 5:30 am IST. Nothing you agreed is lost.';
  if ([200, 404, 405].includes(status) && !code) return `The pages are online but the Salesomega server is not running (code ${status}). The owner needs to check the deployment.`;
  return `Salesomega is briefly unavailable (code ${code || status}). Try again in a few minutes.`;
};
const live = async (method, path, body) => { const r = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); const raw = await r.text(); let j = null; try { j = JSON.parse(raw); } catch { } if (!j) throw new Error(outage(r.status, raw)); if (!r.ok) throw new Error(j.error); return j; };
const api = globalThis.PREVIEW ? PREVIEW.api : live;
let me = null, state = { cat: '', q: '', sigma: '0.10', share: 0.05 };
const toast = (m) => { const t = $('#toast'); t.textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => (t.textContent = ''), 6000); };
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN'), day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const opts = (o, sel) => o.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
const cats = Object.entries(R.categories).map(([k, v]) => [k, v.name]), conds = [['new', 'New'], ['like-new', 'Like new'], ['used', 'Used']], cname = Object.fromEntries(conds);
const STATUS = { open: 'Under discussion', agreed: 'Agreed', complete: 'Complete', cancelled: 'Cancelled', disputed: 'Problem reported' };

/* pictures */
const K = '#c9995f', B = '#1f4fa3', D = '#12306b', V = '#d7263d', W = '#fff';
const ART = {
  clothing: `<path d="M30 20l20 8 20-8 24 16-12 18-10-6v46H28V48l-10 6L6 36z" fill="${V}"/><path d="M28 62h44M28 76h44" stroke="${W}" stroke-width="5"/>`,
  electronics: `<rect x="8" y="26" width="84" height="56" rx="6" fill="${D}"/><circle cx="42" cy="54" r="21" fill="${W}"/><circle cx="42" cy="54" r="6" fill="${V}"/><path d="M80 34v26l-14 10" stroke="${K}" stroke-width="5" fill="none"/>`,
  home: `<path d="M10 40h80c0 26-16 42-40 42S10 66 10 40z" fill="${K}"/><path d="M10 40h80v9H11z" fill="${B}"/><path d="M36 82h28v7H36z" fill="${D}"/>`,
  books: `<rect x="14" y="20" width="18" height="68" fill="${V}"/><rect x="34" y="14" width="16" height="74" fill="${B}"/><rect x="52" y="24" width="14" height="64" fill="${K}"/><path d="M70 28l15-4 12 62-15 3z" fill="${D}"/>`,
  tools: `<path d="M22 88l-9-9 42-42c-5-14 8-28 22-23L65 26l3 10 10 3 12-12c5 14-9 27-23 22z" fill="${D}"/><circle cx="22" cy="79" r="4" fill="${W}"/>`,
  sports: `<path d="M50 16l44 70H6z" fill="${V}"/><path d="M50 16l20 70H34z" fill="${D}"/><path d="M50 16v70" stroke="${K}" stroke-width="3"/>`,
  toys: `<path d="M10 66V36h26v14h40V30h12v36z" fill="${V}"/><path d="M14 40h16v12H14z" fill="${W}"/><circle cx="26" cy="74" r="11" fill="${D}"/><circle cx="52" cy="76" r="9" fill="${D}"/><circle cx="76" cy="76" r="9" fill="${D}"/>`,
  music: `<path d="M46 40c-14-4-22 8-16 18-14 6-12 34 14 34s34-22 22-34c8-8 0-22-20-18z" fill="${K}"/><path d="M58 50L86 12l6 5-28 38z" fill="${D}"/><path d="M36 76l26-28" stroke="${W}" stroke-width="3"/>`,
  art: `<rect x="12" y="16" width="76" height="70" fill="${K}"/><rect x="20" y="24" width="60" height="54" fill="${W}"/><path d="M20 78l22-30 14 16 8-9 16 23z" fill="${B}"/><circle cx="66" cy="38" r="7" fill="${V}"/>`,
  jewellery: `<circle cx="50" cy="64" r="25" fill="none" stroke="${K}" stroke-width="8"/><path d="M34 14h32l10 13-26 24-26-24z" fill="${V}"/>`,
  food: `<rect x="24" y="26" width="52" height="62" rx="5" fill="${V}"/><rect x="24" y="44" width="52" height="24" fill="${W}"/><rect x="28" y="14" width="44" height="12" fill="${D}"/>`,
  plants: `<path d="M50 62c-30 0-34-22-32-38 22 0 32 14 32 38zm0-6c0-24 12-34 32-36 0 22-8 36-32 36z" fill="#3b8250"/><path d="M28 60h44l-7 30H35z" fill="${K}"/>`,
  beauty: `<rect x="34" y="42" width="32" height="46" fill="${D}"/><path d="M40 42V22l20-10v30z" fill="${V}"/>`,
};
const pic = (i) => `<div class="pic">${i.photo ? `<img loading="lazy" alt="${esc(i.title)}" src="${esc(globalThis.PREVIEW ? PREVIEW.photo(i.id) : '/api/photo/' + i.id)}">` : `<svg viewBox="0 0 100 100" role="img" aria-label="${esc(R.categories[i.category].name)}">${ART[i.category]}</svg>`}</div>`;
const parcel = (x, y, s) => `<g transform="translate(${x} ${y})"><path d="M0 30L70 0l80 24-68 34z" fill="#dcb27c"/><path d="M0 30l82 28v86L0 112z" fill="#c9995f"/><path d="M82 58l68-34v84l-68 36z" fill="#a87a43"/><path d="M36 15l80 26v84M36 42v84" stroke="${W}" stroke-width="4" fill="none"/><path d="M8 62l24 8v26L8 88z" fill="${W}"/><text x="12" y="86" font-size="15" font-weight="800" fill="${D}" transform="skewY(18) translate(0 -5)">${s}</text></g>`;
const HERO = `<svg viewBox="0 0 560 290" role="img" aria-label="Two parcels crossing between two members"><rect width="560" height="290" fill="${D}"/><path d="M0 232h560v58H0z" fill="#0c2350"/><path d="M130 62C210 8 350 8 430 62" fill="none" stroke="${W}" stroke-width="5" stroke-dasharray="14 9"/><path d="M438 70l-26-4 17-20z" fill="${V}"/><path d="M430 254C350 290 210 290 130 254" fill="none" stroke="${W}" stroke-width="5" stroke-dasharray="14 9"/><path d="M122 246l26 3-16 21z" fill="${V}"/>${parcel(50, 84, 'A')}${parcel(360, 84, 'B')}</svg>`;
const ARROWS = `<svg viewBox="0 0 54 54" aria-hidden="true"><path d="M6 18h38l-9-9M48 36H10l9 9" stroke="${V}" stroke-width="5" fill="none"/></svg>`;

/* views */
const record = (o) => (o.partners ? `Swapped with ${o.partners} ${o.partners === 1 ? 'member' : 'members'}` : 'New here, no swaps yet');
const itemCard = (i, extra) => `<article class="item">${pic(i)}<h3>${esc(i.title)}</h3><p>${esc(i.description)}</p><p class="mute">${cname[i.condition]}, ${i.weightKg} kg. ${esc(i.owner.name)}, ${esc(C[i.owner.country].name)}<br>${record(i.owner)}</p><p><b>Wants:</b> ${esc(i.wants)}</p>${extra}</article>`;
const V_ = {
  async market() {
    const all = await api('GET', '/items');
    app.innerHTML = `<div class="hero"><div class="in"><div><h1>Swap what you have for what you need</h1><p>${R.city ? `Now ${R.testPins ? 'testing' : 'starting'} in ${esc(PLACE)}. Find ${R.testPins ? 'someone on campus' : 'a neighbour'} who has what you want, meet, and swap. No money, no fees.` : HOME ? `Two members in ${esc(HOME)}, two parcels, no money. Shipping and the law are checked before anyone agrees.` : 'Two members, two parcels, no money. Shipping, import tax and the law of both countries are checked before anyone agrees.'}</p><a class="btn" href="#list">List an item</a></div>${HERO}</div></div><div class="stripe"></div>
    <div class="wrap"><div class="bar"><label>Search<input id="q" type="search" value="${esc(state.q)}" placeholder="Tent, violin, books"></label><label>Category<select id="cat">${opts([['', 'All categories'], ...cats], state.cat)}</select></label></div><div id="match"></div><div class="items" id="grid"></div><div class="ad"></div></div>`;
    const draw = () => { const q = state.q.toLowerCase(), l = all.filter((i) => i.status === 'available' && (!state.cat || i.category === state.cat) && (i.title + i.description + i.wants).toLowerCase().includes(q));
      $('#grid').innerHTML = l.map((i) => itemCard(i, me && i.owner.id === me.id ? `<button class="alt" data-act="withdraw" data-id="${i.id}">Withdraw my item</button>` : `<a class="btn" href="#offer-${i.id}">Offer a swap</a>`)).join('') || '<p>No items match. Clear the search, or list the first one.</p>'; };
    const m = matches(all); if (m.length) $('#match').innerHTML = `<h2>Likely matches for you</h2>${m.map(([mine, t, both]) => `<a class="row" href="#offer-${t.id}-${mine.id}"><span>Your <b>${esc(mine.title)}</b> for <b>${esc(t.title)}</b><br><small>${both ? 'You each want what the other has' : `${esc(t.owner.name)} wants: ${esc(t.wants)}`}</small></span><span class="tag">Offer</span></a>`).join('')}<h2 style="margin-top:36px">Everything on the market</h2>`;
    globalThis.showAd?.($('.ad'));
    $('#q').oninput = (e) => { state.q = e.target.value; draw(); }; $('#cat').onchange = (e) => { state.cat = e.target.value; draw(); }; draw();
  },
  async wanted() {
    const [ws, all] = await Promise.all([api('GET', '/wants'), api('GET', '/items')]), stock = me ? all.filter((i) => i.owner.id === me.id && i.status === 'available') : [], left = (w) => Math.max(1, Math.ceil((w.until - Date.now()) / 864e5));
    const row = (w) => { const own = me && w.owner.id === me.id, hit = !own && stock.find((i) => fits(w.need, i));
      return `<div class="row"><span><b>${esc(w.need)}</b>${w.details ? `<br>${esc(w.details)}` : ''}<br><small>${own ? `Your request. Closes in ${left(w)} ${left(w) === 1 ? 'day' : 'days'}.${w.gives.length ? '' : ' Hidden until you list an item.'}` : `${esc(w.owner.name)} can give: ${w.gives.map((g) => esc(g.title)).join(', ')}. ${record(w.owner)}.`}${hit ? ` <b>You listed ${esc(hit.title)}.</b>` : ''}</small></span>${own ? `<button class="alt" data-act="closewant" data-id="${w.id}">Close</button>` : `<a class="btn" href="#offer-${w.gives[0].id}${hit ? '-' + hit.id : ''}">I have this</a>`}</div>`; };
    app.innerHTML = `<div class="wrap"><h1>Wanted</h1><p>Say what you need and let people who have it come to you. Asking is free, and so is answering.</p><div class="cols"><section><h2>What people need</h2>${ws.map(row).join('') || '<p>No requests yet. Post the first one.</p>'}</section><section><h2>Post what you need</h2>${!me ? '<p>Members can post requests.</p><a class="btn" href="#join">Join or sign in</a>' : !stock.length ? '<p>List an item first, so people who have what you need can choose something in return.</p><a class="btn" href="#list">List an item</a>' : `<form data-form="want"><label>What do you need?<input id="w-n" name="need" required minlength="3" maxlength="80" placeholder="Scientific calculator"></label><br><label>Details (optional)<textarea id="w-d" name="details" maxlength="300"></textarea></label><br><label>Category<select id="w-c" name="category">${opts(cats)}</select></label><br><button>Post request</button><p class="mute" style="margin-top:10px">It stays up for 30 days. You can have 3 at a time.</p></form>`}</section></div></div>`;
  },
  async list() {
    app.innerHTML = `<div class="wrap"><h1>List an item</h1><p>There is no price field. Say what you have and what you would take for it.</p><form class="g" data-form="item">
    <label class="full">Title<input name="title" id="f-title" required maxlength="80"></label><label class="full">Description<textarea name="description" id="f-desc" required minlength="10" maxlength="1000"></textarea></label>
    <label>Category<select name="category" id="f-cat">${opts(cats)}</select></label><label>Condition<select name="condition" id="f-cond">${opts(conds)}</select></label><label>What you want in return<input name="wants" id="f-wants" required maxlength="200"></label>
    <label>Packed weight (kg)<input name="weightKg" id="f-kg" type="number" step="0.05" min="0.05" max="30" required></label><label>Length (cm)<input name="l" id="f-l" type="number" min="1" max="150" required></label><label>Width (cm)<input name="w" id="f-w" type="number" min="1" max="150" required></label><label>Height (cm)<input name="h" id="f-h" type="number" min="1" max="150" required></label>
    <label>${HOME ? 'Market value for tax records (₹)' : 'Market value for customs (₹)'}<input name="valueInr" id="f-v" type="number" min="1" max="500000" required><small>Not a price. ${HOME ? 'Tax law can require it.' : 'Customs and tax law require it.'} Only your trade partner sees it.</small></label>
    <label>Photo (optional)<input name="photo" id="f-photo" type="file" accept="image/*"><small>Any size. We shrink it to under ${R.photoMaxBytes / 1000} KB before it is sent.</small></label><div class="full"><button>List item</button></div></form></div>`;
  },
  async offer(id, pre) {
    const all = await api('GET', '/items'), t = all.find((i) => i.id === id); if (!t) throw new Error('That item is no longer available.');
    const mine = all.filter((i) => i.owner.id === me.id && i.status === 'available'), theirs = all.filter((i) => i.owner.id === t.owner.id && i.status === 'available');
    app.innerHTML = `<div class="wrap"><h1>Offer ${esc(t.owner.name)} a swap</h1>${mine.length ? pickForm('offer', '', mine, theirs, pre ? [pre] : [], [id]) : '<p>You need an available item to offer.</p><a class="btn" href="#list">List an item</a>'}</div>`;
  },
  async trades() {
    const ts = await api('GET', '/trades');
    app.innerHTML = `<div class="wrap"><h1>My trades</h1>${ts.map((t) => { const [g, w, o] = t.me === 'a' ? [t.give, t.want, t.B] : [t.want, t.give, t.A]; const turn = t.status === 'open' && !t.ok[t.me];
      return `<a class="row" href="#trade-${t.id}"><span><b>${g.map((i) => esc(i.title)).join(', ')}</b> for <b>${w.map((i) => esc(i.title)).join(', ')}</b><br><small>With ${esc(o.name)}, ${esc(C[o.country].name)}. ${day(t.at)}</small></span><span class="tag">${turn ? 'Your turn' : STATUS[t.status]}</span></a>`; }).join('') || '<p>No trades yet. Find something on the market and offer one of your items for it.</p><a class="btn" href="#market">Open the market</a>'}</div>`;
  },
  async trade(id) {
    const t = await api('GET', '/trades/' + id), s = t.me, o = s === 'a' ? 'b' : 'a', you = s === 'a' ? t.A : t.B, them = s === 'a' ? t.B : t.A, [g, w] = s === 'a' ? [t.give, t.want] : [t.want, t.give];
    const mine = t.law.findings.filter((f) => f.party === s || f.party === 'both'), theirs = t.law.findings.filter((f) => f.party === o), blocked = t.law.verdict === 'blocked', open = t.status === 'open';
    const src = (f) => (f.src ? `<a href="${esc(f.src)}" target="_blank" rel="noopener">Source</a>` : '<small>General legal knowledge, to be confirmed by a lawyer</small>'), nm = (f) => (f.country ? (C[f.country]?.name || R.sanctioned[f.country] || f.country) : HOME || 'Both countries');
    const block = (title, list) => `<div><h2 class="sub">${title}</h2>${list.map((i) => `${pic(i)}<h3 style="margin-top:10px">${esc(i.title)}</h3><p class="mute">${cname[i.condition]}, ${i.weightKg} kg, ${i.l} x ${i.w} x ${i.h} cm. ${HOME ? 'Market value' : 'Customs value'} ${inr(i.valueInr)}</p>`).join('')}</div>`;
    const act = [];
    if (open && t.ok[s]) act.push(`<div class="note"><p>You accepted. Waiting for ${esc(them.name)}.</p></div>`);
    if (t.status === 'agreed') {
      if (t.near && !t.shipped.a && !t.shipped.b) act.push(`<p>You are both in ${esc(you.city)}. Meet in a public place and swap for free, or ship below.</p><p><button data-act="meet" data-id="${id}">We will meet in person</button></p>`);
      if (!t.shipped[s]) act.push(`<form class="g" data-form="ship" data-id="${id}"><label>Carrier<input id="s-c" name="carrier" required></label><label>Tracking number<input id="s-t" name="tracking" required minlength="5"></label><div class="full"><button>I have shipped my parcel</button></div></form>`);
      if (t.shipped[o] && !t.received[s]) act.push(`<p>${t.shipped[o].tracking ? `${esc(them.name)} shipped with ${esc(t.shipped[o].carrier)}, tracking ${esc(t.shipped[o].tracking)}.` : 'You agreed to meet. Check the item before you confirm.'}</p><button data-act="received" data-id="${id}">I received their item</button>`);
      if (t.shipped[s] && !(t.shipped[o] && !t.received[s])) act.push(`<p>${t.received[s] ? `You have their item. Waiting for ${esc(them.name)} to confirm yours.` : `Your parcel is on its way. Waiting for ${esc(them.name)} to ship.`}</p>`);
    }
    const at = { open: 0, agreed: t.shipped.a && t.shipped.b ? 2 : 1, complete: 3 }[t.status], steps = at === undefined ? '' : `<ol class="steps">${['Both accept', t.near ? 'Ship or meet' : 'Both ship', 'Both confirm receipt'].map((x, n) => `<li class="${n < at ? 'done' : n === at ? 'now' : ''}"${n === at ? ' aria-current="step"' : ''}>${x}</li>`).join('')}</ol>`;
    app.innerHTML = `<div class="wrap"><p><a href="#trades">My trades</a></p><h1>You and ${esc(them.name)}</h1><p><span class="tag">${STATUS[t.status]}</span> <span class="mute">${esc(them.name)}: ${record(them).toLowerCase()}</span></p>${steps}
    <section class="swap">${block('You send', g)}${ARROWS}${block(`${esc(them.name)} sends`, w)}</section>
    <div class="cols"><div>
      <section><h2>Shipping</h2>${t.near ? `<div class="note"><p>You are both in ${esc(you.city)}. Meet in person and shipping costs nothing.</p></div>` : ''}<div id="ship"><p>Asking carriers for a quote.</p></div></section>
      <section><h2>${blocked ? 'This trade is not allowed' : 'Legal check for ' + esc([...new Set([C[you.country]?.name, C[them.country]?.name])].join(' and '))}</h2>
      <p><span class="tag ${blocked ? 'block' : t.law.verdict === 'documents' ? 'doc' : ''}">${{ blocked: 'Blocked', documents: 'Documents needed', clear: 'No barrier found in our rules' }[t.law.verdict]}</span></p>
      ${blocked ? t.law.findings.filter((f) => f.level === 'block').map((f) => `<div class="f"><b>${esc(nm(f))}</b><p>${esc(f.text)}</p></div>`).join('') : `<form data-form="accept" data-id="${id}">
        ${mine.map((f) => `<div class="f">${f.level === 'document' ? `<label>${esc(nm(f))}: document needed<p>${esc(f.text)}</p><input name="doc-${f.id}" id="doc-${f.id}" minlength="6" maxlength="120" required placeholder="Reference number"${open && !t.ok[s] ? '' : ' disabled'} value="${esc(t.ok[s]?.docs[f.id])}"></label>` : `<label class="check"><input type="checkbox" name="ack" id="ack-${f.id}" value="${f.id}" required${t.ok[s] ? ' checked' : ''}${open && !t.ok[s] ? '' : ' disabled'}><span><b>${esc(nm(f))}.</b> ${esc(f.text)}</span></label>`}${f.id === 'own' ? '' : src(f)}</div>`).join('')}
        ${open && !t.ok[s] ? '<button>Accept this swap</button>' : ''}</form>`}
      ${theirs.length ? `<details><summary>What ${esc(them.name)} must confirm</summary>${theirs.map((f) => `<div class="f"><b>${esc(nm(f))}${f.level === 'document' ? ': document needed' : ''}</b><p>${esc(f.text)}</p></div>`).join('')}</details>` : ''}
      <p class="mute" style="margin-top:14px">Rules reviewed ${esc(R.reviewed)}. Document references are recorded as you type them; Salesomega does not verify them with the authority. This screening is not legal advice.</p></section>
    </div><div>
      ${act.length ? `<section><h2>Next step</h2>${act.join('')}</section>` : ''}
      ${them.street ? `<section><h2>Send your parcel to</h2><p>${esc(them.name)}<br>${esc(them.street)}<br>${esc(them.city)} ${esc(them.postcode)}<br>${esc(C[them.country].name)}</p><button class="alt" data-act="agreement" data-id="${id}">Show barter agreement</button><div id="agr"></div></section>` : ''}
      <section><h2>Messages</h2><div class="chat">${t.chat.map((c) => `<p class="${c.s === s ? 'me' : ''}">${esc(c.text)}</p>`).join('') || '<span class="mute">No messages yet.</span>'}</div><form data-form="say" data-id="${id}"><label>Message ${esc(them.name)}<input name="text" id="say" required maxlength="500"></label><button style="margin-top:8px" class="alt">Send</button></form></section>
      <section><h2>History</h2>${t.log.map((l) => `<div class="f"><small>${day(l.at)}</small><br>${l.who ? esc(l.who === s ? 'You' : them.name) + ' ' : ''}${esc(l.what)}</div>`).join('')}</section>
      ${open ? `<button class="alt" data-act="change" data-id="${id}">Change the items</button> ` : ''}${['open', 'agreed'].includes(t.status) && !t.shipped.a && !t.shipped.b ? `<button class="link" data-act="cancel" data-id="${id}">Cancel trade</button>` : ''}
      ${t.status === 'agreed' ? `<details><summary>Report a problem</summary><form data-form="problem" data-id="${id}"><label>What went wrong?<textarea id="prob" name="text" required minlength="10" maxlength="500"></textarea></label><button class="alt">Send report</button></form></details>` : ''}
    </div></div><div id="change"></div></div>`;
    api('GET', `/trades/${id}/quotes`).then((q) => {
      const leg = (l, title, mineLeg) => { const b = l.options[0]; return `<div><h3>${title}</h3><p class="price">${inr(b.inr)}</p><p>${esc(b.carrier)}, ${esc(b.service)}${b.days ? `, ${esc(b.days)} days` : ''}</p>${l.options.slice(1).map((x) => `<p class="mute">${esc(x.carrier)} ${esc(x.service)}: ${inr(x.inr)}</p>`).join('')}${l.tax ? `<p>${mineLeg ? esc(them.name) + ' pays' : 'You pay'} on arrival: about ${inr(l.tax.tax)} ${esc(l.tax.name)}. ${esc(l.tax.note)}</p>` : HOME ? '' : '<p>No customs on this route.</p>'}</div>`; };
      const el = $('#ship'); if (!el) return; const est = !q.a.options[0].live || !q.b.options[0].live;
      el.innerHTML = `<div class="g">${leg(q[s], 'Your parcel, paid by you', true)}${leg(q[o], `Their parcel, paid by ${esc(them.name)}`, false)}</div>${est ? '<div class="note warn"><p>Planning estimate, not a carrier price. Live prices appear once a carrier account is connected.</p></div>' : `<p class="mute">Live prices, ${new Date(q.at).toLocaleTimeString()}, at Salesomega's account rate. Booking on your own may cost a little more or less.</p>`}<p class="mute">Each member pays their own carrier directly. Salesomega never handles the money.</p>`;
    }).catch((e) => { const el = $('#ship'); if (el) el.textContent = e.message; });
  },
  async join() {
    app.innerHTML = `<div class="wrap"><div class="cols"><section><h1>Join Salesomega</h1><form class="g" data-form="join">${R.inviteOnly ? '<label class="full">Invite code<input id="j-i" name="invite" required autocomplete="off" autocapitalize="characters" spellcheck="false"><small>Salesomega is in a small test. Ask the person who invited you.</small></label>' : ''}<label>Name<input id="j-n" name="name" required maxlength="40" autocomplete="name"></label><label>Email<input id="j-e" name="email" type="email" required autocomplete="email"></label><label>Password<input id="j-p" name="password" type="password" minlength="10" required autocomplete="new-password"><small>At least 10 characters.</small></label><label>Country<select id="j-c" name="country">${opts(OPEN.map(([k, v]) => [k, v.name]))}</select></label><label>Street address<input id="j-s" name="street" required autocomplete="address-line1"></label><label>City<input id="j-ci" name="city" required${R.city ? ` value="${esc(R.city)}" readonly` : ''}></label><label>${HOME === 'India' ? 'PIN code' : 'Postcode'}<input id="j-pc" name="postcode" required>${R.city ? `<small>${R.testPins ? 'Campus test: only' : 'Must start with'} ${esc(R.pins.join(' or '))}.</small>` : ''}</label><label class="check full"><input id="j-a" type="checkbox" name="adult" required><span>I am 18 or older.</span></label><div class="full"><button>Create account</button></div></form></section>
    <section><h2>Already a member?</h2><form data-form="login"><label>Email<input id="l-e" name="email" type="email" required autocomplete="email"></label><br><label>Password<input id="l-p" name="password" type="password" required autocomplete="current-password"></label><br><button class="alt">Sign in</button></form></section></div></div>`;
  },
  async industries() {
    const Q = QUANTUM, run = [...Q.runs[state.sigma]].sort((a, b) => b.p.quantum - a.p.quantum), S = Object.fromEntries(Q.source.sectors.map((s) => [s.name, s])), pc = (x) => (x > 0.999 ? '>99.9%' : (x * 100).toFixed(x > 0.995 ? 1 : 0) + '%'), lc = (bn) => { const v = (bn * R.inrPerUsd) / 1000; return v.toFixed(v < 10 ? 2 : 1); }, goods = run.filter((r) => S[r.name].ships);
    app.innerHTML = `<div class="wrap"><h1>${[0, 1, 2].map((k) => { const n = goods[k].name; return esc(k && !/^[A-Z]{2}/.test(n) ? n.toLowerCase() : n); }).join(', ').replace(/, ([^,]*)$/, ' and $1')} are likeliest to grow by half by ${Q.meta.year}</h1><p>Chance that each Indian industry reaches at least ${Q.meta.hurdle} times its base-year size by ${Q.meta.year}, if it follows the IBEF forecast with uncertainty around it. The headline names industries whose goods can be shipped as parcels.</p>
    <p style="margin-bottom:6px"><b>Assumed yearly uncertainty</b></p><div class="seg" role="group" aria-label="Assumed yearly uncertainty">${Object.keys(Q.runs).map((k) => `<button data-act="sigma" data-id="${k}" aria-pressed="${k === state.sigma}">${Math.round(k * 100)}%</button>`).join('')}</div>
    <div class="key"><span><i></i>Quantum estimate</span><span><i class="r"></i>Classical Monte Carlo, same number of samples</span></div>
    <section>${run.map((r) => `<div class="pr" tabindex="0" data-tip="${esc(`${r.name}\nQuantum ${(r.p.quantum * 100).toFixed(2)}%\nClassical ${(r.p.classical * 100).toFixed(2)}%\nExact ${(r.p.exact * 100).toFixed(2)}%`)}"><span class="n">${esc(r.name)}</span><span class="t"><i style="width:${r.p.quantum * 100}%"></i><u style="left:${r.p.classical * 100}%"></u></span><b>${pc(r.p.quantum)}</b></div>`).join('')}</section>
    <section><h2>Expected size, and what a sliver of barter would mean</h2><label style="max-width:460px">Share of each industry moving by barter: <span id="so" aria-live="polite">${state.share}%</span><input id="share" type="range" min="0.01" max="1" step="0.01" value="${state.share}"><small>Your assumption. No published source gives this share.</small></label>
    <div class="scroll"><table><thead><tr><th>Industry</th><th>Base, ₹ lakh crore</th><th>IBEF growth a year</th><th>Expected ${Q.meta.year}, ₹ lakh crore</th><th>90% range, ₹ lakh crore</th><th>Barter, ₹ crore</th></tr></thead><tbody>${run.map((r) => `<tr><td><a href="${esc(S[r.name].url)}" target="_blank" rel="noopener">${esc(r.name)}</a></td><td>${lc(S[r.name].base)} (${S[r.name].baseYear})</td><td>${(r.growth * 100).toFixed(1)}%</td><td>${lc(r.mean.quantum)}</td><td>${lc(r.low)} to ${lc(r.high)}</td><td data-m="${r.mean.quantum}"></td></tr>`).join('')}</tbody></table></div><p class="mute" style="margin-top:12px">IBEF publishes these in US dollars. Converted at ₹${R.inrPerUsd} to the dollar (${R.rateDate}) for every year, so future exchange-rate changes are not included. ₹1 lakh crore is ₹1 trillion.</p></section>
    <section class="cols"><div><h2>For probabilities, the quantum method needs fewer samples</h2><p>Typical error when estimating a 30% probability. Lower is better.</p><svg id="sc" style="width:100%;height:300px" role="img" aria-label="Error falls faster for quantum amplitude estimation than for classical Monte Carlo"></svg><details><summary>Show the numbers</summary><table><thead><tr><th>Samples</th><th>Quantum error</th><th>Classical error</th></tr></thead><tbody>${Q.scaling.map((x) => `<tr><td>${x.calls.toLocaleString()}</td><td>${x.quantum.toFixed(5)}</td><td>${x.classical.toFixed(5)}</td></tr>`).join('')}</tbody></table></details></div>
    <div><h2>How to read this</h2><p>The circuits are real: ${Q.meta.qubits} qubits, maximum-likelihood amplitude estimation. They ran on a quantum computer simulator, not on quantum hardware. Today's hardware is too noisy for circuits this deep (${Q.meta.depth.toLocaleString()} gate layers).</p><p>With equal samples, the quantum probabilities above had about a fifth of the classical error. For the average sizes in the table, the two methods were about equal.</p><p>Better arithmetic cannot make the forecast more certain. The result still rests on the IBEF figures and the uncertainty you choose above.</p><p>${esc(Q.source.method)} Base years differ and industries overlap, so do not add them up.</p><details><summary>Industries left out</summary>${Object.entries(Q.source.excluded).map(([k, v]) => `<p><b>${esc(k)}.</b> ${esc(v)}</p>`).join('')}</details></div></section><div class="ad"></div></div>`;
    globalThis.showAd?.($('.ad'));
    const calc = () => { $('#so').textContent = state.share + '%'; app.querySelectorAll('[data-m]').forEach((c) => (c.textContent = Math.round(c.dataset.m * state.share * R.inrPerUsd).toLocaleString('en-IN'))); };
    $('#share').oninput = (e) => { state.share = +e.target.value; calc(); }; calc(); scale();
  },
  async rules() {
    const all = OPEN.flatMap(([, c]) => [...(c.ack || []), ...(c.docs || [])].filter((x) => !HOME || x[3] === 'any')).filter((x) => x[2]).length;
    app.innerHTML = `<div class="wrap"><h1>Goods for goods, and nothing else</h1><div class="g" style="margin-bottom:40px"><div><h2 class="sub">No money</h2><p>There is no price, payment or balance field anywhere. Listings and messages that mention money are refused.</p></div><div><h2 class="sub">Two members</h2><p>Every trade has exactly two parties. Nobody else can join, see or change it.</p></div><div><h2 class="sub">Both must agree</h2><p>If either side changes an item, both must accept again.</p></div><div><h2 class="sub">${HOME ? 'Lawful' : 'Lawful in both places'}</h2><p>A trade that breaks a rule we hold cannot be accepted.${HOME ? ` Both members must be in ${esc(PLACE)}. ${R.testPins ? 'Other areas' : R.city ? 'Other cities' : 'Cross-border swaps'} are closed for now.` : ' Countries without reviewed rules are closed.'}</p></div></div>
    <h2>${HOME ? 'Open today' : 'Countries open today'}</h2>${OPEN.map(([k, c]) => `<details class="f"><summary><b>${esc(c.name)}</b></summary><p>Exchange contracts: ${esc(c.contract)}.</p>${[...(HOME ? [] : c.docs || []).map((x) => ['Document: ' + x[1], x[2]]), ...(c.ack || []).filter((x) => !HOME || x[3] === 'any').map((x) => [x[1], x[2]]), ...(HOME ? [] : c.block || []).map((x) => ['Blocked: ' + x[1]])].map(([t, s]) => `<p>${esc(t)} ${s ? `<a href="${esc(s)}" target="_blank" rel="noopener">Source</a>` : ''}</p>`).join('')}</details>`).join('')}
    <h2 style="margin-top:40px">Never allowed</h2><p>${R.prohibited.map((x) => esc(x[0])).join('; ')}.</p><p class="mute">Rules reviewed ${esc(R.reviewed)}${HOME ? '' : `; cross-border trades pause automatically after ${R.maxAgeDays} days without a new review`}. Rules citing a source: ${all}. The rest, including the contract law and the banned list, were drafted from general legal knowledge. A lawyer ${HOME ? 'in ' + esc(HOME) : 'in each country'} should confirm all of them before launch.</p></div>`;
  },
};
// Does a wish mention this item or its category?
const stop = new Set('and the for with any good two one set all from size full new old used item items'.split(' '));
const words = (s) => new Set((s.toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !stop.has(w)).map((w) => w.replace(/(es|s)$/, '')));
const fits = (wish, i) => { const W = words(wish); return [...words(i.title + ' ' + R.categories[i.category].name)].some((w) => W.has(w)); };
// Pairs one of my items with someone else's when the wish lists overlap. Two-way matches come first.
function matches(all) {
  if (!me) return [];
  const live = all.filter((i) => i.status === 'available'), out = [];
  for (const m of live.filter((i) => i.owner.id === me.id)) for (const t of live) if (t.owner.id !== me.id && fits(t.wants, m)) out.push([m, t, fits(m.wants, t)]);
  return out.sort((a, b) => b[2] - a[2]).slice(0, 3);
}
function pickForm(kind, id, mine, theirs, g, w) {
  const l = (list, n, sel) => list.map((i) => `<label class="check"><input type="checkbox" name="${n}" id="${n}-${i.id}" value="${i.id}"${sel.includes(i.id) ? ' checked' : ''}><span><b>${esc(i.title)}</b><br><small>${cname[i.condition]}, ${i.weightKg} kg</small></span></label>`).join('');
  return `<form data-form="${kind}" data-id="${id}"><div class="g"><div><h2>You give</h2>${l(mine, 'give', g)}</div><div><h2>You receive</h2>${l(theirs, 'want', w)}</div></div><p>Up to five items each. No money can be added to balance a swap.</p><button>${kind === 'offer' ? 'Send offer' : 'Send changed swap'}</button></form>`;
}
function scale() {
  const svg = $('#sc'); if (!svg) return; const W0 = svg.clientWidth, H = 300, d = QUANTUM.scaling, L = 58, Rr = 92, lx = (v) => L + ((Math.log10(v) - 3) / 1.6) * (W0 - L - Rr), ly = (v) => 12 + ((Math.log10(0.02) - Math.log10(v)) / (Math.log10(0.02) - Math.log10(0.0003))) * (H - 52);
  const line = (k, c, n) => `<polyline fill="none" stroke="${c}" stroke-width="2" points="${d.map((p) => lx(p.calls) + ',' + ly(p[k])).join(' ')}"/>${d.map((p) => `<circle cx="${lx(p.calls)}" cy="${ly(p[k])}" r="4.5" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="${lx(p.calls)}" cy="${ly(p[k])}" r="14" fill="transparent" data-tip="${n}\n${p.calls.toLocaleString()} samples\nError ${p[k].toFixed(5)}"/>`).join('')}<text x="${lx(d.at(-1).calls) + 12}" y="${ly(d.at(-1)[k]) + 5}">${n}</text>`;
  svg.innerHTML = `<g font-size="13" fill="#53607a">${[0.01, 0.001].map((v) => `<path d="M${L} ${ly(v)}H${W0 - Rr}" stroke="#d5dbe7"/><text x="${L - 8}" y="${ly(v) + 4}" text-anchor="end">${v}</text>`).join('')}${[1000, 10000].map((v) => `<text x="${lx(v)}" y="${H - 18}" text-anchor="middle">${v.toLocaleString()}</text>`).join('')}<text x="${(L + W0 - Rr) / 2 + 20}" y="${H - 3}" text-anchor="middle">Samples</text></g><g font-size="14" fill="#14203a">${line('classical', '#d7263d', 'Classical')}${line('quantum', '#1f4fa3', 'Quantum')}</g>`;
}
const ro = new ResizeObserver(() => scale()); ro.observe(app);

/* routing */
async function draw(top = true) {
  const [name, id, x] = (location.hash.slice(1) || 'market').split('-'), v = V_[name] ? name : 'market';
  // Private screens live at /app, which never loads ads or third-party code.
  const priv = ['list', 'offer', 'trades', 'trade', 'join'].includes(v); if (!globalThis.PREVIEW && priv !== (location.pathname === '/app')) return location.replace((priv ? '/app#' : '/#') + location.hash.slice(1));
  document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + (v === 'trade' ? 'trades' : v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (globalThis.PREVIEW) PREVIEW.who($('#who'), me); else $('#who').innerHTML = me ? `<span>${esc(me.name)}</span><button class="link" data-act="logout">Sign out</button>` : '<a class="btn alt" href="#join">Join or sign in</a>';
  if (!me && ['list', 'offer', 'trades', 'trade'].includes(v)) return (location.hash = '#join');
  if (me && v === 'join') return (location.hash = '#market');
  try { await V_[v](id, x); } catch (e) { app.innerHTML = `<div class="wrap"><h1>That did not work</h1><p>${esc(e.message)}</p><a class="btn" href="#market">Open the market</a></div>`; }
  if (top) scrollTo(0, 0);
}
// Phone photos are several megabytes. Shrink to at most 1200 px and always under the 300 KB limit.
async function shrink(file) {
  const b = await createImageBitmap(file).catch(() => { throw new Error('That file is not a photo this browser can open. Try a JPEG or PNG.'); });
  for (const side of [1200, 900, 600]) {
    const k = Math.min(1, side / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.55]) { const u = c.toDataURL('image/jpeg', q); if ((u.length * 3) / 4 < R.photoMaxBytes) return u; }
  }
  throw new Error('That photo is too detailed. Try another one.');
}
const go = (h) => (location.hash === h ? draw() : (location.hash = h));
const F = {
  async item(f, d) { const b = Object.fromEntries(d); delete b.photo; const p = f.photo.files[0]; if (p) b.photo = await shrink(p); await api('POST', '/items', b); toast('Listed.'); go('#market'); },
  async want(f, d) { await api('POST', '/wants', Object.fromEntries(d)); toast('Posted. People who have it can now offer you a swap.'); draw(false); },
  async offer(f, d) { const t = await api('POST', '/trades', { give: d.getAll('give'), want: d.getAll('want') }); go('#trade-' + t.id); },
  async change(f, d) { await api('POST', `/trades/${f.dataset.id}/revise`, { give: d.getAll('give'), want: d.getAll('want') }); toast('Changed. Both of you must accept again.'); draw(); },
  async accept(f, d) { const docs = {}; for (const [k, v] of d) if (k.startsWith('doc-')) docs[k.slice(4)] = v; const t = await api('POST', `/trades/${f.dataset.id}/accept`, { acks: d.getAll('ack'), docs }); toast(t.status === 'agreed' ? 'Agreed. You can both ship now.' : 'Accepted. Now it is their turn.'); draw(); },
  async ship(f, d) { await api('POST', `/trades/${f.dataset.id}/ship`, Object.fromEntries(d)); draw(); },
  async say(f, d) { await api('POST', `/trades/${f.dataset.id}/say`, Object.fromEntries(d)); draw(false); },
  async problem(f, d) { await api('POST', `/trades/${f.dataset.id}/problem`, Object.fromEntries(d)); toast('Reported.'); draw(); },
  async join(f, d) { const b = Object.fromEntries(d); b.adult = f.adult.checked; me = (await api('POST', '/join', b)).me; go('#market'); },
  async login(f, d) { me = (await api('POST', '/login', Object.fromEntries(d))).me; go('#market'); },
};
const A = {
  async closewant(id) { await api('POST', `/wants/${id}/close`, {}); toast('Request closed.'); draw(false); },
  async withdraw(id) { await api('POST', `/items/${id}/withdraw`, {}); toast('Withdrawn.'); draw(false); },
  async received(id) { await api('POST', `/trades/${id}/received`, {}); draw(); },
  async meet(id) { await api('POST', `/trades/${id}/ship`, { meet: true }); toast('Agree a time and a public place in Messages.'); draw(); },
  async cancel(id) { await api('POST', `/trades/${id}/cancel`, {}); toast('Trade cancelled.'); draw(); },
  async agreement(id) { $('#agr').innerHTML = `<pre>${esc((await api('GET', `/trades/${id}/agreement`)).text)}</pre>`; },
  async change(id) { const t = await api('GET', '/trades/' + id), all = (await api('GET', '/items')).filter((i) => i.status === 'available'), o = t[t.me === 'a' ? 'B' : 'A'], ids = (x) => x.map((i) => i.id), [g, w] = t.me === 'a' ? [t.give, t.want] : [t.want, t.give]; $('#change').innerHTML = '<h2>Change the items</h2>' + pickForm('change', id, all.filter((i) => i.owner.id === me.id), all.filter((i) => i.owner.id === o.id), ids(g), ids(w)); $('#change').scrollIntoView(); },
  async sigma(id) { state.sigma = id; draw(false); },
  async logout() { await api('POST', '/logout', {}); me = null; go('#market'); },
};
document.addEventListener('submit', async (e) => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); const b = f.querySelector('button'); if (b) b.disabled = true; try { await F[f.dataset.form](f, new FormData(f)); } catch (x) { toast(x.message); } if (b) b.disabled = false; });
document.addEventListener('click', async (e) => { const b = e.target.closest('[data-act]'); if (!b) return; try { await A[b.dataset.act](b.dataset.id); } catch (x) { toast(x.message); } });
let tip; const showTip = (e) => { const t = e.target.closest?.('[data-tip]'); if (!t) { tip?.remove(); tip = null; return; } if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; document.body.append(tip); } tip.textContent = t.dataset.tip; const r = t.getBoundingClientRect(), x = e.clientX ?? r.left + 200, y = e.clientY ?? r.bottom; tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - 230)) + 'px'; tip.style.top = Math.min(y + 14, innerHeight - 110) + 'px'; };
document.addEventListener('pointermove', showTip); document.addEventListener('focusin', showTip);
addEventListener('hashchange', () => draw());
if (R.conceptPage && !globalThis.PREVIEW) { const a = document.createElement('a'); a.href = '/concept'; a.textContent = 'Concept'; document.querySelector('footer').append(a); }
globalThis.SALESOMEGA = { refresh: async () => { me = (await api('GET', '/me')).me; draw(false); } };
api('GET', '/me').then((r) => { me = r.me; }).catch(() => {}).then(() => draw());
}
