"""Prompt 9 per-page audit for one topic page of kidstorybooks.com: the facts a reviewer needs to judge it by hand,
then the page's own writing (no book cards) for reading.
Usage: python3 tools/qa/page_audit.py dist/<slug>/index.html [--text]"""
import json, re, sys, html
from pathlib import Path
def txt(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()
BOOKS = {b['asin']: b for b in json.load(open(Path(__file__).resolve().parents[2] / 'data/books.json'))}
f = sys.argv[1]; h = open(f).read(); m = h[h.index('<main'):h.index('</main>')]
title = re.search(r'<title>(.*?)</title>', h).group(1)
hero = re.search(r'<section class="hero.*?</section>', m, re.S).group()
shelf = re.findall(r'href="https://www.amazon.com/dp/([A-Z0-9]{10})"[^>]*aria-label', m)
body = re.sub(r'<article class="book".*?</article>', '', m, flags=re.S)
prose = re.sub(r'<section class="hero.*?</section>|<div class="listen.*?</div>|<figure.*?</figure>|<section class="sect faq".*?</section>|<aside class="sources".*?</aside>', '', body, flags=re.S)
faqs = [txt(x) for x in re.findall(r'<div class="faq__item"><h3>(.*?)</h3>', m)]
srcs = re.findall(r'<aside class="sources".*?</aside>', m, re.S)
ld = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S).group(1))
ldfaq = [g for g in ld['@graph'] if g.get('@type') == 'FAQPage']
first_p = txt(re.search(r'<div class="page-content">.*?<p[^>]*>(.*?)</p>', m, re.S).group(1))
print(f'=== {f}\n title: {title} ({len(title)})')
print(' desc:', re.search(r'name="description" content="([^"]*)"', h).group(1))
print(' H1:', txt(re.search(r'<h1.*?</h1>', hero, re.S).group()), '| lead:', txt(re.search(r'<p class="hero__lead">.*?</p>', hero, re.S).group()))
print(' CTAs:', [(txt(a), href) for href, a in re.findall(r'<a class="btn[^"]*" href="([^"]*)"[^>]*>(.*?)</a>', hero)])
print(' first paragraph:', first_p[:220])
print(' H2s:', [txt(x) for x in re.findall(r'<h2[^>]*>(.*?)</h2>', m)])
print(' treatments: tips', m.count('class="tips'), '| verse', m.count('class="verse"'), '| note', m.count('class="note"'), '| collage', m.count('class="collage'), '| photo spots', m.count('collage--photo') + m.count('class="photo"'), '| split', m.count('split'))
print(' books on page:', len(shelf), '| unique', len(set(shelf)), '| categories', sorted({BOOKS[a]['category'] for a in shelf}))
print(' FAQs:', len(faqs), '| FAQPage JSON-LD questions:', len(ldfaq[0]['mainEntity']) if ldfaq else 0)
print(' sources:', len(re.findall(r'<li>', srcs[0])) if srcs else 0, '| related topic links:', sorted(set(re.findall(r'href="(/[a-z0-9-]+/)"', prose))))
print(' words of prose:', len(txt(prose).split()), '| dashes:', len(re.findall('[–—]', txt(prose))))
if '--text' in sys.argv:
    b = re.sub(r'<(h2|h3)[^>]*>', '\n## ', prose); b = re.sub(r'<(p|li)[^>]*>', '\n', b)
    print(re.sub(r'\n\s*\n+', '\n', re.sub(r'[ \t]+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', b)))).strip())
    print('--- FAQs:', *faqs, sep='\n  ')
    print('--- shelf titles:', '; '.join(BOOKS[a]['title'] for a in dict.fromkeys(shelf)))
