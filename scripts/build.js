// Writes dist/site for Cloudflare. Set ADSENSE_CLIENT and ADSENSE_SLOT first to switch ads on.
const fs = require('node:fs'), path = require('node:path'), { site } = require('../lib/site.js'), out = path.join(__dirname, '../dist/site');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
let h = ''; for (const [p, f] of Object.entries(site(process.env))) { fs.writeFileSync(path.join(out, p === '/' ? 'index.html' : /\.\w+$/.test(p) ? p : p + '.html'), f.body); h += p + '\n' + Object.entries(f.headers).map(([k, v]) => `  ${k}: ${v}\n`).join(''); }
fs.writeFileSync(path.join(out, '_headers'), h); console.log('Built', out);
