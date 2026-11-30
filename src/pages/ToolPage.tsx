import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle2, Download, FileArchive, FileAudio, FileVideo, ImageIcon, Loader2, RotateCcw, Star, Trash2, X, ShieldCheck, Play,
} from 'lucide-react';
import { CATEGORY_INFO, TOOLS, toolBySlug, type Tool } from '../data/tools';
import { Dropzone } from '../components/Dropzone';
import { ToolGlyph } from '../components/Brand';
import { ToolGrid } from '../components/ToolCard';
import { Container, Crumbs, ProgressBar } from '../components/ui';
import { SettingsPanel } from '../components/tool/Settings';
import { CropEditor, fitRatio } from '../components/tool/CropEditor';
import { InfoView } from '../components/tool/InfoView';
import NotFound from './NotFound';
import { validateForTool, type Detected } from '../lib/files';
import { extOf, formatBytes, formatDuration, sizeChange, uid } from '../lib/format';
import { downloadBlob, downloadZip } from '../lib/download';
import { addHistory, markRecent, useFavorites } from '../lib/storage';
import { takePendingFiles } from '../lib/handoff';
import { useSeo } from '../lib/seo';
import { trackEvent } from '../lib/analytics';
import { defaultSettings, runTool, browserDuration, type AllSettings, type RunResult } from '../lib/runner';
import { CancelledError, type EngineStatus } from '../lib/media/ffmpeg';
import type { OutputFile } from '../lib/media/jobs';

type Status = 'ready' | 'invalid' | 'working' | 'done' | 'error' | 'cancelled';
interface Item {
  id: string;
  file: File;
  detected: Detected;
  status: Status;
  warning?: string;
  message?: string;
  preview?: string | null;
  progress: number | null;
  stage?: string;
  result?: RunResult;
  natural?: { w: number; h: number };
}

export default function ToolPage() {
  const { slug = '' } = useParams();
  const tool = toolBySlug(slug);
  if (!tool) return <NotFound />;
  return <ToolView key={tool.slug} tool={tool} />;
}

function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

