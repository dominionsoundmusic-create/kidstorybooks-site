// Prompt 13: the book-news sign-up form. Rendering and behavior only; nothing is submitted to Netlify.
// Checks every page's raw HTML, then in Chrome: direct load, refresh, internal navigation, back/forward, resize
// 1440 -> 390, JavaScript off, labels tied to inputs, empty and bad emails blocked by the browser, honeypot hidden,
// the form posts to /thank-you/ with form-name book-news (the request is caught and answered locally).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const DIST = path.resolve(process.argv[2]); const out = []; const ok = (c, m) => out.push((c ? 'PASS  ' : 'FAIL  ') + m);
const files = []; (function w(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) w(f); else if (e.name.endsWith('.html')) files.push(f); } })(DIST);
for (const f of files.sort()) { const h = fs.readFileSync(f, 'utf8'); const u = '/' + path.relative(DIST, f).replace(/index\.html$/, ''); const n = (h.match(/name="book-news"/g) || []).length; const want = /404|thank-you/.test(u) ? 0 : 1; ok(n === want, `raw HTML ${u}: ${n} form(s), want ${want}` + (n ? ` | data-netlify ${/data-netlify="true"/.test(h)} | form-name ${/name="form-name" value="book-news"/.test(h)} | honeypot ${/netlify-honeypot="bot-field"/.test(h)}` : '')); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
let posted = null;
const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (q.method === 'POST') { let b = ''; q.on('data', c => b += c); q.on('end', () => { posted = { path: p, body: b }; r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(path.join(DIST, 'thank-you/index.html'))); }); return; } if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIST, p); if (!fs.existsSync(f)) { r.writeHead(404); r.end(''); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(r => s.listen(0, r)); const base = 'http://127.0.0.1:' + s.address().port;
  const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  const visible = async () => p.evaluate(() => { const f = document.querySelector('form[name="book-news"]'); if (!f) return 'none'; const r = f.getBoundingClientRect(); const e = document.getElementById('bn-email'); return r.width > 200 && r.height > 80 && e.offsetParent !== null ? 'visible' : 'hidden'; });
  await p.goto(base + '/bedtime-stories-for-kids/'); ok(await visible() === 'visible', 'direct load: form visible');
  await p.reload(); ok(await visible() === 'visible', 'refresh: form visible');
  await p.click('main a.tcard[href="/nature-books-for-kids/"]'); await p.waitForLoadState('load'); ok(await visible() === 'visible', 'internal navigation: form visible on /nature-books-for-kids/');
  await p.goBack(); ok(await visible() === 'visible' && p.url().endsWith('/bedtime-stories-for-kids/'), 'back: form visible'); await p.goForward(); ok(await visible() === 'visible', 'forward: form visible');
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(100); ok(await visible() === 'visible', 'resized to 390: form visible');
  ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) === 0, 'resized to 390: no sideways scroll');
  ok(await p.evaluate(() => [...document.querySelectorAll('.book-news__input')].every(i => document.querySelector(`label[for="${i.id}"]`))), 'every input has a label');
  ok(await p.evaluate(() => { const t = document.querySelector('.book-news__trap'); const r = t.getBoundingClientRect(); return r.right < 0 || r.width <= 1; }), 'honeypot field is off screen');
  await p.click('.book-news__btn'); ok(posted === null && await p.evaluate(() => !document.getElementById('bn-email').checkValidity()), 'empty email: browser blocks the submit');
  await p.fill('#bn-email', 'not-an-email'); await p.click('.book-news__btn'); ok(posted === null, 'bad email: browser blocks the submit');
  await p.fill('#bn-name', 'Test'); await p.fill('#bn-email', 'test@example.com'); await p.click('.book-news__btn'); await p.waitForLoadState('load'); await p.waitForTimeout(200);
  ok(posted && posted.path === '/thank-you/' && /form-name=book-news/.test(posted.body) && /site=Kid\+Story\+Books/.test(posted.body) && /email=test%40example.com/.test(posted.body), 'valid entry posts to /thank-you/ with form-name, site and email (caught locally, not sent): ' + (posted && posted.body));
  ok(await p.textContent('h1') === 'You are on the list', 'thank-you page shows "You are on the list"');
  const nojs = await b.newContext({ javaScriptEnabled: false }); const q = await nojs.newPage(); await q.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await q.goto(base + '/'); ok(await q.evaluate(() => !!document.querySelector('form[name="book-news"] #bn-email')), 'JavaScript off: form renders');
  console.log(out.join('\n')); console.log(out.filter(x => x.startsWith('FAIL')).length + ' failed'); await b.close(); s.close();
})();
