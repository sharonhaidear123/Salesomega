// Live carrier quotes and exchange rates. Without credentials the engine falls back to labelled planning estimates.
const env = process.env, cache = new Map();
async function call(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
async function memo(key, ms, fn) { const c = cache.get(key); if (c && c.t > Date.now() - ms) return c.v; const v = await fn(); if (cache.size > 5000) cache.clear(); cache.set(key, { t: Date.now(), v }); return v; }
const rates = () => memo('fx', 36e5, async () => (await call('https://open.er-api.com/v6/latest/USD')).rates);
async function toInr(amount, cur) { if (cur === 'INR') return amount; const r = await rates(); if (!r[cur] || !r.INR) throw new Error('No exchange rate for ' + cur); return (amount / r[cur]) * r.INR; }
const chargeable = (i) => Math.max(i.weightKg, (i.l * i.w * i.h) / 5000);

// Shiprocket (India domestic: Delhivery, Blue Dart, DTDC and others behind one account). https://apidocs.shiprocket.in
// SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD belong to an API user, not the main login. Tokens last 10 days.
const SR = 'https://apiv2.shiprocket.in/v1/external/';
const srToken = () => memo('sr-token', 9 * 864e5, async () => { const t = (await call(SR + 'auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: env.SHIPROCKET_EMAIL, password: env.SHIPROCKET_PASSWORD }) })).token; if (!t) throw new Error('Shiprocket gave no token'); return t; });
async function shiprocket(items, from, to, retry = true) {
  try {
    const token = await srToken(), pin = (m) => String(m.postcode).replace(/\s/g, '');
    // Volumetric weight is worked out here, so the quote is right whether or not the API reads dimensions.
    const lists = await Promise.all(items.map(async (i) => {
      const q = new URLSearchParams({ pickup_postcode: pin(from), delivery_postcode: pin(to), cod: 0, weight: Math.max(0.5, chargeable(i)).toFixed(2) });
      const r = await call(SR + 'courier/serviceability/?' + q, { headers: { Authorization: 'Bearer ' + token } });
      return new Map((r.data?.available_courier_companies || []).filter((c) => c.courier_name && Number(c.rate) > 0).map((c) => [c.courier_name, { rate: Number(c.rate), days: Number(c.estimated_delivery_days) || null }]));
    }));
    // Only couriers that can carry every item in the parcel set.
    return [...lists[0].keys()].filter((n) => lists.every((l) => l.has(n))).map((n) => ({ carrier: n, service: 'via Shiprocket', amount: +lists.reduce((s, l) => s + l.get(n).rate, 0).toFixed(2), currency: 'INR', days: lists.reduce((d, l) => Math.max(d, l.get(n).days || 0), 0) || null }));
  } catch (e) { if (retry && / 401$/.test(e.message)) { cache.delete('sr-token'); return shiprocket(items, from, to, false); } throw e; }
}

// Shippo: https://docs.goshippo.com (many carriers behind one key)
async function shippo(items, from, to) {
  const r0 = await rates(), usd = (v) => (v / r0.INR).toFixed(2); // customs value is declared in US dollars
  const H = { Authorization: 'ShippoToken ' + env.SHIPPO_TOKEN, 'Content-Type': 'application/json' };
  const adr = (m) => ({ name: m.name, street1: m.street, city: m.city, zip: m.postcode, country: m.country, email: m.email });
  const body = { address_from: adr(from), address_to: adr(to), async: false,
    parcels: items.map((i) => ({ length: String(i.l), width: String(i.w), height: String(i.h), distance_unit: 'cm', weight: String(i.weightKg), mass_unit: 'kg' })) };
  if (from.country !== to.country) body.customs_declaration = { contents_type: 'OTHER', contents_explanation: 'Barter exchange of goods', non_delivery_option: 'RETURN', certify: true, certify_signer: from.name,
    items: items.map((i) => ({ description: i.title, quantity: 1, net_weight: String(i.weightKg), mass_unit: 'kg', value_amount: usd(i.valueInr), value_currency: 'USD', origin_country: from.country })) };
  const r = await call('https://api.goshippo.com/shipments/', { method: 'POST', headers: H, body: JSON.stringify(body) });
  return r.rates.map((x) => ({ carrier: x.provider, service: x.servicelevel?.name || '', amount: +x.amount, currency: x.currency, days: x.estimated_days ?? null }));
}
// DHL Express MyDHL API: https://developer.dhl.com
async function dhl(items, from, to) {
  const d = new Date(Date.now() + 864e5 * 2).toISOString().slice(0, 10);
  const auth = { Authorization: 'Basic ' + Buffer.from(env.DHL_USER + ':' + env.DHL_PASS).toString('base64') };
  let total = null; // the GET endpoint prices one piece at a time
  for (const i of items) {
    const q = new URLSearchParams({ accountNumber: env.DHL_ACCOUNT, originCountryCode: from.country, originPostalCode: from.postcode, originCityName: from.city, destinationCountryCode: to.country, destinationPostalCode: to.postcode, destinationCityName: to.city, weight: i.weightKg, length: i.l, width: i.w, height: i.h, plannedShippingDate: d, isCustomsDeclarable: String(from.country !== to.country), unitOfMeasurement: 'metric' });
    const p = (await call('https://express.api.dhl.com/mydhlapi/rates?' + q, { headers: auth })).products?.[0], price = p?.totalPrice?.find((x) => x.price > 0);
    if (!price) return [];
    if (total && total.currency !== price.priceCurrency) return [];
    total = { carrier: 'DHL Express', service: p.productName, amount: +(price.price + (total?.amount || 0)).toFixed(2), currency: price.priceCurrency, days: p.deliveryCapabilities?.totalTransitDays ?? null };
  }
  return total ? [total] : [];
}
const providers = (from, to) => { const home = from?.country === 'IN' && to?.country === 'IN', any = !from;
  return [(any || home) && env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD && shiprocket, (any || !home) && env.SHIPPO_TOKEN && shippo, (any || !home) && env.DHL_USER && env.DHL_PASS && env.DHL_ACCOUNT && dhl].filter(Boolean); };

async function quote(items, from, to) {
  const ps = providers(from, to); if (!ps.length) return null;
  return memo('q' + JSON.stringify([items.map((i) => i.id), from.id, to.id]), 6e5, async () => {
    const got = (await Promise.allSettled(ps.map((p) => p(items, from, to)))).flatMap((r) => { if (r.status === 'rejected') console.error('carrier quote failed:', r.reason.message); return r.value || []; });
    const out = []; for (const q of got) try { out.push({ ...q, live: true, inr: Math.round(await toInr(q.amount, q.currency)) }); } catch (e) { console.error(e.message); }
    if (!out.length) return null;
    return out.sort((a, b) => a.inr - b.inr).slice(0, 4);
  });
}
module.exports = { quote, providers, clear: () => cache.clear() };
