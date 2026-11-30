// After `vite build`:
//  1. prerender one static HTML file per route with the right <title>, meta
//     description, canonical URL, OG tags and crawlable text,
//  2. write a real 404.html (served with HTTP 404 by Netlify/Vercel/Cloudflare),
//  3. generate sitemap.xml and robots.txt,
//  4. write security headers (_headers + vercel.json) incl. HSTS and CSP,
//  5. fail the build if anything secret-looking ended up in the bundle.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOLS, STATIC_PAGES, CATEGORY_INFO, toolPath } from '../src/data/tools';
import { securityHeaders } from './security';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

// load .env* like Vite does (only VITE_ keys matter here)
const env: Record<string, string> = {};
for (const f of ['.env', '.env.production', '.env.local', '.env.production.local']) {
  try {
    for (const line of readFileSync(join(root, f), 'utf8').split('\n')) {
      const m = line.match(/^\s*(VITE_[A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  } catch { /* missing */ }
}
for (const [k, v] of Object.entries(process.env)) if (k.startsWith('VITE_') && v) env[k] = String(v);
const SITE = (env.VITE_SITE_URL || 'https://filefix.app').replace(/\/$/, '');
const BASE = (env.VITE_BASE || '/').replace(/\/?$/, '/').replace(/\/$/, ''); // '' or '/filefix'
const href = (p: string) => BASE + p;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const template = readFileSync(join(dist, 'index.html'), 'utf8');

interface Route { path: string; title: string; description: string; heading: string; body: string; noindex?: boolean; priority: number }
const routes: Route[] = [];

for (const p of STATIC_PAGES) {
  const isHome = p.path === '/';
  routes.push({
    ...p,
    noindex: p.path === '/history',
    priority: isHome ? 1 : p.path === '/tools' ? 0.9 : 0.4,
    body: isHome
      ? `<p>${esc(p.description)}</p><ul>${TOOLS.filter((t) => t.popular).map((t) => `<li><a href="${href(toolPath(t))}">${esc(t.title)}</a></li>`).join('')}</ul>`
      : p.path === '/tools'
        ? `<ul>${TOOLS.map((t) => `<li><a href="${href(toolPath(t))}">${esc(t.title)}</a> – ${esc(t.short)}</li>`).join('')}</ul>`
        : `<p>${esc(p.description)}</p>`,
  });
}
for (const c of Object.values(CATEGORY_INFO)) {
  const cat = Object.entries(CATEGORY_INFO).find(([, v]) => v === c)![0];
  routes.push({
    path: c.path, title: `${c.title} | FileFix`, description: c.description, heading: c.name, priority: 0.8,
    body: `<p>${esc(c.description)}</p><ul>${TOOLS.filter((t) => t.category === cat).map((t) => `<li><a href="${href(toolPath(t))}">${esc(t.title)}</a></li>`).join('')}</ul>`,
  });
}
for (const t of TOOLS) {
  routes.push({
    path: toolPath(t), title: `${t.title} – free & private | FileFix`, description: t.description, heading: t.title + (t.from ? ' converter' : ''),
    priority: t.popular ? 0.8 : 0.7, body: `<p>${esc(t.description)}</p>`,
  });
}

function render(r: Route, status404 = false) {
  const url = SITE + (r.path === '/' ? '/' : r.path);
  const jsonLd = status404 ? '' : `<script type="application/ld+json">${JSON.stringify(
    r.path.startsWith('/tools/')
      ? { '@context': 'https://schema.org', '@type': 'WebApplication', name: r.heading, url, description: r.description, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any (web browser)', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }
      : { '@context': 'https://schema.org', '@type': 'WebSite', name: 'FileFix', url: SITE + '/' },
  ).replace(/</g, '\\u003c')}</script>`;
  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(r.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(r.description)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(r.title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(r.description)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  if (r.noindex || status404) html = html.replace('</head>', '    <meta name="robots" content="noindex, follow" />\n  </head>');
  // JSON-LD is data, not executable script – allowed under our CSP.
  html = html.replace('</head>', `    ${jsonLd}\n  </head>`);
  html = html.replace('<!--prerender-->', `<div class="ff-prerender" style="max-width:72rem;margin:0 auto;padding:2rem 1.5rem"><h1>${esc(r.heading)}</h1>${r.body}</div>`);
  return html;
}

for (const r of routes) {
  const out = r.path === '/' ? join(dist, 'index.html') : join(dist, `${r.path.slice(1)}.html`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, render(r));
}
writeFileSync(join(dist, '404.html'), render({ path: '/404', title: 'Page not found – FileFix', description: 'This page doesn’t exist.', heading: 'Page not found', body: `<p><a href="${BASE}/">Go to the homepage</a></p>`, priority: 0 }, true));

// sitemap + robots
const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.filter((r) => !r.noindex).map((r) => `  <url><loc>${SITE}${r.path === '/' ? '/' : r.path}</loc><lastmod>${today}</lastmod><priority>${r.priority.toFixed(1)}</priority></url>`).join('\n')}
</urlset>
`;
writeFileSync(join(dist, 'sitemap.xml'), sitemap);
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: ${BASE}/history\nDisallow: ${BASE}/ffmpeg/\n\nSitemap: ${SITE}/sitemap.xml\n`);

// security headers for Netlify / Cloudflare Pages (_headers) and Vercel (vercel.json)
const headers = securityHeaders(env);
const headerLines = Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`).join('\n');
writeFileSync(join(dist, '_headers'), `/*\n${headerLines}\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/ffmpeg/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
writeFileSync(join(root, 'vercel.json'), JSON.stringify({
  $schema: 'https://openapi.vercel.sh/vercel.json',
  cleanUrls: true,
  trailingSlash: false,
  headers: [
    { source: '/(.*)', headers: Object.entries(headers).map(([key, value]) => ({ key, value })) },
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/ffmpeg/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
}, null, 2) + '\n');

// secret scan – VITE_* values are public by design, so make sure nothing private leaked in
const SECRET_PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key'],
  [/\bsk_(live|test)_[0-9a-zA-Z]{20,}/, 'Stripe secret key'],
  [/\bsk-[A-Za-z0-9_-]{32,}/, 'API secret key'],
  [/\bghp_[A-Za-z0-9]{36}\b/, 'GitHub token'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'Google API key'],
  [/0x4AAAAAAA[A-Za-z0-9_-]{20,}/, 'Turnstile secret key'],
];
const findings: string[] = [];
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f !== 'ffmpeg') walk(p); continue; }
    if (!/\.(js|html|css|json|txt|map)$/.test(f)) continue;
    const s = readFileSync(p, 'utf8');
    for (const [re, label] of SECRET_PATTERNS) if (re.test(s)) findings.push(`${p.replace(dist, 'dist')}: looks like a ${label}`);
  }
};
walk(dist);
for (const [k, v] of Object.entries(env)) {
  if (/SECRET|PRIVATE|PASSWORD|TOKEN/i.test(k) && v) findings.push(`${k} is set as a VITE_ variable – VITE_ values are shipped to every visitor`);
}
if (findings.length) {
  console.error('\n✖ Possible secrets in the frontend bundle:\n  ' + findings.join('\n  '));
  process.exit(1);
}
console.log(`✔ prerendered ${routes.length} routes + 404.html, sitemap.xml, robots.txt, security headers; no secrets found`);
