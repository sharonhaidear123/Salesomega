// Static site: page list, security headers, ad settings. Shared by server.js and scripts/build.js.
const fs = require('node:fs'), path = require('node:path'), RULES = require('./rules.js'), root = path.join(__dirname, '..'), r = (f) => fs.readFileSync(path.join(root, f));
const base = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Strict-Transport-Security': 'max-age=31536000' };
const STRICT = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";
const ADS = "default-src 'self' https:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: https:; frame-src https:; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";
function site(env) {
  const client = /^ca-pub-\d{10,20}$/.test(env.ADSENSE_CLIENT || '') ? env.ADSENSE_CLIENT : null, slot = /^\d{5,20}$/.test(env.ADSENSE_SLOT || '') ? env.ADSENSE_SLOT : null, ads = !!(client && slot);
  const html = 'text/html; charset=utf-8', js = 'text/javascript; charset=utf-8', page = (f, withAds) => ({ body: r('public/' + f), type: html, csp: withAds && ads ? ADS : STRICT });
  const f = {
    '/': page('index.html', true), '/how-it-works': page('how-it-works.html', true), // may carry ads
    '/app': page('index.html', false), '/privacy': page('privacy.html', false), '/terms': page('terms.html', false), // never carry ads
    '/app.js': { body: r('public/app.js'), type: js }, '/ads.js': { body: r('public/ads.js'), type: js }, '/quantum.js': { body: r('public/quantum.js'), type: js }, '/rules.js': { body: r('lib/rules.js'), type: js },
    '/config.js': { body: Buffer.from(`globalThis.SITE=${JSON.stringify({ ads: ads ? { client, slot } : null })};\n`), type: js },
    '/style.css': { body: r('public/style.css'), type: 'text/css; charset=utf-8' }, '/archivo.woff2': { body: r('public/archivo.woff2'), type: 'font/woff2' },
    '/robots.txt': { body: Buffer.from('User-agent: *\nDisallow: /api/\nDisallow: /app\n'), type: 'text/plain' },
  };
  if (RULES.conceptPage) { f['/concept'] = page('concept.html', false); f['/concept.js'] = { body: r('public/concept.js'), type: js }; }
  if (ads) f['/ads.txt'] = { body: Buffer.from(`google.com, ${client.slice(3)}, DIRECT, f08c47fec0942fa0\n`), type: 'text/plain' };
  for (const x of Object.values(f)) x.headers = { ...base, ...(x.csp ? { 'Content-Security-Policy': x.csp } : {}) };
  return f;
}
module.exports = { site };
