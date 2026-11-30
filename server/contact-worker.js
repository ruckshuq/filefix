// Optional backend for the contact form – a Cloudflare Worker.
// Deploy with `wrangler deploy`, then set VITE_CONTACT_ENDPOINT to its URL.
// Secrets live HERE, never in the frontend:
//   wrangler secret put TURNSTILE_SECRET
//   wrangler secret put RESEND_API_KEY      (or any mail API you prefer)
// Bind a KV namespace called RATE for per-IP rate limiting / bans.
//
// Protection layers: origin check, Cloudflare Turnstile verification,
// per-IP rate limit (5 / hour), temporary ban after repeated abuse, payload
// validation mirroring the client rules.

const ALLOWED_ORIGIN = 'https://filefix.app';
const LIMIT = 5;
const WINDOW = 3600; // seconds
const BAN_AFTER = 20; // blocked attempts before a 24 h ban

const json = (status, body, origin) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  },
});

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return json(204, {}, ALLOWED_ORIGIN);
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed' }, ALLOWED_ORIGIN);
    if (origin !== ALLOWED_ORIGIN) return json(403, { error: 'Forbidden' }, ALLOWED_ORIGIN);

    const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
    if (await env.RATE.get(`ban:${ip}`)) return json(429, { error: 'Too many requests' }, ALLOWED_ORIGIN);
    const key = `rl:${ip}`;
    const count = Number(await env.RATE.get(key)) || 0;
    if (count >= LIMIT) {
      const strikes = (Number(await env.RATE.get(`strike:${ip}`)) || 0) + 1;
      await env.RATE.put(`strike:${ip}`, String(strikes), { expirationTtl: 86400 });
      if (strikes >= BAN_AFTER) await env.RATE.put(`ban:${ip}`, '1', { expirationTtl: 86400 });
      return json(429, { error: 'Too many requests' }, ALLOWED_ORIGIN);
    }

    let data;
    try { data = await req.json(); } catch { return json(400, { error: 'Invalid JSON' }, ALLOWED_ORIGIN); }
    const { name = '', email = '', topic = '', message = '', turnstileToken = '' } = data;
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
    if (name.trim().length < 2 || name.length > 80 || !emailOk || !topic || message.trim().length < 20 || message.length > 2000) {
      return json(422, { error: 'Invalid form data' }, ALLOWED_ORIGIN);
    }
    if ((message.match(/https?:\/\//g) || []).length > 2) return json(422, { error: 'Too many links' }, ALLOWED_ORIGIN);

    const ts = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: turnstileToken, remoteip: ip }),
    }).then((r) => r.json());
    if (!ts.success) return json(403, { error: 'Human check failed' }, ALLOWED_ORIGIN);

    await env.RATE.put(key, String(count + 1), { expirationTtl: WINDOW });

    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'FileFix <noreply@filefix.app>',
        to: ['ruckshuq.contact@gmail.com'],
        reply_to: email,
        subject: `[FileFix] ${topic} – ${name}`,
        text: `${message}\n\n— ${name} <${email}>`,
      }),
    });
    if (!sent.ok) return json(502, { error: 'Mail provider error' }, ALLOWED_ORIGIN);
    return json(200, { ok: true }, ALLOWED_ORIGIN);
  },
};
