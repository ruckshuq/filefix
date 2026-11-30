# FileFix

Every file. One simple solution. FileFix is a free image, video and audio toolkit with 52 tools. All processing happens **in the visitor's browser**: files are never uploaded.

- **Images**: Canvas API in a Web Worker (OffscreenCanvas), with TIFF decoded by UTIF and EXIF read by exifr
- **Video/audio**: FFmpeg.wasm 0.12 (single-threaded core, self-hosted, lazy-loaded on first use)
- **Stack**: React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Lucide, JSZip

## Quick start

```bash
npm install          # also copies the FFmpeg core into public/ffmpeg
npm run dev          # http://localhost:5173
npm run build        # typecheck, build, prerender, sitemap, headers, secret scan
node scripts/serve.mjs   # production-like preview on :4173 (real headers, real 404s)
```

Copy `.env.example` to `.env` and set `VITE_SITE_URL` before building for production.

## Deploying

**GitHub Pages (free, automatic):** every push to `main` builds and publishes the site via `.github/workflows/deploy.yml`. One-time setup: repo **Settings → Pages → Source: GitHub Actions**. The site appears at `https://<user>.github.io/<repo>/` (sub-path handled by `VITE_BASE`). GitHub Pages can't send custom headers, so security rules come from the CSP `<meta>` tag, and github.io already forces HTTPS.


| Host | Notes |
|---|---|
| **Netlify** | Works out of the box (`netlify.toml`). Headers come from the generated `dist/_headers`. Update the domain in the HTTP to HTTPS redirect. |
| **Vercel** | Works out of the box. `vercel.json` (headers, clean URLs) is regenerated on every build. |
| **Cloudflare Pages** | Has a **25 MB per-file limit** and `ffmpeg-core.wasm` is 31 MB. Set `VITE_FFMPEG_BASE` to a CDN copy of `@ffmpeg/core@0.12.10/dist/esm` (the CSP updates automatically). |

Every route is prerendered to its own HTML file (with its own title, description, canonical URL, Open Graph tags and JSON-LD), so there's **no SPA catch-all**. Unknown URLs get `404.html` with a real 404 status.

## Launch checklist: what's implemented

| Item | Where |
|---|---|
| Privacy policy / Terms | `/privacy`, `/terms` (have a lawyer review them before launch) |
| Secrets off the frontend | No secrets exist in the app; `.env*` is gitignored; the build **fails** if `dist/` contains key-like strings or a `VITE_*SECRET/TOKEN/PASSWORD` var. The Turnstile secret and mail API key live only in `server/contact-worker.js` |
| Force HTTPS | HSTS (2 years, preload) + `upgrade-insecure-requests` CSP + `boot.js` redirect + Netlify 301 rules |
| Security headers | CSP (no `unsafe-inline` scripts, `wasm-unsafe-eval` for FFmpeg), X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP, all from `scripts/security.ts` |
| Cookie consent | Banner with Accept all / Essential only / Customize; footer "Cookie settings" reopens it; analytics never load without consent |
| Analytics | Optional Plausible or GA4 via env, consent-gated, sends tool names only (never file names or sizes) |
| Meta titles & descriptions | Per route, prerendered + updated client-side |
| Favicon & app icons | `favicon.svg/.ico`, Apple touch icon, 192/512 PNGs, web manifest, OG image (`npm run icons`) |
| Sitemap & robots.txt | Generated at build from the tool registry |
| Image compression | All site images are SVG or palette-compressed PNGs (OG image is 18 KB) |
| Page speed | Lighthouse 95–100 performance, CLS 0, FFmpeg (31 MB) never loads on the homepage |
| Colour contrast | `npm run check:contrast`: every text pair passes WCAG AA in both themes |
| Mobile friendly | Responsive down to 320 px, slide-in menu, no horizontal overflow (tested at 390 px) |
| Custom 404 | `NotFound` page + static `404.html` with 404 status |
| Broken links | Crawled all 63 pages / 62 internal links: none broken |
| Form validation | Contact form: inline, accessible (aria-invalid/describedby), focus on first error |
| Spam / abuse protection | Honeypot, minimum fill time, per-browser rate limit, link-spam heuristics, optional Cloudflare Turnstile; server side: Turnstile verification, per-IP rate limit and 24 h ban (`server/contact-worker.js`) |
| One clear call to action | The drop zone + "Browse files" is the only primary button on the homepage |

## FFmpeg.wasm codec notes (tested, not assumed)

In `@ffmpeg/core` 0.12.10, the **libopus, libvpx-vp9 and mjpeg encoders crash** ("memory access out of bounds"). FileFix works around this:

- WebM output uses **VP8 + FFmpeg's native Opus encoder**
- Opus audio uses the **native Opus encoder**
- Thumbnails and frames are produced by FFmpeg as **PNG**, and JPGs are made by the Canvas engine

At startup of each job, the required encoders are checked against `ffmpeg -encoders`, and failures map to plain-language errors.

## Tests

`tests/e2e.py` (Playwright + real Chrome) runs 66 checks with real sample files. Every output is downloaded and verified **independently** with ffprobe, a full ffmpeg decode, or Pillow. Last run: **66/66 passed**.

## Structure

```
src/data/tools.ts        tool registry (pure data; also used by build scripts)
src/lib/image/           canvas pipeline, worker, engine
src/lib/media/           FFmpeg wrapper (load, progress, cleanup, cancel) and jobs
src/lib/runner.ts        tool → engine wiring
src/lib/files.ts         magic-byte sniffing and validation
src/pages/ToolPage.tsx   upload → settings → process → results flow
scripts/                 postbuild (prerender/sitemap/headers/secret scan), icons, server, contrast
server/contact-worker.js optional contact backend (Cloudflare Worker)
```
