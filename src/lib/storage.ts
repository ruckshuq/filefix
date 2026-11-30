import { useSyncExternalStore } from 'react';

// Small reactive localStorage store. Only preferences and *metadata* are kept –
// never file contents.

const listeners = new Set<() => void>();
const cache = new Map<string, unknown>();

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let v = fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw != null) v = JSON.parse(raw) as T;
  } catch { /* blocked or corrupt */ }
  cache.set(key, v);
  return v;
}
function write<T>(key: string, value: T) {
  cache.set(key, value);
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota or blocked */ }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key?.startsWith('ff:')) { cache.delete(e.key); l(); } };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(l); window.removeEventListener('storage', onStorage); };
}

export function useStored<T>(key: string, fallback: T): [T, (v: T) => void] {
  const value = useSyncExternalStore(subscribe, () => read(key, fallback), () => fallback);
  return [value, (v: T) => write(key, v)];
}

// ── History
export interface HistoryEntry {
  id: string;
  tool: string;
  toolTitle: string;
  inputName: string;
  inputFormat: string;
  outputName: string;
  outputFormat: string;
  inputSize: number;
  outputSize: number;
  date: number;
}
const HKEY = 'ff:history';
export const getHistory = () => read<HistoryEntry[]>(HKEY, []);
export function addHistory(e: Omit<HistoryEntry, 'id' | 'date'>) {
  const list = [{ ...e, id: Math.random().toString(36).slice(2), date: Date.now() }, ...getHistory()].slice(0, 200);
  write(HKEY, list);
}
export const clearHistory = () => write(HKEY, []);
export const removeHistory = (id: string) => write(HKEY, getHistory().filter((h) => h.id !== id));
export const useHistory = () => useStored<HistoryEntry[]>(HKEY, [])[0];

// ── Recent tools & favorites
const RKEY = 'ff:recent';
const FKEY = 'ff:favorites';
export function markRecent(slug: string) {
  write(RKEY, [slug, ...read<string[]>(RKEY, []).filter((s) => s !== slug)].slice(0, 8));
}
export const useRecent = () => useStored<string[]>(RKEY, [])[0];
export function useFavorites() {
  const [favs, set] = useStored<string[]>(FKEY, []);
  const toggle = (slug: string) => set(favs.includes(slug) ? favs.filter((s) => s !== slug) : [slug, ...favs]);
  return { favs, toggle, isFav: (slug: string) => favs.includes(slug) };
}

// ── Theme
export function useTheme() {
  const [theme, set] = useStored<'dark' | 'light'>('ff:theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  const apply = (t: 'dark' | 'light') => {
    document.documentElement.classList.toggle('dark', t === 'dark');
    document.documentElement.style.colorScheme = t;
    set(t);
  };
  return { theme, toggle: () => apply(theme === 'dark' ? 'light' : 'dark') };
}
