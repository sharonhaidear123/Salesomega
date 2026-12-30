// Concept page. Every figure comes from the live counter and every status from rules.js, so the page cannot claim more than is true.
{
  const R = RULES, $ = (i) => document.getElementById(i), el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || '' });
  const now = R.open.length > 1 ? 3 : R.testPins ? 0 : R.city ? 1 : 2;
  ['One campus area', 'One city', 'All of India', 'Between countries'].forEach((t, i) => $('stages').append(el('li', t, i < now ? 'done' : i === now ? 'now' : '')));
  const place = [`one area of ${R.city}`, R.city, 'India'][now], names = R.open.map((c) => R.countries[c].name);
  $('where').textContent = now === 3 ? `Members in ${names.join(', ')} can join.` : `Only people in ${place}${now < 2 ? ', India,' : ''} can join today. Everyone else is welcome to follow along.`;
  for (const [code, c] of Object.entries(R.countries).sort(([a], [b]) => R.open.includes(b) - R.open.includes(a))) {
    const tr = el('tr', ''), td = el('td', ''); td.style.textAlign = 'left';
    td.append(el('span', !R.open.includes(code) ? 'Not open yet' : now < 2 ? 'Pilot' : 'Open', 'tag' + (R.open.includes(code) ? '' : ' doc'))); tr.append(el('td', c.name), td); $('list').append(tr);
  }
  fetch('/api/stats').then((r) => (r.ok ? r.json() : Promise.reject())).then((s) => {
    for (const [n, one, many] of [[s.swapsCompleted, 'swap completed', 'swaps completed'], [s.members, 'member', 'members'], [s.itemsAvailable, 'item available now', 'items available now'], [s.problemsReported, 'open problem reported', 'open problems reported']]) {
      const d = el('div', ''); d.append(el('div', n.toLocaleString(), 'price'), el('div', n === 1 ? one : many)); $('figures').append(d);
    }
    $('asof').textContent = 'Counted by the site on ' + new Date().toLocaleDateString(undefined, { dateStyle: 'long' }) + '.';
  }).catch(() => { $('asof').textContent = 'Live figures are not available right now.'; });
}
