export function formatBytes(n: number): string {
  if (!Number.isFinite(n)) return '–';
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB'];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[i]}`;
}

export function formatDuration(sec: number, precise = false): string {
  if (!Number.isFinite(sec) || sec < 0) return '–';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = precise ? s.toFixed(2).padStart(5, '0') : String(Math.floor(s)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Signed size change, e.g. "−42%" or "+8%". Returns null when meaningless. */
export function sizeChange(before: number, after: number): { pct: number; label: string; smaller: boolean } | null {
  if (!before || !after) return null;
  const pct = ((after - before) / before) * 100;
  const r = Math.abs(pct) < 10 ? Math.abs(pct).toFixed(1) : Math.abs(pct).toFixed(0);
  return { pct, smaller: pct < 0, label: pct < 0 ? `${r}% smaller` : pct > 0 ? `${r}% larger` : 'Same size' };
}

export function gcd(a: number, b: number): number { return b ? gcd(b, a % b) : a; }
export function aspectLabel(w: number, h: number): string {
  if (!w || !h) return '–';
  const g = gcd(w, h);
  const a = w / g, b = h / g;
  if (a <= 50 && b <= 50) return `${a}:${b}`;
  return `${(w / h).toFixed(2)}:1`;
}

export const extOf = (name: string) => (name.split('.').pop() || '').toLowerCase();
export const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'file';
export const uid = () => Math.random().toString(36).slice(2, 10);
