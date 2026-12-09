// Prompt 18 keyboard check: Tab through the first 60 stops on a page; every stop must show a focus outline,
// and reduced motion must switch off the button hover lift.
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome' }); const out = [];
  for (const [u, w] of [['index.html', 1440], ['index.html', 390], ['books/index.html', 1440], ['bedtime-stories-for-kids/index.html', 390]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); const p = await ctx.newPage();
    await p.route(/^https?:\/\/(?!127)/, r => r.abort()); await p.goto('file://' + path.resolve('dist', u));
    let stops = 0, bad = [];
    for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); const r = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const rect = e.getBoundingClientRect(); return { t: (e.textContent || e.getAttribute('aria-label') || e.id || e.tagName).trim().slice(0, 30), ok: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, vis: rect.width > 0 && rect.height > 0 }; }); if (!r) continue; stops++; if (!r.ok || !r.vis) bad.push(r.t); }
    const lift = await p.evaluate(() => { const s = [...document.styleSheets].flatMap(x => [...x.cssRules]).some(r => r.media && /reduce/.test(r.media.mediaText)); return s; });
    out.push(`${u} @${w}: ${stops} tab stops, ${bad.length} without a visible focus ring${bad.length ? ' ' + bad.join(' | ') : ''}; reduced-motion rule present: ${lift}`);
    await ctx.close(); }
  console.log(out.join('\n')); await b.close(); })();
