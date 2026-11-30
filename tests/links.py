import re, urllib.request
from playwright.sync_api import sync_playwright
BASE='http://localhost:4173'
sitemap=urllib.request.urlopen(BASE+'/sitemap.xml').read().decode()
pages=[re.sub(r'^https?://[^/]+', '', u) for u in re.findall(r'<loc>(.*?)</loc>', sitemap)] + ['/history', '/nope']
links=set(); bad=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=b.new_context()
    c.add_init_script("localStorage.setItem('ff:consent', JSON.stringify({analytics:false,decidedAt:1,version:1}))")
    pg=c.new_page()
    for path in pages:
        pg.goto(BASE+path); pg.wait_for_selector('footer')
        for h in pg.eval_on_selector_all('a[href]', 'els => els.map(e => e.getAttribute("href"))'):
            if h.startswith('/'): links.add(h.split('#')[0])
            elif h.startswith('mailto:') or h.startswith('#'): pass
            else: bad.append(('external?', path, h))
    for l in sorted(links):
        st=urllib.request.urlopen(BASE+l).status if True else 0
        pg.goto(BASE+l); pg.wait_for_selector('footer')
        if pg.locator('h1', has_text='This file went missing').count(): bad.append(('404', l))
    b.close()
print(f'{len(pages)} pages crawled, {len(links)} unique internal links checked')
print('broken:', bad or 'none')
