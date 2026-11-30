// Production-like static server for dist/: clean URLs (/tools/x → tools/x.html),
// real 404 status with 404.html, and the security headers from dist/_headers.
// Usage: node scripts/serve.mjs [port]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.argv[2] || 4173);
const BASE = (process.env.VITE_BASE || '/').replace(/\/$/, ''); // e.g. /filefix
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

// parse _headers
const rules = [];
let cur = null;
for (const line of readFileSync(join(dist, '_headers'), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  if (!line.startsWith(' ')) { cur = { pattern: line.trim(), headers: {} }; rules.push(cur); }
  else { const i = line.indexOf(':'); cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
}
const match = (p, url) => (p.endsWith('*') ? url.startsWith(p.slice(0, -1)) : url === p);

function resolve(url) {
  const clean = normalize(decodeURIComponent(url)).replace(/^(\.\.[/\\])+/, '');
  const base = join(dist, clean);
  if (!base.startsWith(dist)) return null;
  for (const c of [base, `${base}.html`, join(base, 'index.html')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

createServer((req, res) => {
  let url = new URL(req.url, 'http://x').pathname;
  if (BASE) {
    if (url === BASE) url = BASE + '/';
    if (!url.startsWith(BASE + '/')) { res.writeHead(404); return res.end('Not found'); }
    url = url.slice(BASE.length);
  }
  for (const r of rules) if (match(r.pattern, url)) for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  if (url !== '/' && url.endsWith('/')) { res.writeHead(301, { Location: url.slice(0, -1) }); return res.end(); }
  let file = resolve(url === '/' ? '/index.html' : url);
  let status = 200;
  if (!file) { file = join(dist, '404.html'); status = 404; }
  const type = TYPES[extname(file)] || 'application/octet-stream';
  const compressible = /text|json|xml|svg|javascript/.test(type) && statSync(file).size < 5e6;
  if (compressible && /gzip/.test(req.headers['accept-encoding'] || '')) {
    const body = gzipSync(readFileSync(file));
    res.writeHead(status, { 'Content-Type': type, 'Content-Encoding': 'gzip', 'Content-Length': body.length });
    return res.end(body);
  }
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': statSync(file).size });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`FileFix on http://localhost:${port}`));
