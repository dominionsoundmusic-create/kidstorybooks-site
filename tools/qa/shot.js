// Full-page screenshot of one page: node tools/qa/shot.js dist /path/ width out.png [maxHeight]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const [, , d, u, w, out, maxH] = process.argv; const DIST = path.resolve(d);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png' };
const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIST, p); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => { await new Promise(r => s.listen(0, r)); const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome' });
  const p = await b.newPage({ viewport: { width: +w, height: +w < 600 ? 844 : 900 } }); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto('http://127.0.0.1:' + s.address().port + u, { waitUntil: 'load' });
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 20)); } scrollTo(0, 0); });
  await p.waitForTimeout(300);
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  await p.screenshot({ path: out, fullPage: !maxH, clip: maxH ? { x: 0, y: 0, width: +w, height: Math.min(+maxH, h) } : undefined });
  console.log(out, 'height', h); await b.close(); s.close(); })();
