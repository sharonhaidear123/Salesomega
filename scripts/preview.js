// Builds dist/preview: one page that runs the real engine in the browser with fictional members. Nothing is sent or saved.
const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), r = (f) => fs.readFileSync(path.join(root, f), 'utf8'), out = path.join(root, 'dist/preview');
const adapter = `{
const rid=()=>Math.random().toString(16).slice(2,12)+Math.random().toString(16).slice(2,8),boot=(saved)=>{const d=saved?.d||{};
const store={get:(k,i)=>d[k]&&d[k][i]&&structuredClone(d[k][i]),put:(k,o)=>{(d[k]??={})[o.id]=structuredClone(o)},del:(k,i)=>{if(d[k])delete d[k][i]},all:k=>Object.values(d[k]||{}).map(x=>structuredClone(x))};
const eng=Core.Engine(store,{id:rid});if(!saved)seed(eng,store);let me=saved?.me||store.all('member')[0].id;
globalThis.PREVIEW={photo:i=>store.get('photo',i)?.data,api:async(m,p,b)=>p==='/me'?{me:store.get('member',me)}:structuredClone(await eng.route(store.get('member',me),m,p,b||{})),
who(el){el.innerHTML='<label>Preview as <select id="as" style="width:auto">'+store.all('member').map(x=>'<option value="'+x.id+'"'+(x.id===me?' selected':'')+'>'+x.name+', '+RULES.countries[x.country].name+'</option>').join('')+'</select></label>';el.querySelector('select').onchange=e=>{me=e.target.value;SALESOMEGA.refresh()}}};
globalThis.claude?.hot?.snapshot?.(()=>({d,me}))};
boot(globalThis.claude?.hot?.data);
}`;
const js = (s) => '<script>' + s.replace(/<\/script/gi, '<\\/script') + '</script>';
let html = r('public/index.html').replace('<link rel="stylesheet" href="style.css">', () => '<style>' + r('public/style.css') + '</style>')
  .replace(/<script src="config\.js">[\s\S]*<\/script>(?=<\/body>)/, () => [r('lib/rules.js'), r('lib/core.js'), r('lib/seed.js'), r('public/quantum.js'), adapter, r('public/app.js')].map(js).join('\n'))
  .replace(/<a href="(how-it-works|privacy|terms)">[^<]*<\/a>/g, '').replace('<main', '<div role="region" aria-label="Preview notice" style="background:#ffe3b8;color:#4a2c00;padding:8px 16px;text-align:center;font-size:14px">Preview with fictional members. Switch member at the top to play both sides. Nothing you do is saved.</div><main');
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'index.html'), html); fs.copyFileSync(path.join(root, 'public/archivo.woff2'), path.join(out, 'archivo.woff2')); console.log('Built', out);