function ToolView({ tool }: { tool: Tool }) {
  useSeo(`${tool.title} – free & private | FileFix`, tool.description, `/tools/${tool.slug}`);
  const cat = CATEGORY_INFO[tool.category];
  const { isFav, toggle } = useFavorites();
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useState<AllSettings>(() => defaultSettings(tool));
  const [running, setRunning] = useState(false);
  const [engine, setEngine] = useState<EngineStatus | null>(null);
  const [zipping, setZipping] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const isInfo = tool.kind.type === 'image-info' || tool.kind.type === 'video-info';
  const needsTimeline = tool.kind.type === 'video-thumbnail' || tool.kind.type === 'video-frames';

  useEffect(() => { markRecent(tool.slug); }, [tool.slug]);

  const patch = useCallback((id: string, p: Partial<Item>) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...p } : it))), []);

  const addFiles = useCallback(async (files: File[]) => {
    const fresh: Item[] = await Promise.all(files.map(async (file) => {
      const v = await validateForTool(file, tool);
      return { id: uid(), file, detected: v.detected, status: v.ok ? 'ready' : 'invalid', message: v.error, warning: v.warning, progress: null } as Item;
    }));
    setItems((prev) => {
      if (!tool.multiple) prev.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
      return tool.multiple ? [...prev, ...fresh] : fresh.slice(0, 1);
    });
    // previews (images only – cheap object URLs; TIFF gets a decoded thumbnail)
    if (tool.category === 'image') {
      const { previewUrl, runImageJob } = await import('../lib/image/engine');
      for (const it of fresh) {
        if (it.status !== 'ready') continue;
        const url = await previewUrl(it.file, it.detected);
        let natural: Item['natural'];
        if (tool.kind.type === 'image-crop') {
          try {
            const r = await runImageJob(it.file, it.detected, { to: 'png', quality: 1, background: '#fff', infoOnly: true });
            natural = { w: r.srcWidth, h: r.srcHeight };
          } catch (e) { patch(it.id, { status: 'invalid', message: (e as Error).message }); continue; }
        }
        patch(it.id, { preview: url, natural });
      }
    }
  }, [tool, patch]);

  // files handed over from the homepage
  useEffect(() => {
    const f = takePendingFiles();
    if (f.length) addFiles(f);
  }, [addFiles]);

  // revoke previews & stop jobs on leave
  useEffect(() => () => {
    itemsRef.current.forEach((it) => it.preview && URL.revokeObjectURL(it.preview));
    abort.current?.abort();
  }, []);

  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  // timeline for thumbnail / frames tools
  const first = items.find((i) => i.status !== 'invalid');
  const videoUrl = useObjectUrl(needsTimeline ? first?.file : undefined);
  const [playable, setPlayable] = useState(true);
  useEffect(() => {
    setDuration(null);
    if (!needsTimeline || !first) return;
    let cancelled = false;
    (async () => {
      let d = await browserDuration(first.file);
      if (d == null) {
        setPlayable(false);
        try {
          const { probeMedia } = await import('../lib/media/jobs');
          d = (await probeMedia(first.file, { onStatus: setEngine })).duration;
        } catch (e) {
          if (!cancelled) patch(first.id, { status: 'invalid', message: (e as Error).message });
        }
      } else setPlayable(true);
      if (!cancelled && d) {
        setDuration(d);
        setSettings((s) => ({ ...s, thumb: { ...s.thumb, time: Math.min(s.thumb.time, d! / 2) } }));
      }
    })();
    return () => { cancelled = true; };
  }, [needsTimeline, first?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // crop defaults when the image arrives
  const cropItem = tool.kind.type === 'image-crop' ? first : undefined;
  useEffect(() => {
    if (cropItem?.natural) setSettings((s) => ({ ...s, image: { ...s.image, crop: fitRatio(cropItem.natural!, 0) } }));
  }, [cropItem?.natural]);

  const valid = items.filter((i) => i.status !== 'invalid');
  const toRun = items.filter((i) => i.status === 'ready' || i.status === 'cancelled' || i.status === 'error');
  const finished = valid.length > 0 && valid.every((i) => i.status === 'done' || i.status === 'error') && !running;
  const outputs = valid.flatMap((i) => i.result?.outputs ?? []);
  const anyAlpha = tool.category === 'image' && items.some((i) => i.detected === 'png' || i.detected === 'webp' || i.detected === 'gif' || i.detected === 'avif' || i.detected === 'tiff');

  async function run() {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning(true);
    const queue = itemsRef.current.filter((i) => i.status === 'ready' || i.status === 'cancelled' || i.status === 'error');
    for (const it of queue) {
      if (ctrl.signal.aborted) break;
      patch(it.id, { status: 'working', progress: null, stage: undefined, message: undefined, result: undefined });
      const t0 = performance.now();
      try {
        const result = await runTool(tool, it.file, it.detected, settings, {
          signal: ctrl.signal,
          onStatus: (s) => { setEngine(s); if (s.phase !== 'ready') patch(it.id, { stage: s.phase === 'download' ? 'Loading engine' : 'Starting engine' }); },
          onProgress: (p) => patch(it.id, { progress: p }),
          onStage: (stage) => patch(it.id, { stage, progress: null }),
        });
        if (ctrl.signal.aborted) throw new CancelledError();
        patch(it.id, { status: 'done', result, progress: 1 });
        for (const o of result.outputs.slice(0, 1)) {
          addHistory({
            tool: tool.slug, toolTitle: tool.title, inputName: it.file.name, inputFormat: (it.detected !== 'unknown' ? it.detected : extOf(it.file.name)).toUpperCase(),
            outputName: result.outputs.length > 1 ? `${result.outputs.length} files` : o.name, outputFormat: extOf(o.name).toUpperCase(),
            inputSize: it.file.size, outputSize: result.outputs.reduce((a, x) => a + x.blob.size, 0),
          });
        }
        trackEvent('conversion', { tool: tool.slug, result: 'success', seconds: Math.round((performance.now() - t0) / 1000) });
      } catch (e) {
        if (e instanceof CancelledError || ctrl.signal.aborted) {
          patch(it.id, { status: 'cancelled', progress: null, stage: undefined, message: 'Cancelled' });
          break;
        }
        const msg = e instanceof Error ? e.message : String(e);
        if ((e as { detail?: string }).detail) console.warn('[FileFix]', (e as { detail?: string }).detail);
        patch(it.id, { status: 'error', message: msg, progress: null });
        trackEvent('conversion', { tool: tool.slug, result: 'error' });
      }
    }
    setEngine(null);
    setRunning(false);
    abort.current = null;
  }

  function cancel() { abort.current?.abort(); }
  function removeItem(id: string) {
    setItems((list) => {
      const it = list.find((i) => i.id === id);
      if (it?.preview) URL.revokeObjectURL(it.preview);
      return list.filter((i) => i.id !== id);
    });
  }
  function clearAll() {
    items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
    setItems([]);
  }
  function again() { setItems((list) => list.map((i) => (i.status === 'done' || i.status === 'error' ? { ...i, status: 'ready', result: undefined, progress: null, message: undefined } : i))); }

  async function zipAll() {
    setZipping(0);
    try { await downloadZip(outputs, `filefix-${tool.slug}-${new Date().toISOString().slice(0, 10)}.zip`, setZipping); }
    finally { setZipping(null); }
  }

  useEffect(() => {
    if (finished) document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [finished]);

  const step = items.length === 0 ? 1 : running ? 3 : finished ? 4 : 2;
  const working = items.find((i) => i.status === 'working');
  const overall = valid.length ? (valid.filter((i) => i.status === 'done' || i.status === 'error').length + (working?.progress ?? 0)) / valid.length : 0;
  const related = TOOLS.filter((t) => t.slug !== tool.slug && t.category === tool.category && (t.group === tool.group || t.accept.some((a) => tool.accept.includes(a)))).slice(0, 6);
  const fav = isFav(tool.slug);
  const verb = isInfo ? 'Analyze' : tool.group === 'extract' ? 'Extract audio' : tool.kind.type.includes('compress') ? 'Compress' : tool.kind.type === 'image-resize' || tool.kind.type === 'video-resize' ? 'Resize' : tool.kind.type === 'image-crop' ? 'Crop' : tool.kind.type === 'video-thumbnail' ? 'Create thumbnail' : tool.kind.type === 'video-frames' ? 'Extract frames' : tool.kind.type === 'image-quality' ? 'Apply quality' : 'Convert';

  return (
    <Container className="pb-10">
      <div className="pt-8 sm:pt-10">
        <Crumbs items={[{ to: '/', label: 'Home' }, { to: cat.path, label: cat.name }, { label: tool.title }]} />
        <div className="mt-5 flex items-start gap-4">
          <ToolGlyph tool={tool} size="lg" />
          <div className="flex-1 min-w-0">
            <h1 className="text-[2.2rem] sm:text-[3.1rem] font-extrabold" style={{ fontStretch: '86%' }}>{tool.title}{tool.from ? ' converter' : ''}</h1>
            <p className="mt-2 text-lg text-muted max-w-[60ch]">{tool.description}</p>
          </div>
          <button type="button" onClick={() => toggle(tool.slug)} aria-pressed={fav} className="btn btn-secondary btn-sm hidden sm:inline-flex">
            <Star size={17} className={fav ? 'fill-sun text-sun' : ''} /> {fav ? 'Favorited' : 'Favorite'}
          </button>
        </div>
      </div>

      <ol className="mt-8 flex flex-wrap gap-2" aria-label="Progress">
        {['Upload', isInfo ? 'Review' : 'Settings', isInfo ? 'Analyze' : 'Process', isInfo ? 'Results' : 'Download'].map((label, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          return (
            <li key={label} aria-current={state === 'current' ? 'step' : undefined}
              className={`flex items-center gap-2 rounded-full pl-1.5 pr-3.5 py-1.5 text-[0.92rem] font-bold border-2 ${state === 'current' ? 'bg-sun text-on-candy border-line' : state === 'done' ? 'border-hair text-ink' : 'border-hair text-muted'}`}>
              <span className={`grid place-items-center w-6 h-6 rounded-full text-[0.8rem] ${state === 'current' ? 'bg-on-candy text-sun' : state === 'done' ? 'bg-mint text-on-candy' : 'bg-surface-2'}`}>{state === 'done' ? '✓' : n}</span>
              {label}
            </li>
          );
        })}
      </ol>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
        <section aria-label="Files" className="space-y-4 min-w-0">
          {(tool.multiple || items.length === 0) && !finished && (
            <Dropzone onFiles={addFiles} accept={tool.accept} multiple={tool.multiple} disabled={running}
              title={items.length ? 'Add more files' : tool.multiple ? `Drop ${tool.from ?? (tool.category === 'image' ? 'images' : tool.category === 'video' ? 'videos' : 'audio files')} here` : `Drop your ${tool.from ?? (tool.category === 'image' ? 'image' : 'video')} here`}>
              <p className="text-sm text-muted">Accepts {[...new Set(tool.accept.map((a) => (a === 'jpeg' ? 'jpg' : a === 'tif' ? 'tiff' : a).toUpperCase()))].join(', ')}</p>
            </Dropzone>
          )}

          {cropItem?.preview && cropItem.natural && settings.image.crop && !finished && (
            <div className="panel p-4">
              <CropEditor src={cropItem.preview} natural={cropItem.natural} crop={settings.image.crop} disabled={running}
                onChange={(c) => setSettings((s) => ({ ...s, image: { ...s.image, crop: c } }))} />
            </div>
          )}

          {needsTimeline && first && videoUrl && playable && !finished && (
            <div className="panel p-3">
              <video src={videoUrl} className="w-full max-h-[52vh] rounded-[12px] bg-black" controls={tool.kind.type === 'video-frames'} muted playsInline
                ref={(v) => { if (v && tool.kind.type === 'video-thumbnail' && Math.abs(v.currentTime - settings.thumb.time) > 0.03) v.currentTime = settings.thumb.time; }}
                aria-label="Video preview" />
              {tool.kind.type === 'video-thumbnail' && <p className="hint mt-2 px-1">The preview shows the frame at {formatDuration(settings.thumb.time, true)}. Drag the Moment slider to choose.</p>}
            </div>
          )}

          {items.length > 0 && !finished && (
            <div className="panel">
              <div className="flex items-center justify-between px-4 py-3 border-b-2 border-hair">
                <h2 className="font-bold">{items.length} file{items.length > 1 ? 's' : ''} <span className="text-muted font-medium">({formatBytes(items.reduce((a, i) => a + i.file.size, 0))})</span></h2>
                <button type="button" className="btn btn-quiet btn-sm" onClick={clearAll} disabled={running}><Trash2 size={16} /> Clear all</button>
              </div>
              <ul className="divide-y-2 divide-hair">
                {items.map((it) => <QueueRow key={it.id} item={it} tool={tool} settings={settings} onRemove={() => removeItem(it.id)} disabled={running} />)}
              </ul>
            </div>
          )}

          {finished && (
            <ResultsView tool={tool} items={valid} outputs={outputs} isInfo={isInfo} zipping={zipping} onZip={zipAll}
              onReset={clearAll} onAgain={again} />
          )}
        </section>

        <aside aria-label="Settings" className="lg:sticky lg:top-[88px] space-y-4">
          {!finished && (
            <div className="sticker p-5">
              <h2 className="text-xl font-bold mb-4">{isInfo ? 'Ready when you are' : 'Settings'}</h2>
              <SettingsPanel tool={tool} s={settings} set={setSettings} disabled={running} duration={duration} anyAlpha={anyAlpha} />
              <div className="mt-6 pt-5 border-t-2 border-hair space-y-3">
                {running ? (
                  <>
                    <ProgressBar value={working?.progress == null ? null : overall} label="Overall progress" />
                    <p className="text-[0.95rem] font-semibold" aria-live="polite">
                      {engine?.phase === 'download'
                        ? `Downloading the video engine${engine.total ? ` – ${formatBytes(engine.loaded)} of ${formatBytes(engine.total)}` : ` – ${formatBytes(engine.loaded)}`}. One-time, then cached.`
                        : engine?.phase === 'init' ? 'Starting the engine…'
                        : working ? `${working.stage ?? 'Processing'}${working.progress != null ? ` – ${Math.round(working.progress * 100)}%` : '…'}` : 'Finishing…'}
                    </p>
                    <button type="button" className="btn btn-secondary w-full" onClick={cancel}><X size={18} /> Cancel</button>
                  </>
                ) : (
                  <button type="button" className="btn btn-primary w-full text-lg" disabled={!toRun.length || (tool.kind.type === 'image-crop' && !settings.image.crop) || (needsTimeline && !duration)} onClick={run}>
                    {verb}{toRun.length > 1 ? ` ${toRun.length} files` : ''}
                  </button>
                )}
                {!running && items.length === 0 && <p className="hint text-center">Add {tool.multiple ? 'files' : 'a file'} to start.</p>}
                {!running && items.some((i) => i.status === 'invalid') && !toRun.length && <p className="hint text-center text-danger">Remove the unsupported files or add valid ones.</p>}
              </div>
            </div>
          )}
          <div className="panel p-4 flex gap-3 text-[0.92rem]">
            <ShieldCheck className="text-success shrink-0" size={20} aria-hidden="true" />
            <p className="text-muted">
              Processed on your device – nothing is uploaded.{tool.category !== 'image' && ' The video engine (about 31 MB) downloads once on first use. Speed depends on your device.'}
            </p>
          </div>
        </aside>
      </div>

      <section className="mt-20" aria-labelledby="how">
        <h2 id="how" className="text-2xl font-extrabold">How to use {tool.title.toLowerCase().includes(' to ') ? `the ${tool.title} converter` : `the ${tool.title.toLowerCase()}`}</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['Add your files', `Drop ${tool.multiple ? 'one or more files' : 'a file'} onto the box or press Browse.`],
            [isInfo ? 'Let it read' : 'Pick your settings', isInfo ? 'FileFix reads the file right on your device.' : tool.to ? `Output is ${tool.to}. Adjust ${tool.category === 'audio' ? 'bitrate' : 'quality'} if you like.` : 'Choose the format, size or quality you need.'],
            [isInfo ? 'See the details' : `${verb} and download`, isInfo ? 'Results appear instantly – nothing is uploaded.' : `Press ${verb}, watch the progress, then download${tool.multiple ? ' each file or a ZIP' : ''}.`],
          ].map(([t, d], i) => (
            <li key={t} className="panel p-5">
              <span className="font-display text-3xl font-extrabold text-link">{i + 1}</span>
              <h3 className="mt-1 font-bold text-lg">{t}</h3>
              <p className="text-muted mt-1">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {related.length > 0 && (
        <section className="mt-16" aria-labelledby="related">
          <h2 id="related" className="text-2xl font-extrabold mb-4">Related tools</h2>
          <ToolGrid tools={related} />
        </section>
      )}
    </Container>
  );
}

function KindIcon({ tool }: { tool: Tool }) {
  const Icon = tool.category === 'image' ? ImageIcon : tool.category === 'video' || tool.group === 'extract' ? FileVideo : FileAudio;
  return <Icon size={22} className="text-muted" aria-hidden="true" />;
}

function outLabel(tool: Tool, s: AllSettings, it: Item): string | null {
  const k = tool.kind;
  if (k.type === 'image-info' || k.type === 'video-info') return null;
  if (tool.category === 'image') {
    const to = s.image.to;
    if (to === 'same' || to === 'smart') {
      const d = it.detected;
      if (d === 'jpg' || d === 'webp' || d === 'avif') return d.toUpperCase();
      return to === 'smart' ? 'JPG or WebP' : 'PNG';
    }
    return to.toUpperCase();
  }
  if (k.type === 'video-thumbnail') return s.thumb.format.toUpperCase();
  if (k.type === 'video-frames') return `${s.frames.format.toUpperCase()} frames`;
  if (tool.category === 'video') return (k.type === 'video-compress' ? 'mp4' : s.video.to).toUpperCase();
  return s.audio.to.toUpperCase();
}

const STATUS_STYLE: Record<Status, string> = {
  ready: 'bg-surface-2 text-ink', invalid: 'bg-coral text-on-candy', working: 'bg-sun text-on-candy',
  done: 'bg-mint text-on-candy', error: 'bg-coral text-on-candy', cancelled: 'bg-surface-2 text-ink',
};
const STATUS_TEXT: Record<Status, string> = { ready: 'Ready', invalid: 'Not supported', working: 'Working', done: 'Done', error: 'Failed', cancelled: 'Cancelled' };

function QueueRow({ item, tool, settings, onRemove, disabled }: { item: Item; tool: Tool; settings: AllSettings; onRemove: () => void; disabled: boolean }) {
  const out = item.status === 'invalid' ? null : outLabel(tool, settings, item);
  const from = item.detected !== 'unknown' ? item.detected.toUpperCase() : extOf(item.file.name).toUpperCase() || '?';
  return (
    <li className="p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <div className="w-14 h-14 rounded-[12px] bg-surface-2 border-2 border-hair overflow-hidden grid place-items-center shrink-0 bg-[repeating-conic-gradient(var(--surface-2)_0_25%,var(--bg)_0_50%)] bg-[length:12px_12px]">
          {item.preview ? <img src={item.preview} alt="" className="w-full h-full object-cover" /> : <KindIcon tool={tool} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold truncate" title={item.file.name}>{item.file.name}</p>
          <p className="text-sm text-muted flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
            <span className="badge bg-surface-2 !text-ink border border-hair">{from}</span>
            {out && <><span aria-hidden="true">to</span><span className="badge bg-grape">{out}</span></>}
            <span>{formatBytes(item.file.size)}</span>
          </p>
        </div>
        <span className={`badge ${STATUS_STYLE[item.status]} hidden sm:inline-flex`}>
          {item.status === 'working' && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}{STATUS_TEXT[item.status]}
        </span>
        <button type="button" className="icon-btn" aria-label={`Remove ${item.file.name}`} onClick={onRemove} disabled={disabled}><X size={18} /></button>
      </div>
      {item.status === 'working' && (
        <div className="mt-3 space-y-1.5">
          <ProgressBar value={item.progress} label={`Progress for ${item.file.name}`} />
          <p className="text-sm text-muted">{item.stage ?? 'Processing'}{item.progress != null ? ` – ${Math.round(item.progress * 100)}%` : ''}</p>
        </div>
      )}
      {item.message && item.status !== 'working' && (
        <p className={`mt-2 text-sm font-semibold flex gap-1.5 ${item.status === 'cancelled' ? 'text-muted' : 'text-danger'}`} role={item.status === 'cancelled' ? undefined : 'alert'}>
          {item.status !== 'cancelled' && <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />}{item.message}
        </p>
      )}
      {item.warning && item.status !== 'invalid' && <p className="mt-2 text-sm font-semibold text-warn flex gap-1.5"><AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />{item.warning}</p>}
    </li>
  );
}

function ResultsView({ tool, items, outputs, isInfo, zipping, onZip, onReset, onAgain }: {
  tool: Tool; items: Item[]; outputs: OutputFile[]; isInfo: boolean; zipping: number | null;
  onZip: () => void; onReset: () => void; onAgain: () => void;
}) {
  const ok = items.filter((i) => i.status === 'done');
  const failed = items.filter((i) => i.status === 'error');
  const before = ok.reduce((a, i) => a + i.file.size, 0);
  const after = outputs.reduce((a, o) => a + o.blob.size, 0);
  const change = !isInfo && tool.kind.type !== 'video-frames' && tool.kind.type !== 'video-thumbnail' ? sizeChange(before, after) : null;
  const totalDuration = tool.kind.type === 'video-info' && tool.kind.mode === 'duration' && ok.length > 1
    ? ok.reduce((a, i) => a + (i.result?.info?.kind === 'media' ? i.result.info.probe.duration : 0), 0) : null;

  return (
    <div className="space-y-4 scroll-mt-24" id="results" aria-live="polite">
      <div className="sticker p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className={`grid place-items-center w-12 h-12 rounded-[16px] border-2 border-line shrink-0 ${ok.length ? 'bg-mint' : 'bg-coral'} text-on-candy`} aria-hidden="true">
            {ok.length ? <CheckCircle2 size={26} strokeWidth={2.4} /> : <AlertTriangle size={26} strokeWidth={2.4} />}
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[1.7rem] font-extrabold">
              {ok.length === 0 ? 'Nothing could be processed' : isInfo ? 'Here’s what’s inside' : outputs.length > 1 ? `${outputs.length} files ready` : 'Your file is ready'}
            </h2>
            {!isInfo && ok.length > 0 && (
              <p className="text-muted mt-1">
                {formatBytes(before)} in, {formatBytes(after)} out
                {change && <> – <strong className={change.smaller ? 'text-success' : 'text-warn'}>{change.label}</strong></>}
              </p>
            )}
            {totalDuration != null && <p className="mt-1 font-semibold">Total length of {ok.length} videos: {formatDuration(totalDuration, true)}</p>}
            {failed.length > 0 && <p className="mt-1 text-danger font-semibold">{failed.length} file{failed.length > 1 ? 's' : ''} failed – see the reason below.</p>}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {outputs.length === 1 && <button type="button" className="btn btn-primary" onClick={() => downloadBlob(outputs[0].blob, outputs[0].name)}><Download size={19} /> Download {outputs[0].name.split('.').pop()?.toUpperCase()}</button>}
          {outputs.length > 1 && (
            <button type="button" className="btn btn-primary" onClick={onZip} disabled={zipping != null}>
              {zipping != null ? <><Loader2 size={19} className="animate-spin" /> Zipping {Math.round(zipping * 100)}%</> : <><FileArchive size={19} /> Download all as ZIP</>}
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onReset}><RotateCcw size={18} /> {isInfo ? 'Check another file' : 'Convert another file'}</button>
          {!isInfo && <button type="button" className="btn btn-quiet" onClick={onAgain}>Change settings and redo</button>}
        </div>
      </div>

      <ul className="space-y-3">
        {items.map((it) => <ResultRow key={it.id} item={it} tool={tool} isInfo={isInfo} />)}
      </ul>
    </div>
  );
}

function ResultRow({ item, tool, isInfo }: { item: Item; tool: Tool; isInfo: boolean }) {
  const outs = item.result?.outputs ?? [];
  if (item.status === 'error') {
    return (
      <li className="panel p-4">
        <p className="font-semibold truncate">{item.file.name}</p>
        <p className="mt-1 text-danger font-semibold text-[0.95rem] flex gap-1.5" role="alert"><AlertTriangle size={16} className="mt-1 shrink-0" aria-hidden="true" />{item.message}</p>
      </li>
    );
  }
  if (isInfo && item.result?.info) {
    return (
      <li className="panel p-4 sm:p-5">
        <h3 className="font-bold mb-3 truncate">{item.file.name}</h3>
        <InfoView info={item.result.info} size={item.file.size} />
      </li>
    );
  }
  if (outs.length > 1) {
    return (
      <li className="panel p-4">
        <p className="font-semibold mb-3">{outs.length} frames from {item.file.name}</p>
        <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
          {outs.slice(0, 36).map((o) => <FrameThumb key={o.name} out={o} />)}
        </ul>
        {outs.length > 36 && <p className="hint mt-2">Showing 36 of {outs.length}. The ZIP contains all of them.</p>}
      </li>
    );
  }
  return <>{outs.map((o) => <SingleResult key={o.name} out={o} item={item} tool={tool} />)}</>;
}

function FrameThumb({ out }: { out: OutputFile }) {
  const url = useObjectUrl(out.blob);
  return (
    <li>
      <button type="button" onClick={() => downloadBlob(out.blob, out.name)} className="block w-full rounded-[10px] overflow-hidden border-2 border-hair hover:border-line" aria-label={`Download ${out.name}`}>
        {url && <img src={url} alt="" className="w-full aspect-video object-cover" />}
      </button>
    </li>
  );
}

function SingleResult({ out, item, tool }: { out: OutputFile; item: Item; tool: Tool }) {
  const url = useObjectUrl(out.blob);
  const [play, setPlay] = useState(false);
  const change = tool.kind.type === 'video-thumbnail' ? null : sizeChange(item.file.size, out.blob.size);
  const isImg = out.blob.type.startsWith('image/');
  const isAudio = out.blob.type.startsWith('audio/');
  const isVideo = out.blob.type.startsWith('video/');
  return (
    <li className="panel p-4">
      <div className="flex flex-wrap items-center gap-4">
        {isImg && url && (
          <div className="w-20 h-20 rounded-[12px] overflow-hidden border-2 border-hair shrink-0 bg-[repeating-conic-gradient(var(--surface-2)_0_25%,var(--bg)_0_50%)] bg-[length:12px_12px]">
            <img src={url} alt={`Preview of ${out.name}`} className="w-full h-full object-contain" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-bold truncate" title={out.name}>{out.name}</p>
          <dl className="mt-1 text-sm text-muted flex flex-wrap gap-x-4 gap-y-0.5">
            <div><dt className="inline">Original: </dt><dd className="inline text-ink font-semibold">{formatBytes(item.file.size)}</dd></div>
            <div><dt className="inline">Converted: </dt><dd className="inline text-ink font-semibold">{formatBytes(out.blob.size)}</dd></div>
            {change && <div><dt className="sr-only">Size change</dt><dd className={`inline font-bold ${change.smaller ? 'text-success' : 'text-warn'}`}>{change.label}</dd></div>}
          </dl>
          {out.note && <p className="text-sm mt-1 text-muted">{out.note}</p>}
          {change && !change.smaller && (tool.kind.type === 'image-compress' || tool.kind.type === 'video-compress') && (
            <p className="text-sm mt-1 text-warn font-semibold">This file was already well compressed. Try a stronger setting{tool.category === 'image' ? `, a smaller max size${out.name.endsWith('.webp') ? '' : ', or WebP'}` : ' or a lower resolution'} – or keep your original.</p>
          )}
        </div>
        <div className="flex gap-2">
          {(isAudio || isVideo) && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPlay((p) => !p)} aria-expanded={play}><Play size={16} /> {play ? 'Hide' : 'Play'}</button>}
          <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadBlob(out.blob, out.name)}><Download size={17} /> Download</button>
        </div>
      </div>
      {play && url && (
        <div className="mt-3">
          {isAudio ? <audio src={url} controls autoPlay className="w-full" /> : <video src={url} controls autoPlay playsInline className="w-full max-h-[50vh] rounded-[12px] bg-black" />}
          <p className="hint mt-1">If it doesn’t play here, your browser lacks that codec – the downloaded file still works in apps like VLC.</p>
        </div>
      )}
    </li>
  );
}
