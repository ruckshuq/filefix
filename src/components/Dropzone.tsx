import { useId, useRef, useState, type ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';

interface Props {
  onFiles: (files: File[]) => void;
  accept?: string[];
  multiple?: boolean;
  variant?: 'hero' | 'compact';
  title?: string;
  children?: ReactNode;
  disabled?: boolean;
}

export function Dropzone({ onFiles, accept, multiple = true, variant = 'compact', title, children, disabled }: Props) {
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const id = useId();
  const acceptAttr = accept?.map((e) => `.${e}`).join(',');
  const hero = variant === 'hero';

  const take = (list: FileList | null) => {
    if (!list || !list.length || disabled) return;
    const files = Array.from(list);
    onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <div
      data-drag={drag}
      onDragEnter={(e) => { e.preventDefault(); depth.current++; setDrag(true); }}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDragLeave={() => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); depth.current = 0; setDrag(false); take(e.dataTransfer.files); }}
      className={`relative isolate rounded-[28px] bg-surface text-center transition-colors ${drag ? 'bg-surface-2' : ''} ${hero ? 'px-6 py-12 sm:py-16' : 'px-5 py-9'} ${disabled ? 'opacity-60' : ''}`}
    >
      <svg className="dz-border absolute inset-0 w-full h-full -z-0 pointer-events-none" aria-hidden="true">
        <rect x="2" y="2" style={{ width: 'calc(100% - 4px)', height: 'calc(100% - 4px)' }} rx="26" fill="none" strokeWidth="3" strokeDasharray="14 14" strokeLinecap="round" />
      </svg>
      <div className="relative flex flex-col items-center gap-3">
        <span className={`grid place-items-center rounded-[20px] border-2 border-line bg-grape text-on-candy shadow-[3px_3px_0_var(--shadow)] transition-transform ${hero ? 'w-16 h-16' : 'w-12 h-12'} ${drag ? '-rotate-6 scale-110' : ''}`}>
          <UploadCloud size={hero ? 30 : 24} strokeWidth={2.4} aria-hidden="true" />
        </span>
        <p className={`font-display font-bold ${hero ? 'text-2xl sm:text-[1.9rem]' : 'text-xl'}`}>
          {drag ? 'Drop to add' : title ?? (multiple ? 'Drop files here' : 'Drop a file here')}
        </p>
        <p className="text-muted text-[0.95rem]">or</p>
        <input
          ref={input}
          id={id}
          type="file"
          aria-label={multiple ? 'Choose files' : 'Choose a file'}
          className="sr-only"
          accept={acceptAttr}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => { take(e.target.files); e.target.value = ''; }}
        />
        <button type="button" className="btn btn-primary text-[1.05rem] px-7" onClick={() => input.current?.click()} disabled={disabled}>
          {multiple ? 'Browse files' : 'Browse file'}
        </button>
        {children}
      </div>
    </div>
  );
}
