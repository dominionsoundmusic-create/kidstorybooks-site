// Prompt 6 checks: what the Listen button reads, desktop "More Topics" submenu by keyboard and mouse,
// Escape closes it, every footer link, logo goes home, nested route loads directly and starts at the top.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const DIST = path.resolve(process.argv[2]);
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIST, p); if (!fs.existsSync(f)) { r.writeHead(404); r.end(fs.readFileSync(path.join(DIST, '404.html'))); return; } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.svg') ? 'image/svg+xml' : 'text/html' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(r => server.listen(0, r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome' }); const out = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.__spoken = []; const f = { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 2); }, cancel() {}, getVoices() { return []; } }; Object.defineProperty(window, 'speechSynthesis', { value: f }); });
  const p = await ctx.newPage(); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  for (const u of ['/', '/bible-story-books-for-kids/', '/books/', '/about/']) {
    await p.goto(base + u); await p.click('[data-listen-play]'); await p.waitForTimeout(1500);
    const sp = await p.evaluate(() => window.__spoken);
    const books = await p.evaluate(() => [...document.querySelectorAll('.book__title')].map(e => e.textContent.trim()));
    const readBook = books.filter(t => sp.some(s => s.includes(t))).length;
    out.push(`${u}: read ${sp.length} sentences; first: "${(sp[0]||'').slice(0,70)}"; second: "${(sp[1]||'').slice(0,70)}"; book titles read: ${readBook}`);
  }
  await p.goto(base + '/');
  await p.focus('.sub-toggle'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  out.push('submenu by keyboard: ' + await p.evaluate(() => document.querySelector('.sub-toggle').getAttribute('aria-expanded') + ' visible=' + (getComputedStyle(document.querySelector('.sub')).display !== 'none')));
  await p.keyboard.press('Tab'); out.push('Tab goes to: ' + await p.evaluate(() => document.activeElement.textContent.trim()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(50);
  out.push('Escape: ' + await p.evaluate(() => document.querySelector('.sub-toggle').getAttribute('aria-expanded') + ' focus=' + document.activeElement.className));
  await p.hover('.has-sub'); await p.waitForTimeout(100); out.push('hover opens: ' + await p.evaluate(() => getComputedStyle(document.querySelector('.sub')).display));
  const foot = await p.$$eval('footer a', as => as.map(a => [a.getAttribute('href'), a.target, a.rel, a.textContent.trim() || a.getAttribute('aria-label')]));
  for (const [h, t, rel, txt] of foot) { if (h.startsWith('http')) { out.push(`footer outside: ${txt} -> ${h} ${t} ${rel}`); continue; } const r = await ctx.request.get(base + h); out.push(`footer: ${txt} -> ${h} ${r.status()}`); }
  await p.goto(base + '/story-books-by-age/'); await p.evaluate(() => scrollTo(0, 900)); await p.click('header .logo'); await p.waitForLoadState('load');
  out.push('logo: ' + p.url() + ' scrollY ' + await p.evaluate(() => scrollY));
  const r2 = await p.goto(base + '/nature-books-for-kids/'); out.push('direct nested load: ' + r2.status() + ' h1=' + await p.textContent('h1') + ' scrollY=' + await p.evaluate(() => scrollY));
  console.log(out.join('\n')); await b.close(); server.close();
})();
