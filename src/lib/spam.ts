// Client-side abuse protection for the contact form. These raise the bar for
// bots and casual abuse; real enforcement belongs on the server (see
// server/contact-worker.js: Turnstile verification + per-IP rate limiting).

const RATE_KEY = 'ff:contact-sends';
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;
export const MIN_FILL_MS = 3000;

function sends(): number[] {
  try { return (JSON.parse(localStorage.getItem(RATE_KEY) || '[]') as number[]).filter((t) => Date.now() - t < WINDOW_MS); } catch { return []; }
}
export function rateLimited(): { limited: boolean; retryInMin: number } {
  const s = sends();
  if (s.length < MAX_PER_WINDOW) return { limited: false, retryInMin: 0 };
  return { limited: true, retryInMin: Math.ceil((WINDOW_MS - (Date.now() - s[0])) / 60000) };
}
export function recordSend() {
  try { localStorage.setItem(RATE_KEY, JSON.stringify([...sends(), Date.now()])); } catch { /* ignore */ }
}

/** Heuristics for obvious spam content. Returns a reason or null. */
export function spamReason(msg: string): string | null {
  const links = (msg.match(/https?:\/\/|www\./gi) || []).length;
  if (links > 2) return 'Please include at most two links.';
  if (/\[url=|<a\s+href/i.test(msg)) return 'Formatted links aren’t allowed.';
  if (/(.)\1{14,}/.test(msg)) return 'Your message contains a long run of repeated characters.';
  return null;
}
