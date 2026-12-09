"""Prompt 16 raw-HTML SEO check for a static site. No JavaScript is run: this reads the files in dist/.
Usage: python3 seo_raw.py /path/to/dist https://origin.com
Prints one line per route: title, description, canonical, og, JSON-LD, H1, and PASS/FAIL with reasons."""
import json, re, sys
from html.parser import HTMLParser
from pathlib import Path

dist = Path(sys.argv[1]); origin = sys.argv[2].rstrip('/')

class P(HTMLParser):
    def __init__(s):
        super().__init__(); s.meta = {}; s.links = {}; s.title = None; s._t = False; s.h1 = 0; s.ld = []; s._ld = False; s.buf = ''
        s.robots = None
    def handle_starttag(s, tag, a):
        a = dict(a)
        if tag == 'title': s._t = True; s.title = ''
        if tag == 'meta':
            k = a.get('property') or a.get('name')
            if k: s.meta.setdefault(k, a.get('content', ''))
        if tag == 'link' and a.get('rel'): s.links.setdefault(a['rel'], a.get('href'))
        if tag == 'h1': s.h1 += 1
        if tag == 'script' and a.get('type') == 'application/ld+json': s._ld = True; s.buf = ''
    def handle_endtag(s, tag):
        if tag == 'title': s._t = False
        if tag == 'script' and s._ld: s._ld = False; s.ld.append(s.buf)
    def handle_data(s, d):
        if s._t: s.title += d
        if s._ld: s.buf += d

def route(f):
    u = '/' + str(f.relative_to(dist)).replace('\\', '/')
    return u[:-10] if u.endswith('/index.html') else u

files = sorted([f for f in dist.rglob('*.html')])
rows = []; titles = {}; descs = {}; fails = 0
sitemap = (dist / 'sitemap.xml').read_text() if (dist / 'sitemap.xml').exists() else ''
sm = set(re.findall(r'<loc>([^<]+)</loc>', sitemap))
robots = (dist / 'robots.txt').read_text() if (dist / 'robots.txt').exists() else ''
for f in files:
    u = route(f); p = P(); p.feed(f.read_text(encoding='utf-8')); why = []
    t = (p.title or '').strip(); d = p.meta.get('description', '')
    noindex = 'noindex' in p.meta.get('robots', '')
    titles.setdefault(t, []).append(u); descs.setdefault(d, []).append(u)
    if not t: why.append('no title')
    if not d: why.append('no description')
    can = p.links.get('canonical')
    if not noindex:
        if can != origin + u: why.append(f'canonical {can}')
        if p.meta.get('og:url') != can: why.append('og:url != canonical')
        if origin + u not in sm: why.append('not in sitemap')
    else:
        if origin + u in sm: why.append('noindex page in sitemap')
    for k in ('og:title', 'og:description', 'og:image', 'og:type', 'twitter:card'):
        if not p.meta.get(k): why.append('missing ' + k)
    img = p.meta.get('og:image', '')
    if img:
        if not img.startswith(origin + '/') and not img.startswith('https://'): why.append('og:image not absolute')
        elif img.startswith(origin):
            if not (dist / img[len(origin) + 1:]).exists(): why.append('og:image file missing ' + img)
    if p.h1 != 1: why.append(f'{p.h1} H1')
    types = []
    if len(p.ld) != 1: why.append(f'{len(p.ld)} JSON-LD blocks')
    for b in p.ld:
        try:
            j = json.loads(b); g = j.get('@graph', [j]); types += [x.get('@type') for x in g]
            ids = [x.get('@id') for x in g if x.get('@id')]
            if len(ids) != len(set(ids)): why.append('duplicate @id in JSON-LD')
            for x in g:
                if x.get('@type') == 'FAQPage' and not x.get('mainEntity'): why.append('empty FAQPage')
                for k in ('telephone', 'aggregateRating', 'review'):
                    if k in x: why.append(f'{k} in JSON-LD (not approved)')
                if isinstance(x.get('address'), dict) and x['address'].get('streetAddress'): why.append('street address in JSON-LD (not approved)')
        except Exception as e: why.append('JSON-LD does not parse: ' + str(e)[:60])
    tl = [x if isinstance(x, str) else '/'.join(x) for x in types]
    if len(tl) != len(set(tl)) and tl.count('FAQPage') > 1: why.append('duplicate FAQPage')
    rows.append((u, len(t), len(d), ','.join(tl), why, noindex))
for t, us in titles.items():
    if len(us) > 1:
        for r in rows:
            if r[0] in us: r[4].append('duplicate title')
for d, us in descs.items():
    if len(us) > 1:
        for r in rows:
            if r[0] in us: r[4].append('duplicate description')
for u, tl, dl, ty, why, ni in rows:
    st = 'FAIL' if why else 'PASS'; fails += bool(why)
    print(f'{st}  {u:<48} title {tl:>3}  desc {dl:>3}  {"noindex " if ni else ""}{ty}' + (('  <- ' + '; '.join(why)) if why else ''))
extra = sm - {origin + r[0] for r in rows}
if extra: print('sitemap URLs with no page:', sorted(extra)); fails += 1
if f'Sitemap: {origin}/sitemap.xml' not in robots: print('robots.txt does not name', f'{origin}/sitemap.xml'); fails += 1
print(f'{len(rows)} routes, {len(rows) - fails if fails <= len(rows) else 0} pass, {fails} fail; sitemap {len(sm)} URLs; robots.txt ok' if 'Sitemap' in robots else 'robots.txt missing sitemap')
