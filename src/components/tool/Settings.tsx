import { useEffect, useState } from 'react';
import type { Tool, ImageOut, AudioOut, VideoOut } from '../../data/tools';
import type { AllSettings } from '../../lib/runner';
import { Seg, Toggle } from '../ui';
import { canEncodeAvif, LOSSLESS, MAX_FRAMES } from '../../lib/constants';
import { formatDuration } from '../../lib/format';

interface Props {
  tool: Tool;
  s: AllSettings;
  set: (s: AllSettings) => void;
  disabled?: boolean;
  /** known duration of the (single) video, for thumbnail / frame tools */
  duration?: number | null;
  anyAlpha: boolean;
}

function NumberField({ label, value, onChange, min = 0, max, step = 1, suffix, placeholder, id }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string; placeholder?: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input id={id} type="number" inputMode="numeric" className="field pr-12" min={min} max={max} step={step} placeholder={placeholder}
          value={value || value === 0 && placeholder === undefined ? value : ''}
          onChange={(e) => { const n = e.target.value === '' ? 0 : Number(e.target.value); onChange(Number.isFinite(n) ? n : 0); }} />
        {suffix && <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted pointer-events-none">{suffix}</span>}
      </div>
    </div>
  );
}

export function SettingsPanel({ tool, s, set, disabled, duration, anyAlpha }: Props) {
  const k = tool.kind;
  const [avif, setAvif] = useState(false);
  useEffect(() => { if (tool.category === 'image') canEncodeAvif().then(setAvif); }, [tool.category]);
  const img = s.image, vid = s.video, aud = s.audio;
  const setImg = (p: Partial<typeof img>) => set({ ...s, image: { ...img, ...p } });
  const setVid = (p: Partial<typeof vid>) => set({ ...s, video: { ...vid, ...p } });
  const setAud = (p: Partial<typeof aud>) => set({ ...s, audio: { ...aud, ...p } });

  // ── image
  if (tool.category === 'image') {
    if (k.type === 'image-info') return <p className="hint">No settings needed – just add images.</p>;
    const fixedTo = k.type === 'image-convert' && k.to;
    const outOpts: { value: ImageSettingsTo; label: string; disabled?: boolean; hint?: string }[] =
      k.type === 'image-quality'
        ? [{ value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' }, { value: 'avif', label: 'AVIF', disabled: !avif, hint: avif ? undefined : 'Your browser can’t create AVIF' }]
        : [
            ...(k.type === 'image-convert' ? [] : [{ value: (k.type === 'image-compress' ? 'smart' : 'same') as ImageSettingsTo, label: k.type === 'image-compress' ? 'Best for size' : 'Keep format' }]),
            { value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' },
            ...(k.type === 'image-convert' ? [{ value: 'bmp' as ImageSettingsTo, label: 'BMP' }] : []),
            { value: 'avif', label: 'AVIF', disabled: !avif, hint: avif ? undefined : 'Your browser can’t create AVIF' },
          ];
    const lossy = ['jpg', 'webp', 'avif', 'smart'].includes(img.to) || (img.to === 'same');
    const needsBg = img.to === 'jpg' || img.to === 'bmp' || img.to === 'smart';
    return (
      <div className="space-y-6">
        {!fixedTo && <Seg label="Output format" value={img.to} options={outOpts} onChange={(v) => setImg({ to: v })} disabled={disabled} />}
        {fixedTo && <p className="text-[0.95rem]"><span className="font-bold">Output:</span> {tool.to}{fixedTo === 'png' || fixedTo === 'webp' ? ', transparency preserved' : ''}</p>}

        {k.type === 'image-resize' && (
          <div className="space-y-4">
            <Seg label="Resize by" value={img.resizeMode} options={[{ value: 'px', label: 'Pixels' }, { value: 'percent', label: 'Percentage' }]} onChange={(v) => setImg({ resizeMode: v })} disabled={disabled} />
            {img.resizeMode === 'px' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <NumberField id="rw" label="Width" value={img.width} onChange={(n) => setImg({ width: n })} min={1} max={16000} suffix="px" placeholder="auto" />
                  <NumberField id="rh" label="Height" value={img.height} onChange={(n) => setImg({ height: n })} min={1} max={16000} suffix="px" placeholder="auto" />
                </div>
                <Toggle checked={img.lockAspect} onChange={(v) => setImg({ lockAspect: v })} label="Keep aspect ratio" hint={img.lockAspect ? 'Fits inside the box; leave one side blank to scale by the other.' : 'Stretches to the exact size.'} disabled={disabled} />
              </>
            ) : (
              <div>
                <label htmlFor="pct" className="label">Scale: {img.percent}%</label>
                <input id="pct" type="range" className="range" min={5} max={400} step={5} value={img.percent} onChange={(e) => setImg({ percent: Number(e.target.value) })} disabled={disabled} />
              </div>
            )}
          </div>
        )}

        {k.type === 'image-compress' && (
          <Seg label="Max size (long edge)" value={img.maxDim} onChange={(v) => setImg({ maxDim: v })} disabled={disabled}
            options={[{ value: 0, label: 'Original' }, { value: 3840, label: '3840' }, { value: 2560, label: '2560' }, { value: 1920, label: '1920' }, { value: 1280, label: '1280' }]} />
        )}

        {lossy && (
          <div>
            <label htmlFor="q" className="label">Quality: {img.quality}</label>
            <input id="q" type="range" className="range" min={5} max={100} value={img.quality} onChange={(e) => setImg({ quality: Number(e.target.value) })} disabled={disabled} />
            <p className="hint">Applies to JPG, WebP and AVIF output. PNG is lossless, so quality doesn’t change it.</p>
          </div>
        )}

        {needsBg && (anyAlpha || img.to !== 'smart') && (
          <div>
            <span className="label">Background for transparent areas</span>
            <div className="flex items-center gap-3">
              <input type="color" aria-label="Background colour" value={img.background} onChange={(e) => setImg({ background: e.target.value })} disabled={disabled} className="w-12 h-11 rounded-xl border-2 border-hair bg-bg cursor-pointer p-1" />
              <div className="seg">
                {['#ffffff', '#000000', '#ff5da2', '#36d6f5', '#ffc93c'].map((c) => (
                  <button key={c} type="button" aria-pressed={img.background === c} aria-label={`Use ${c}`} onClick={() => setImg({ background: c })} disabled={disabled} className="!px-0 w-10">
                    <span className="block w-5 h-5 mx-auto rounded-md border-2 border-line" style={{ background: c }} />
                  </button>
                ))}
              </div>
            </div>
            <p className="hint mt-1.5">{img.to === 'smart' ? 'Transparent images stay transparent as WebP.' : 'JPG and BMP can’t store transparency.'}</p>
          </div>
        )}
      </div>
    );
  }

  // ── video
  if (k.type === 'video-info') return <p className="hint">No settings needed – just add videos.</p>;
  if (k.type === 'video-convert' || k.type === 'video-compress' || k.type === 'video-resize') {
    const resOpts = [{ value: 0, label: 'Original' }, { value: 2160, label: '4K' }, { value: 1440, label: '1440p' }, { value: 1080, label: '1080p' }, { value: 720, label: '720p' }, { value: 480, label: '480p' }, { value: 360, label: '360p' }];
    return (
      <div className="space-y-6">
        {k.type === 'video-convert' && !k.to && (
          <Seg<VideoOut> label="Output format" value={vid.to} onChange={(v) => setVid({ to: v })} disabled={disabled}
            options={[{ value: 'mp4', label: 'MP4' }, { value: 'mov', label: 'MOV' }, { value: 'webm', label: 'WebM' }, { value: 'mkv', label: 'MKV' }]} />
        )}
        {k.type === 'video-convert' && k.to && <p className="text-[0.95rem]"><span className="font-bold">Output:</span> {tool.to} ({k.to === 'webm' ? 'VP8 + Opus' : 'H.264 + AAC'})</p>}

        {k.type === 'video-compress' ? (
          <Seg label="Compression" value={vid.compress} onChange={(v) => setVid({ compress: v })} disabled={disabled}
            options={[{ value: 'light', label: 'Light' }, { value: 'medium', label: 'Medium' }, { value: 'strong', label: 'Strong' }]} />
        ) : k.type === 'video-convert' && (
          <Seg label="Quality" value={vid.quality} onChange={(v) => setVid({ quality: v })} disabled={disabled}
            options={[{ value: 'high', label: 'High' }, { value: 'balanced', label: 'Balanced' }, { value: 'small', label: 'Smaller file' }]} />
        )}

        {k.type === 'video-resize' && k.mode === 'resize' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <NumberField id="vw" label="Width" value={vid.width} onChange={(n) => setVid({ width: n })} min={16} max={7680} suffix="px" />
              <NumberField id="vh" label="Height" value={vid.customHeight} onChange={(n) => setVid({ customHeight: n })} min={16} max={4320} suffix="px" />
            </div>
            <Toggle checked={vid.lockAspect} onChange={(v) => setVid({ lockAspect: v })} label="Keep aspect ratio" hint={vid.lockAspect ? 'Uses the width; height follows the original shape.' : 'Stretches to the exact size.'} disabled={disabled} />
            <p className="hint">Sizes are rounded to even numbers, which video encoders require.</p>
          </div>
        ) : (
          <Seg label={k.type === 'video-resize' ? 'Target resolution' : 'Resolution'} value={vid.height} onChange={(v) => setVid({ height: v })} disabled={disabled}
            options={k.type === 'video-resize' ? resOpts.slice(1) : resOpts} />
        )}
        {(k.type !== 'video-resize' || k.mode === 'resolution') && <p className="hint -mt-3">Videos are never upscaled; a lower target than the source just keeps the original size.</p>}

        <div className="space-y-4">
          {k.type === 'video-convert' && (
            <Toggle checked={vid.fastCopy} onChange={(v) => setVid({ fastCopy: v })} disabled={disabled} label="Fast mode (no re-encode when possible)"
              hint="If the codecs already fit the new format, streams are copied – instant and lossless. Quality settings then don’t apply." />
          )}
          <Toggle checked={vid.removeAudio} onChange={(v) => setVid({ removeAudio: v })} label="Remove audio" disabled={disabled} />
        </div>
      </div>
    );
  }
  if (k.type === 'video-thumbnail') {
    const th = s.thumb;
    const setTh = (p: Partial<typeof th>) => set({ ...s, thumb: { ...th, ...p } });
    return (
      <div className="space-y-6">
        <div>
          <label htmlFor="tt" className="label">Moment: {formatDuration(th.time, true)}</label>
          <input id="tt" type="range" className="range" min={0} max={Math.max(0.1, (duration ?? 10) - 0.05)} step={0.04} value={th.time} onChange={(e) => setTh({ time: Number(e.target.value) })} disabled={disabled || !duration} />
          {!duration && <p className="hint">Add a video to choose a moment.</p>}
        </div>
        <Seg label="Format" value={th.format} onChange={(v) => setTh({ format: v })} disabled={disabled} options={[{ value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }]} />
        <Seg label="Width" value={th.width} onChange={(v) => setTh({ width: v })} disabled={disabled} options={[{ value: 0, label: 'Original' }, { value: 1920, label: '1920' }, { value: 1280, label: '1280' }, { value: 640, label: '640' }]} />
      </div>
    );
  }
  if (k.type === 'video-frames') {
    const fr = s.frames;
    const setFr = (p: Partial<typeof fr>) => set({ ...s, frames: { ...fr, ...p } });
    const end = fr.end > fr.start ? fr.end : duration ?? 0;
    const len = Math.max(0, end - fr.start);
    const expected = fr.mode === 'interval' ? Math.ceil(len / Math.max(0.04, fr.every)) : fr.count;
    return (
      <div className="space-y-6">
        <Seg label="Extract" value={fr.mode} onChange={(v) => setFr({ mode: v })} disabled={disabled} options={[{ value: 'interval', label: 'Every few seconds' }, { value: 'count', label: 'A set number' }]} />
        {fr.mode === 'interval'
          ? <NumberField id="fe" label="One frame every" value={fr.every} onChange={(n) => setFr({ every: n })} min={0.04} step={0.5} suffix="sec" />
          : <NumberField id="fc" label="Number of frames" value={fr.count} onChange={(n) => setFr({ count: Math.min(MAX_FRAMES, Math.round(n)) })} min={1} max={MAX_FRAMES} />}
        <div className="grid grid-cols-2 gap-3">
          <NumberField id="fs" label="Start" value={fr.start} onChange={(n) => setFr({ start: n })} min={0} step={0.5} suffix="sec" />
          <NumberField id="fend" label="End" value={fr.end} onChange={(n) => setFr({ end: n })} min={0} step={0.5} suffix="sec" placeholder={duration ? duration.toFixed(1) : 'end'} />
        </div>
        <Seg label="Format" value={fr.format} onChange={(v) => setFr({ format: v })} disabled={disabled} options={[{ value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }]} />
        <Seg label="Width" value={fr.width} onChange={(v) => setFr({ width: v })} disabled={disabled} options={[{ value: 0, label: 'Original' }, { value: 1280, label: '1280' }, { value: 640, label: '640' }, { value: 320, label: '320' }]} />
        {duration ? (
          <p className={`text-[0.95rem] font-semibold ${expected > MAX_FRAMES ? 'text-danger' : ''}`}>
            About {expected} frame{expected === 1 ? '' : 's'}{expected > MAX_FRAMES ? ` – over the ${MAX_FRAMES} limit` : ''}
          </p>
        ) : null}
      </div>
    );
  }

  // ── audio
  const fixed = (k.type === 'audio-convert' || k.type === 'audio-extract') && k.to;
  const lossless = LOSSLESS.includes(aud.to);
  const brs = aud.to === 'opus' ? [64, 96, 128, 192, 256] : [96, 128, 192, 256, 320];
  return (
    <div className="space-y-6">
      {!fixed && (
        <Seg<AudioOut> label="Output format" value={aud.to} onChange={(v) => setAud({ to: v, bitrate: v === 'opus' && aud.bitrate > 256 ? 192 : aud.bitrate })} disabled={disabled}
          options={(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'] as AudioOut[]).map((f) => ({ value: f, label: f.toUpperCase() }))} />
      )}
      {fixed && <p className="text-[0.95rem]"><span className="font-bold">Output:</span> {tool.to}{lossless ? ' (lossless)' : ''}</p>}
      {lossless ? (
        <p className="hint">{aud.to.toUpperCase()} is lossless, so there’s no bitrate to pick – quality matches the source.</p>
      ) : (
        <Seg label="Bitrate" value={aud.bitrate} onChange={(v) => setAud({ bitrate: v })} disabled={disabled || (aud.fastCopy && k.type === 'audio-extract')}
          options={brs.map((b) => ({ value: b, label: `${b} kbps` }))} />
      )}
      <div className="grid sm:grid-cols-2 gap-5">
        <Seg label="Sample rate" value={aud.sampleRate} onChange={(v) => setAud({ sampleRate: v })} disabled={disabled}
          options={[{ value: 0, label: 'Original' }, { value: 44100, label: '44.1 kHz' }, { value: 48000, label: '48 kHz' }]} />
        <Seg label="Channels" value={aud.channels} onChange={(v) => setAud({ channels: v })} disabled={disabled}
          options={[{ value: 0, label: 'Original' }, { value: 2, label: 'Stereo' }, { value: 1, label: 'Mono' }]} />
      </div>
      {aud.to === 'opus' && aud.sampleRate === 44100 && <p className="hint -mt-3">Opus always uses 48 kHz.</p>}
      {k.type === 'audio-extract' && (
        <Toggle checked={aud.fastCopy} onChange={(v) => setAud({ fastCopy: v })} disabled={disabled} label="Copy the original audio when possible"
          hint="If the video’s audio is already in this format (e.g. AAC for M4A), it’s copied untouched – faster and lossless. Bitrate then doesn’t apply." />
      )}
    </div>
  );
}

type ImageSettingsTo = ImageOut | 'same' | 'smart';
