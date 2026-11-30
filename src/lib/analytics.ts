// Consent-gated, privacy-respecting analytics. Nothing loads unless:
//  1. an analytics provider is configured via env (VITE_PLAUSIBLE_DOMAIN or VITE_GA_ID), and
//  2. the visitor accepted analytics in the cookie banner.
// File names, sizes or contents are never sent – only page paths and tool names.

const PLAUSIBLE = import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined;
const PLAUSIBLE_SRC = (import.meta.env.VITE_PLAUSIBLE_SRC as string | undefined) || 'https://plausible.io/js/script.manual.js';
const GA = import.meta.env.VITE_GA_ID as string | undefined;

type W = Window & { plausible?: (e: string, o?: Record<string, unknown>) => void; dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };
let started = false;

export const analyticsConfigured = !!(PLAUSIBLE || GA);

function addScript(src: string, attrs: Record<string, string> = {}) {
  const s = document.createElement('script');
  s.src = src;
  s.async = true;
  s.defer = true;
  Object.entries(attrs).forEach(([k, v]) => s.setAttribute(k, v));
  document.head.appendChild(s);
}

export function startAnalytics() {
  if (started || !analyticsConfigured) return;
  started = true;
  const w = window as W;
  if (PLAUSIBLE) {
    addScript(PLAUSIBLE_SRC, { 'data-domain': PLAUSIBLE });
  }
  if (GA) {
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA)}`);
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() { (w.dataLayer as unknown[]).push(arguments); };
    w.gtag('js', new Date());
    w.gtag('config', GA, { anonymize_ip: true, send_page_view: false });
  }
}

/** If a visitor withdraws consent we stop sending and remove GA cookies. */
export function stopAnalytics() {
  started = false;
  if (GA) {
    (window as unknown as Record<string, boolean>)[`ga-disable-${GA}`] = true;
    document.cookie.split(';').map((c) => c.trim().split('=')[0]).filter((n) => n.startsWith('_ga'))
      .forEach((n) => { document.cookie = `${n}=; Max-Age=0; path=/; domain=${location.hostname.replace(/^www\./, '.')}`; document.cookie = `${n}=; Max-Age=0; path=/`; });
  }
}

export function trackPage(path: string) {
  if (!started) return;
  const w = window as W;
  w.plausible?.('pageview', { u: location.origin + path });
  w.gtag?.('event', 'page_view', { page_path: path, page_location: location.origin + path });
}

export function trackEvent(name: string, props: Record<string, string | number> = {}) {
  if (!started) return;
  const w = window as W;
  w.plausible?.(name, { props });
  w.gtag?.('event', name, props);
}
