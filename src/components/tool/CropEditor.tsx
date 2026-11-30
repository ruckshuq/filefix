import { useEffect, useRef, useState } from 'react';
import type { Crop } from '../../lib/image/core';
import { Seg } from '../ui';

interface Props {
  src: string;
  natural: { w: number; h: number };
  crop: Crop;
  onChange: (c: Crop) => void;
  disabled?: boolean;
}

const RATIOS = [
  { value: 0, label: 'Free' },
  { value: 1, label: '1:1' },
  { value: 4 / 3, label: '4:3' },
  { value: 3 / 2, label: '3:2' },
  { value: 16 / 9, label: '16:9' },
  { value: 9 / 16, label: '9:16' },
  { value: 4 / 5, label: '4:5' },
];
type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function fitRatio(n: { w: number; h: number }, r: number): Crop {
  if (!r) return { x: 0, y: 0, w: n.w, h: n.h };
  let w = n.w, h = w / r;
  if (h > n.h) { h = n.h; w = h * r; }
  return { x: (n.w - w) / 2, y: (n.h - h) / 2, w, h };
}

export function CropEditor({ src, natural, crop, onChange, disabled }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(0);
  const drag = useRef<{ h: Handle; sx: number; sy: number; c: Crop; scale: number } | null>(null);

  useEffect(() => { onChange(fitRatio(natural, ratio)); /* eslint-disable-next-line */ }, [ratio, natural.w, natural.h]);

  const start = (h: Handle) => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = box.current!.getBoundingClientRect();
    drag.current = { h, sx: e.clientX, sy: e.clientY, c: crop, scale: natural.w / rect.width };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) * d.scale, dy = (e.clientY - d.sy) * d.scale;
    let { x, y, w, h } = d.c;
    const min = Math.max(8, natural.w / 100);
    if (d.h === 'move') {
      x = clamp(x + dx, 0, natural.w - w); y = clamp(y + dy, 0, natural.h - h);
    } else {
      let l = x, t = y, r = x + w, b = y + h;
      if (d.h.includes('w')) l = clamp(l + dx, 0, r - min);
      if (d.h.includes('e')) r = clamp(r + dx, l + min, natural.w);
      if (d.h.includes('n')) t = clamp(t + dy, 0, b - min);
      if (d.h.includes('s')) b = clamp(b + dy, t + min, natural.h);
      w = r - l; h = b - t; x = l; y = t;
      if (ratio) {
        // keep ratio: drive by width for side/corner handles, by height for n/s
        if (d.h === 'n' || d.h === 's') w = h * ratio; else h = w / ratio;
        if (x + w > natural.w) { w = natural.w - x; h = w / ratio; }
        if (y + h > natural.h) { h = natural.h - y; w = h * ratio; }
        if (d.h.includes('n')) y = d.c.y + d.c.h - h;
        if (d.h.includes('w')) x = d.c.x + d.c.w - w;
        x = clamp(x, 0, natural.w - w); y = clamp(y, 0, natural.h - h);
      }
    }
    onChange({ x, y, w, h });
  };
  const end = () => { drag.current = null; };

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const handles: Handle[] = ['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'];
  const hpos: Record<string, string> = {
    nw: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize', ne: 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize',
    sw: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize', se: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize',
    n: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize', s: 'left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize',
    e: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize', w: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  };
  const setNum = (key: keyof Crop, v: number) => {
    const c = { ...crop, [key]: v };
    c.w = clamp(c.w, 1, natural.w); c.h = clamp(c.h, 1, natural.h);
    c.x = clamp(c.x, 0, natural.w - c.w); c.y = clamp(c.y, 0, natural.h - c.h);
    onChange(c);
  };

  return (
    <div className="space-y-4">
      <Seg label="Aspect ratio" value={ratio} options={RATIOS} onChange={setRatio} disabled={disabled} />
      <div className="rounded-[18px] bg-[repeating-conic-gradient(var(--surface-2)_0_25%,var(--bg)_0_50%)] bg-[length:20px_20px] p-3 border-2 border-hair">
        <div ref={box} className="relative mx-auto select-none touch-none" style={{ maxWidth: '100%', width: 'fit-content' }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          <img src={src} alt="Image being cropped" className="block max-h-[56vh] max-w-full" draggable={false} />
          <div className="absolute inset-0 pointer-events-none">
            {/* dim outside */}
            <div className="absolute bg-[#05030d]/55" style={{ left: 0, top: 0, right: 0, height: pct(crop.y, natural.h) }} />
            <div className="absolute bg-[#05030d]/55" style={{ left: 0, bottom: 0, right: 0, top: pct(crop.y + crop.h, natural.h) }} />
            <div className="absolute bg-[#05030d]/55" style={{ left: 0, top: pct(crop.y, natural.h), width: pct(crop.x, natural.w), height: pct(crop.h, natural.h) }} />
            <div className="absolute bg-[#05030d]/55" style={{ right: 0, top: pct(crop.y, natural.h), left: pct(crop.x + crop.w, natural.w), height: pct(crop.h, natural.h) }} />
          </div>
          <div
            className="absolute border-2 border-sun cursor-move pointer-events-auto"
            style={{ left: pct(crop.x, natural.w), top: pct(crop.y, natural.h), width: pct(crop.w, natural.w), height: pct(crop.h, natural.h), boxShadow: '0 0 0 1px #160F2E' }}
            onPointerDown={start('move')}
            role="presentation"
          >
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
              {Array.from({ length: 9 }).map((_, i) => <span key={i} className="border border-white/25" />)}
            </div>
            {handles.map((h) => (
              <span key={h} onPointerDown={start(h)} className={`absolute w-5 h-5 rounded-full bg-sun border-2 border-[#160F2E] ${hpos[h]}`} />
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(['x', 'y', 'w', 'h'] as const).map((k) => (
          <div key={k}>
            <label htmlFor={`crop-${k}`} className="label">{{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]}</label>
            <input id={`crop-${k}`} type="number" className="field" value={Math.round(crop[k])} min={0} max={k === 'x' || k === 'w' ? natural.w : natural.h} disabled={disabled}
              onChange={(e) => setNum(k, Number(e.target.value) || 0)} />
          </div>
        ))}
      </div>
    </div>
  );
}
