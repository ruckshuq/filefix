import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { searchTools, toolPath } from '../data/tools';
import { ToolGlyph } from './Brand';

interface Props { variant?: 'header' | 'big'; autoFocus?: boolean; onNavigate?: () => void }

export function SearchBox({ variant = 'header', autoFocus, onNavigate }: Props) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const nav = useNavigate();
  const listId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchTools(q, 7), [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // "/" focuses the header search, like most tool sites
  useEffect(() => {
    if (variant !== 'header') return;
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) { e.preventDefault(); inputRef.current?.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [variant]);

  const go = (i: number) => {
    const t = results[i];
    if (!t) return;
    nav(toolPath(t));
    setQ(''); setOpen(false); onNavigate?.();
  };

  const big = variant === 'big';
  return (
    <div ref={wrap} className="relative w-full" role="search">
      <label htmlFor={`${listId}-input`} className="sr-only">Search tools</label>
      <div className={`flex items-center gap-2 rounded-full border-2 bg-bg transition-colors ${big ? 'h-14 px-5 border-line shadow-[3px_3px_0_var(--shadow)]' : 'h-11 px-4 border-hair hover:border-line focus-within:border-[var(--focus)]'}`}>
        <Search size={big ? 22 : 18} className="text-muted shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          id={`${listId}-input`}
          type="search"
          value={q}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          placeholder={big ? 'Search tools, e.g. “mp4 to mp3”' : 'Search tools'}
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          className={`flex-1 min-w-0 bg-transparent outline-none placeholder:text-muted ${big ? 'text-lg' : 'text-[0.95rem]'}`}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); go(active); }
            else if (e.key === 'Escape') { setOpen(false); }
          }}
        />
        {q && (
          <button type="button" className="icon-btn w-8 h-8 rounded-full" aria-label="Clear search" onClick={() => { setQ(''); inputRef.current?.focus(); }}>
            <X size={16} />
          </button>
        )}
        {!big && !q && <kbd className="hidden md:inline text-xs text-muted border border-hair rounded-md px-1.5 font-sans">/</kbd>}
      </div>
      {open && q.trim() && (
        <div className="absolute z-50 left-0 right-0 mt-2 sticker p-1.5 text-left min-w-[280px]">
          {results.length ? (
            <ul id={listId} role="listbox" aria-label="Matching tools">
              {results.map((t, i) => (
                <li
                  key={t.slug}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => { e.preventDefault(); go(i); }}
                  className={`flex items-center gap-3 rounded-[14px] p-2 cursor-pointer ${i === active ? 'bg-surface-2' : ''}`}
                >
                  <ToolGlyph tool={t} />
                  <span className="min-w-0">
                    <span className="block font-bold leading-tight">{t.title}</span>
                    <span className="block text-sm text-muted truncate">{t.short}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p id={listId} className="p-3 text-muted text-[0.95rem]">No tool matches “{q}”. Try a format like “wav” or a job like “compress”.</p>
          )}
        </div>
      )}
    </div>
  );
}
