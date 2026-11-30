// Single source of truth for the Content-Security-Policy, used by the Vite
// build (meta tag) and the post-build step (_headers + vercel.json).

export function buildCsp(env: Record<string, string | undefined>, opts: { meta?: boolean } = {}) {
  const script = ["'self'", "'wasm-unsafe-eval'", 'blob:'];
  const connect = ["'self'", 'blob:', 'data:'];
  const frame: string[] = [];
  if (env.VITE_PLAUSIBLE_DOMAIN) {
    const host = new URL(env.VITE_PLAUSIBLE_SRC || 'https://plausible.io/js/script.js').origin;
    script.push(host);
    connect.push(host);
  }
  if (env.VITE_GA_ID) {
    script.push('https://www.googletagmanager.com');
    connect.push('https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com');
  }
  if (env.VITE_TURNSTILE_SITE_KEY) {
    script.push('https://challenges.cloudflare.com');
    frame.push('https://challenges.cloudflare.com');
  }
  if (env.VITE_CONTACT_ENDPOINT) {
    try { connect.push(new URL(env.VITE_CONTACT_ENDPOINT).origin); } catch { /* ignore */ }
  }
  if (env.VITE_FFMPEG_BASE && /^https?:/.test(env.VITE_FFMPEG_BASE)) {
    connect.push(new URL(env.VITE_FFMPEG_BASE).origin);
  }
  const parts = [
    "default-src 'self'",
    `script-src ${script.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src ${connect.join(' ')}`,
    "worker-src 'self' blob:",
    `frame-src ${frame.length ? frame.join(' ') : "'none'"}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
    'upgrade-insecure-requests',
  ];
  // frame-ancestors is ignored inside <meta>, only valid as a header.
  if (!opts.meta) parts.push("frame-ancestors 'none'");
  return parts.join('; ');
}

export function securityHeaders(env: Record<string, string | undefined>) {
  return {
    'Content-Security-Policy': buildCsp(env),
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  } as Record<string, string>;
}
