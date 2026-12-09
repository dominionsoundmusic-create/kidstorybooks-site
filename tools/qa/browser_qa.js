// Playbook 2.0 browser QA (Prompts 6, 7, 9, 13, 15, 18, 19, 20). Copied from the everypromiseofgod.com run; selectors adapted to dominionteeco.com markup (Dec 9 2026).
// Serves DIST locally to headless Chrome and, for every page at each width, checks:
// status, one H1, hero CTAs, Listen button (speech stubbed), EN/ES toggle, FAQ open/close, internal links,
// #anchors, jump-link landing below the sticky header, outside links open in a new tab, console errors,
// failed local requests, broken images, images without alt, lazy hero, heading order, text contrast against
// the real background, touch targets, sideways scroll. Also: invalid path returns 404, first Tab is skip link,
// mobile menu opens and navigates, video loads nothing before the click.
// Usage: node browser_qa.js /path/to/dist [--widths 1440,390] [--json out.json]
// SAME_TAB_OK=<regex>: outside links that a site's brief says open in the same tab (rel=noopener only matters for new-tab links).
const { chromium } = require(process.env.PW || 'playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const DIST = path.resolve(process.argv[2]);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const WIDTHS = arg('--widths', '1440,390').split(',').map(Number);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.vtt': 'text/vtt', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  let f = path.join(DIST, p);
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, { 'content-type': 'text/html' }); res.end(fs.readFileSync(path.join(DIST, '404.html'))); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
function pages() {
  const out = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f); else if (e.name === 'index.html' || e.name === '404.html') {
      let u = '/' + path.relative(DIST, f).split(path.sep).join('/');
      u = u.replace(/index\.html$/, '');
      out.push(u);
    } } })(DIST);
  return out.sort();
}
(async () => {
  await new Promise(r => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  for (const exe of [process.env.CHROME_EXE || '/opt/google/chrome/chrome', undefined]) { try { browser = await chromium.launch(exe ? { executablePath: exe } : {}); break; } catch (e) {} }
  const problems = []; const P = (u, w, m) => problems.push(`${u} @${w}: ${m}`);
  const statusCache = {};
  const list = pages();
  let runs = 0;
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, reducedMotion: 'no-preference' });
    await ctx.addInitScript(() => {
      // Stub the speech engine (no audio in a test browser) so the Listen button can be exercised.
      window.__spoken = [];
      const fake = { speaking: false, paused: false, pending: false,
        speak(u) { this.speaking = true; window.__spoken.push(u.text); setTimeout(() => { u.onend && u.onend(); }, 5); },
        cancel() { this.speaking = false; }, pause() { this.paused = true; }, resume() { this.paused = false; }, getVoices() { return []; },
        addEventListener() {} };
      try { Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); } catch (e) {}
      if (!window.SpeechSynthesisUtterance) window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    });
    for (const u of list) {
      runs++;
      const page = await ctx.newPage();
      const errs = []; const failed = [];
      page.on('console', m => { if (m.type() === 'error' && !/net::ERR_FAILED/.test(m.text())) errs.push(m.text()); });
      page.on('pageerror', e => errs.push(String(e)));
      page.on('requestfailed', r => { if (r.url().startsWith(base)) failed.push(r.url() + ' ' + (r.failure()||{}).errorText); });
      page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400 && !r.url().endsWith(u)) failed.push(r.status() + ' ' + r.url()); });
      // Outside hosts are not reachable from this workspace: block them so they do not count as page errors.
      await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      const resp = await page.goto(base + u, { waitUntil: 'load' });
      const want = u === '/404.html' ? 200 : 200;
      if (resp.status() !== want) P(u, w, 'status ' + resp.status());
      // scroll through so lazy images load
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const out = {};
        out.h1 = document.querySelectorAll('h1').length;
        out.ctas = document.querySelectorAll('.hero .hero-cta a, .hero .btn-row a, .hero__inner .btn').length;
        out.listen = !!document.querySelector('[data-listen]');
        out.lang = document.querySelectorAll('#lang, .lang__btn, .lang select, #gtranslate_wrapper, .gtranslate_wrapper, [data-lang]').length;
        out.overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        out.broken = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && !i.src.startsWith('http') === false && i.src.includes(location.host)).map(i => i.getAttribute('src'));
        out.noalt = [...document.images].filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src'));
        const hero = document.querySelector('.hero__img img, img.hero__img, .hero picture img, .hero img');
        out.heroLazy = hero ? hero.getAttribute('loading') === 'lazy' : false;
        out.links = [...document.querySelectorAll('a[href]')].map(a => ({ h: a.getAttribute('href'), t: a.getAttribute('target'), rel: a.getAttribute('rel') || '', txt: (a.textContent || a.getAttribute('aria-label') || '').trim() }));
        out.empty = [...document.querySelectorAll('a')].filter(a => !a.getAttribute('href') || a.getAttribute('href') === '#').length;
        out.ids = (() => { const s = {}; let d = []; document.querySelectorAll('[id]').forEach(e => { if (s[e.id]) d.push(e.id); s[e.id] = 1; }); return d; })();
        // heading order
        const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => +h.tagName[1]);
        out.skip = []; for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) out.skip.push(`h${hs[i - 1]}->h${hs[i]}`);
        // contrast
        function rgb(s) { const m = s.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1]; }
        function lum([r, g, b]) { return [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); }
        function bgOf(el) { while (el) { const cs = getComputedStyle(el); const c = rgb(cs.backgroundColor); if (cs.backgroundImage && cs.backgroundImage !== 'none' && !cs.backgroundImage.includes('gradient')) return null; if ((c[3] === undefined || c[3] > 0.5) && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') return c; el = el.parentElement; } return [255, 255, 255]; }
        out.contrast = [];
        const seen = new Set();
        document.querySelectorAll('body *').forEach(el => {
          if (el.closest('.hero') || el.closest('svg') || el.closest('[hidden]') || el.closest('.vid')) return;
          const t = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
          if (!t) return; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
          const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return;
          if (el.closest('details:not([open])') && !el.closest('summary')) return;
          const bg = bgOf(el); if (!bg) return; const fg = rgb(cs.color);
          const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          const size = parseFloat(cs.fontSize); const bold = +cs.fontWeight >= 700; const large = size >= 24 || (bold && size >= 18.66);
          if (ratio < (large ? 3 : 4.5)) { const k = el.tagName + ':' + t.slice(0, 40); if (!seen.has(k)) { seen.add(k); out.contrast.push(`${ratio.toFixed(2)} "${t.slice(0, 50)}" ${cs.color} on rgb(${bg.slice(0,3)})`); } }
        });
        // touch targets
        out.small = [...document.querySelectorAll('a.btn, button, summary, .site-nav a, .footer a, .pill, nav a')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 24 || r.height < 24) && getComputedStyle(e).display !== 'inline'; }).map(e => (e.textContent || '').trim().slice(0, 30));
        out.faq = document.querySelectorAll('details.faq__item, .faq details').length;
        out.video = !!document.querySelector('.vid[data-src]');
        out.videoTag = document.querySelectorAll('video').length;
        return out;
      });
      if (u !== '/404.html' && r.h1 !== 1) P(u, w, `${r.h1} H1s`);
      if (u === '/404.html' && r.h1 !== 1) P(u, w, `${r.h1} H1s`);
      if (!['/404.html', '/privacy-policy/', '/privacy/', '/terms/', '/contact/thanks/', '/thank-you/'].includes(u) && r.ctas < 2) P(u, w, `hero CTAs ${r.ctas}`);
      if (!['/404.html', '/thank-you/'].includes(u) && !r.listen) P(u, w, 'no Listen button');
      if (!r.lang) P(u, w, 'no language toggle');
      if (r.overflow > 0) P(u, w, `sideways scroll ${r.overflow}px`);
      if (r.broken.length) P(u, w, 'broken images ' + r.broken.join(' '));
      if (r.noalt.length) P(u, w, 'images without alt ' + r.noalt.join(' '));
      if (r.heroLazy) P(u, w, 'hero image is lazy');
      if (r.empty) P(u, w, `${r.empty} empty or # links`);
      if (r.ids.length) P(u, w, 'duplicate ids ' + r.ids.join(','));
      if (r.skip.length) P(u, w, 'heading level skipped ' + r.skip.join(' '));
      r.contrast.forEach(c => P(u, w, 'contrast ' + c));
      if (r.small.length) P(u, w, 'small touch targets ' + r.small.join(' | '));
      if (r.videoTag && r.video) P(u, w, 'video element present before click');
      // links
      for (const l of r.links) {
        if (l.h.startsWith('http') && !l.h.startsWith(base)) { const sameOk = process.env.SAME_TAB_OK && new RegExp(process.env.SAME_TAB_OK).test(l.h); if (!sameOk && (l.t !== '_blank' || !/noopener/.test(l.rel))) P(u, w, 'outside link not new tab/noopener ' + l.h); continue; }
        if (/^(mailto|tel|javascript):/.test(l.h)) { P(u, w, 'contact/js link ' + l.h); continue; }
        if (l.h.startsWith('#')) { const ok = await page.evaluate(id => !!document.getElementById(decodeURIComponent(id)), l.h.slice(1)); if (!ok && l.h !== '#main') P(u, w, 'anchor missing ' + l.h); continue; }
        const target = l.h.split('#')[0];
        if (!target) continue;
        if (!(target in statusCache)) { const rr = await ctx.request.get(base + target); statusCache[target] = rr.status(); }
        if (statusCache[target] !== 200) P(u, w, `link ${l.h} -> ${statusCache[target]}`);
        if (!target.endsWith('/') && !/\.[a-z0-9]+$/i.test(target)) P(u, w, 'internal link without trailing slash ' + l.h);
      }
      // FAQ
      if (r.faq) {
        const ok = await page.evaluate(async () => { const d = [...document.querySelectorAll('details.faq__item, .faq details')].find(x => !x.open) || document.querySelector('details.faq__item, .faq details'); const was = d.open; d.querySelector('summary').click(); await new Promise(r => setTimeout(r, 50)); const a = d.open; d.querySelector('summary').click(); await new Promise(r => setTimeout(r, 50)); return a !== was && d.open === was; });
        if (!ok) P(u, w, 'FAQ does not open and close');
      }
      // jump links land below the sticky header
      const jump = await page.evaluate(async () => {
        const hdr = document.querySelector('header.top, .site-header'); const out = [];
        const anchors = [...document.querySelectorAll('main a[href^="#"]')].filter(a => a.getAttribute('href').length > 1 && a.getAttribute('href') !== '#main').slice(0, 4);
        for (const a of anchors) { const t = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); if (!t) continue; t.scrollIntoView(); await new Promise(r => setTimeout(r, 30)); const hb = hdr ? hdr.getBoundingClientRect().bottom : 0; const top = t.getBoundingClientRect().top; if (top < hb - 2) out.push(a.getAttribute('href') + ` top ${Math.round(top)} under header ${Math.round(hb)}`); }
        window.scrollTo(0, 0); return out;
      });
      jump.forEach(j => P(u, w, 'jump link ' + j));
      // Listen button
      if (r.listen) {
        const stopShown = await page.evaluate(() => { const st = document.querySelector('[data-listen-stop]'); return st ? getComputedStyle(st).display !== 'none' : false; });
        if (stopShown) P(u, w, 'Stop button showing before Listen is tapped');
        const lr = await page.evaluate(async () => { const b = document.querySelector('[data-listen-play]') || document.querySelector('[data-listen]'); if (b.offsetParent === null && getComputedStyle(b).position !== 'fixed') return 'hidden'; b.click(); for (let i = 0; i < 30 && !window.__spoken.length; i++) await new Promise(r => setTimeout(r, 100)); const n = window.__spoken.length; const st = document.querySelector('[data-listen-stop]'); if (st && !st.hidden) st.click(); return n; });
        if (lr === 'hidden' || !(lr > 0)) P(u, w, 'Listen button did not read anything (' + lr + ')');
      }
      // video: nothing requested before the click
      if (r.video) {
        const reqs = []; page.on('request', q => { if (/\.mp4/.test(q.url())) reqs.push(q.url()); });
        await page.waitForTimeout(200);
        if (reqs.length) P(u, w, 'video requested before click');
        const played = await page.evaluate(async () => { const b = document.querySelector('.vid__play'); if (!b) return 'no play button'; b.click(); await new Promise(r => setTimeout(r, 300)); return document.querySelectorAll('.vid video').length; });
        if (played !== 1) P(u, w, 'video player did not load on click (' + played + ')');
      }
      if (errs.length) P(u, w, 'console errors: ' + errs.slice(0, 3).join(' | '));
      if (failed.length) P(u, w, 'failed requests: ' + [...new Set(failed)].slice(0, 5).join(' '));
      await page.close();
    }
    // whole-site checks once per width
    const page = await ctx.newPage();
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const bad = await page.goto(base + '/this-page-does-not-exist/');
    if (bad.status() !== 404) P('/this-page-does-not-exist/', w, 'invalid path returned ' + bad.status());
    await page.goto(base + '/');
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => (document.activeElement.textContent || '').trim());
    if (!/skip/i.test(first)) P('/', w, 'first Tab is not the skip link: ' + first);
    if (w < 900) {
      const tog = await page.$('#menu, .nav-toggle');
      if (tog && await tog.isVisible()) {
        await tog.click(); await page.waitForTimeout(150);
        const open = await page.evaluate(() => document.querySelector('#menu, .nav-toggle').getAttribute('aria-expanded'));
        if (open !== 'true') P('/', w, 'mobile menu did not open');
        const sub = await page.$('.sub-toggle'); if (sub) { await sub.click(); await page.waitForTimeout(100); }
        const link = await page.$('#nav a[href^="/"]:visible, .site-nav a[href^="/"]:visible');
        if (link) { await page.evaluate(() => window.scrollTo(0, 400)); const href = await link.getAttribute('href'); await link.click(); await page.waitForLoadState('load'); const y = await page.evaluate(() => scrollY); if (!page.url().endsWith(href) || y > 5) P('/', w, `mobile menu link ${href} -> ${page.url()} scrollY ${y}`); }
        else P('/', w, 'no visible link in open mobile menu');
      } else P('/', w, 'no mobile menu button');
    }
    // back / forward
    await page.goto(base + '/'); const l2 = (await page.$$eval('main a[href^="/"]', as => as.map(a => a.getAttribute('href'))))[0];
    if (l2) { await page.goto(base + l2); await page.goBack(); if (!page.url().endsWith('/')) P('/', w, 'back failed'); await page.goForward(); if (!page.url().endsWith(l2)) P('/', w, 'forward failed'); }
    await page.close(); await ctx.close();
  }
  await browser.close(); server.close();
  console.log(`${list.length} pages x ${WIDTHS.length} widths = ${runs} runs`);
  console.log(problems.length ? problems.join('\n') : 'no problems');
  console.log(`${problems.length} problems`);
  const j = arg('--json'); if (j) fs.writeFileSync(j, JSON.stringify(problems, null, 1));
  process.exit(0);
})();
