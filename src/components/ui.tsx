import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Loader2 } from 'lucide-react';

export function PageSpinner() {
  return (
    <div className="min-h-[50vh] grid place-items-center" role="status" aria-label="Loading">
      <Loader2 className="animate-spin text-muted" size={32} aria-hidden="true" />
    </div>
  );
}

export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-6xl px-4 sm:px-6 ${className}`}>{children}</div>;
}

export function Crumbs({ items }: { items: { to?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[0.92rem] text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {it.to ? <Link to={it.to} className="hover:text-ink">{it.label}</Link> : <span aria-current="page" className="text-ink font-semibold">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label, disabled }: {
  value: T;
  options: { value: T; label: string; hint?: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="label">{label}</legend>
      <div className="seg">
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-pressed={o.value === value} disabled={o.disabled} title={o.hint} onClick={() => onChange(o.value)} className="disabled:opacity-40 disabled:cursor-not-allowed">
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 cursor-pointer ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className="mt-0.5 relative w-11 h-6 shrink-0 rounded-full border-2 border-line bg-surface-2 transition-colors peer-checked:bg-mint peer-focus-visible:outline-3 peer-focus-visible:outline-[var(--focus)] peer-focus-visible:outline-offset-2 after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-on-candy" />
      <span>
        <span className="font-bold text-[0.95rem] block leading-tight">{label}</span>
        {hint && <span className="hint block mt-0.5">{hint}</span>}
      </span>
    </label>
  );
}

export function ProgressBar({ value, label }: { value: number | null; label: string }) {
  const pct = value == null ? null : Math.round(value * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined} className="h-3 rounded-full bg-surface-2 border-2 border-line overflow-hidden">
      {pct == null ? (
        <div className="h-full w-1/3 bg-grape rounded-full animate-[indet_1.2s_ease-in-out_infinite]" />
      ) : (
        <div className="h-full bg-grape transition-[width] duration-300" style={{ width: `${Math.max(2, pct)}%` }} />
      )}
    </div>
  );
}

export function PageHeader({ title, intro, crumbs, children }: { title: string; intro?: ReactNode; crumbs?: { to?: string; label: string }[]; children?: ReactNode }) {
  return (
    <div className="pt-8 sm:pt-12 pb-6">
      {crumbs && <Crumbs items={crumbs} />}
      <h1 className="mt-4 text-[2.4rem] sm:text-[3.4rem] font-extrabold" style={{ fontStretch: '88%' }}>{title}</h1>
      {intro && <div className="mt-3 text-lg text-muted max-w-[62ch]">{intro}</div>}
      {children}
    </div>
  );
}
