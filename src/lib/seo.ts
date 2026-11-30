import { useEffect } from 'react';

export const SITE_URL = String(import.meta.env.VITE_SITE_URL || 'https://filefix.app').replace(/\/$/, '');

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = value;
}

/** Per-route <title>, description, canonical and social tags (mirrors the prerendered HTML). */
export function useSeo(title: string, description: string, path: string, opts: { noindex?: boolean } = {}) {
  useEffect(() => {
    document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', SITE_URL + path);
    setMeta('name', 'robots', opts.noindex ? 'noindex, follow' : 'index, follow');
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = SITE_URL + (path === '/' ? '/' : path);
  }, [title, description, path, opts.noindex]);
}
