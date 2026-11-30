// FFmpeg.wasm wrapper. Loaded lazily – nothing here is fetched until a video or
// audio tool actually runs. Uses the single-threaded core (no SharedArrayBuffer,
// so no cross-origin isolation headers needed).
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import { extOf, uid } from '../format';

export type EngineStatus =
  | { phase: 'download'; loaded: number; total: number }
  | { phase: 'init' }
  | { phase: 'ready' };

export class MediaError extends Error {
  constructor(message: string, public detail?: string) { super(message); }
}
export class CancelledError extends Error { constructor() { super('Cancelled'); } }

const BASE = String(import.meta.env.VITE_FFMPEG_BASE || `${import.meta.env.BASE_URL}ffmpeg`).replace(/\/$/, '');

let ff: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;
let blobs: { core: string; wasm: string } | null = null;
let encoderSet: Set<string> | null = null;
const logSinks = new Set<(line: string) => void>();

async function fetchBlobUrl(url: string, mime: string, onBytes: (loaded: number, total: number) => void): Promise<string> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new MediaError(`Couldn’t download the processing engine (HTTP ${res.status}).`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onBytes(loaded, total);
  }
  return URL.createObjectURL(new Blob(chunks as BlobPart[], { type: mime }));
}

export function isEngineLoaded() { return !!ff; }

export async function loadEngine(onStatus?: (s: EngineStatus) => void): Promise<FFmpeg> {
  if (ff) return ff;
  if (loading) return loading;
  loading = (async () => {
    try {
      if (!blobs) {
        let jsBytes = 0, jsTotal = 0, wBytes = 0, wTotal = 0;
        const report = () => onStatus?.({ phase: 'download', loaded: jsBytes + wBytes, total: jsTotal && wTotal ? jsTotal + wTotal : 0 });
        const [core, wasm] = await Promise.all([
          fetchBlobUrl(`${BASE}/ffmpeg-core.js`, 'text/javascript', (l, t) => { jsBytes = l; jsTotal = t; report(); }),
          fetchBlobUrl(`${BASE}/ffmpeg-core.wasm`, 'application/wasm', (l, t) => { wBytes = l; wTotal = t; report(); }),
        ]);
        blobs = { core, wasm };
      }
      onStatus?.({ phase: 'init' });
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const inst = new FFmpeg();
      inst.on('log', ({ message }) => logSinks.forEach((s) => s(message)));
      await inst.load({ coreURL: blobs.core, wasmURL: blobs.wasm });
      ff = inst;
      onStatus?.({ phase: 'ready' });
      return inst;
    } catch (e) {
      if (e instanceof MediaError) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      throw new MediaError(
        /memory|allocate/i.test(msg)
          ? 'Your browser couldn’t allocate enough memory to start the video engine. Close other tabs and try again.'
          : 'The video/audio engine failed to start in this browser. Try an up-to-date Chrome, Edge, Firefox or Safari.',
        msg,
      );
    } finally {
      loading = null;
    }
  })();
  return loading;
}

// FFmpeg is one process: serialise every job through a queue.
let chain: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

function hardReset() {
  try { ff?.terminate(); } catch { /* already gone */ }
  ff = null;
  encoderSet = null;
}

export interface RunOptions {
  /** media length in seconds of the segment being processed, for % progress */
  duration?: number;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Run an ffmpeg command, capturing logs and parsing real progress from `time=`. */
async function exec(inst: FFmpeg, args: string[], opts: RunOptions = {}): Promise<{ code: number; logs: string[] }> {
  const logs: string[] = [];
  const sink = (line: string) => {
    logs.push(line);
    if (logs.length > 400) logs.splice(0, 100);
    if (opts.duration && opts.onProgress) {
      const m = line.match(/time=\s*(-?\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (m) {
        const t = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
        if (t >= 0) opts.onProgress(Math.min(0.99, t / opts.duration));
      }
    }
  };
  logSinks.add(sink);
  const onAbort = () => hardReset();
  opts.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const code = await inst.exec(args);
    if (opts.signal?.aborted) throw new CancelledError();
    return { code, logs };
  } catch (e) {
    if (opts.signal?.aborted) throw new CancelledError();
    const msg = e instanceof Error ? e.message : String(e);
    hardReset(); // the wasm instance is unusable after a crash
    if (/Cannot enlarge memory|out of memory|OOM|allocation failed/i.test(msg)) {
      throw new MediaError('Ran out of browser memory while processing. Try a smaller file, lower resolution, or close other tabs.', msg);
    }
    if (/out of bounds|unreachable|Aborted/i.test(msg)) {
      throw new MediaError('The browser engine crashed on this file. It may be too large for your device’s memory, or use an unusual encoding. Try a lower resolution or another format.', msg);
    }
    throw new MediaError('Processing crashed unexpectedly.', msg);
  } finally {
    logSinks.delete(sink);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

/** Turn ffmpeg's log tail into a human error. */
export function explainFailure(logs: string[]): MediaError {
  const tail = logs.slice(-25).join('\n');
  const rules: [RegExp, string][] = [
    [/Unknown encoder|Encoder .* not found/i, 'This output codec isn’t available in the browser engine.'],
    [/Decoder .* not found|no decoder|unsupported codec|Could not find codec parameters/i, 'This file uses a codec the browser engine can’t decode.'],
    [/does not contain any stream|Output file .* does not contain any stream|matches no streams/i, 'The file has no usable audio or video stream for this conversion.'],
    [/Invalid data found when processing input|moov atom not found|EBML header parsing failed/i, 'The file looks damaged or incomplete, so it couldn’t be read.'],
    [/Could not write header|Invalid argument/i, 'These streams can’t be stored in the chosen format. Try turning off fast copy or picking another format.'],
    [/Cannot allocate memory|memory/i, 'Ran out of browser memory. Try a smaller file or a lower resolution.'],
  ];
  for (const [re, msg] of rules) if (re.test(tail)) return new MediaError(msg, tail);
  return new MediaError('The conversion failed. The file may be damaged or use an unusual format.', tail);
}

export async function getEncoders(onStatus?: (s: EngineStatus) => void): Promise<Set<string>> {
  if (encoderSet) return encoderSet;
  const inst = await loadEngine(onStatus);
  const { logs } = await exclusive(() => exec(inst, ['-hide_banner', '-encoders']));
  const set = new Set<string>();
  for (const l of logs) {
    const m = l.match(/^\s*[VAS][A-Z.]{5}\s+(\S+)/);
    if (m && m[1] !== '=') set.add(m[1]);
  }
  encoderSet = set;
  return set;
}

export async function requireEncoders(names: string[], onStatus?: (s: EngineStatus) => void) {
  const set = await getEncoders(onStatus);
  if (set.size === 0) return; // couldn't list – let ffmpeg itself report
  const missing = names.filter((n) => !set.has(n));
  if (missing.length) throw new MediaError(`This browser build of FFmpeg doesn’t include the ${missing.join(', ')} encoder, so this conversion isn’t available.`);
}

export interface Job {
  /** path of the mounted input */
  input: string;
  /** directory for outputs */
  outDir: string;
  run: (args: string[], opts?: RunOptions) => Promise<{ code: number; logs: string[] }>;
  probe: () => Promise<ProbeInfo>;
  read: (path: string) => Promise<Uint8Array>;
  list: (dir: string) => Promise<string[]>;
}

/** Mount a File read-only (WORKERFS: no copy into wasm memory), run work, clean up. */
export function withFile<T>(file: File, work: (job: Job) => Promise<T>, onStatus?: (s: EngineStatus) => void): Promise<T> {
  return exclusive(async () => {
    const inst = await loadEngine(onStatus);
    const id = uid();
    const inDir = `/in_${id}`, outDir = `/out_${id}`;
    await inst.createDir(inDir);
    await inst.createDir(outDir);
    let mounted = false;
    let input = `${inDir}/${file.name}`;
    try {
      try {
        await inst.mount('WORKERFS' as never, { files: [file] }, inDir);
        mounted = true;
      } catch {
        input = `${inDir}/input.${extOf(file.name) || 'bin'}`;
        await inst.writeFile(input, new Uint8Array(await file.arrayBuffer()));
      }
      let cachedProbe: ProbeInfo | null = null;
      const job: Job = {
        input,
        outDir,
        run: (args, opts) => exec(ff ?? inst, ['-hide_banner', '-nostdin', '-y', ...args], opts),
        probe: async () => (cachedProbe ??= await probeFile(inst, input, file.size)),
        read: async (p) => (await inst.readFile(p)) as Uint8Array,
        list: async (d) => (await inst.listDir(d)).filter((n) => !n.isDir).map((n) => n.name),
      };
      return await work(job);
    } finally {
      // Clean up the virtual FS, even after errors (the instance may be gone after a cancel).
      if (ff === inst) {
        try {
          for (const n of await inst.listDir(outDir)) if (!n.isDir) await inst.deleteFile(`${outDir}/${n.name}`);
          await inst.deleteDir(outDir);
          if (mounted) await inst.unmount(inDir);
          else await inst.deleteFile(input).catch(() => undefined);
          await inst.deleteDir(inDir);
        } catch { /* best effort */ }
      }
    }
  });
}

// ── Probing ────────────────────────────────────────────────────────────────
export interface StreamInfo {
  index: number;
  type: 'video' | 'audio' | 'subtitle' | 'data' | 'attachment';
  codec: string;
  codecLong?: string;
  profile?: string;
  width?: number;
  height?: number;
  fps?: number;
  pixFmt?: string;
  sampleRate?: number;
  channels?: number;
  channelLayout?: string;
  bitrate?: number;
  duration?: number;
  rotation?: number;
  language?: string;
  attachedPic?: boolean;
}
export interface ProbeInfo {
  duration: number;
  size: number;
  bitrate?: number;
  format?: string;
  formatLong?: string;
  streams: StreamInfo[];
  tags: Record<string, string>;
  video?: StreamInfo;
  audio?: StreamInfo;
}

const num = (v: unknown) => (v == null || v === '' || v === 'N/A' ? undefined : Number(v));
const rate = (r?: string) => {
  if (!r || r === '0/0') return undefined;
  const [a, b] = r.split('/').map(Number);
  return b ? Math.round((a / b) * 1000) / 1000 : a;
};

async function probeFile(inst: FFmpeg, input: string, size: number): Promise<ProbeInfo> {
  const out = `/probe_${uid()}.json`;
  try {
    const code = await inst.ffprobe(['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', input, '-o', out]);
    const text = (await inst.readFile(out, 'utf8')) as string;
    await inst.deleteFile(out).catch(() => undefined);
    if (code !== 0 && !text) throw new Error('ffprobe failed');
    const j = JSON.parse(text);
    const streams: StreamInfo[] = (j.streams ?? []).map((s: Record<string, any>) => {
      const rot = s.side_data_list?.find((d: Record<string, unknown>) => d.rotation != null)?.rotation ?? s.tags?.rotate;
      return {
        index: s.index,
        type: s.codec_type,
        codec: s.codec_name ?? 'unknown',
        codecLong: s.codec_long_name,
        profile: s.profile,
        width: num(s.width),
        height: num(s.height),
        fps: rate(s.avg_frame_rate) || rate(s.r_frame_rate),
        pixFmt: s.pix_fmt,
        sampleRate: num(s.sample_rate),
        channels: num(s.channels),
        channelLayout: s.channel_layout,
        bitrate: num(s.bit_rate),
        duration: num(s.duration),
        rotation: num(rot),
        language: s.tags?.language,
        attachedPic: s.disposition?.attached_pic === 1,
      } as StreamInfo;
    });
    const fmt = j.format ?? {};
    const duration = num(fmt.duration) ?? Math.max(0, ...streams.map((s) => s.duration ?? 0));
    if (!streams.length) throw new MediaError('No audio or video streams were found in this file. It may be damaged.');
    return {
      duration: duration || 0,
      size,
      bitrate: num(fmt.bit_rate),
      format: fmt.format_name,
      formatLong: fmt.format_long_name,
      streams,
      tags: fmt.tags ?? {},
      video: streams.find((s) => s.type === 'video' && !s.attachedPic),
      audio: streams.find((s) => s.type === 'audio'),
    };
  } catch (e) {
    if (e instanceof MediaError) throw e;
    throw new MediaError('Couldn’t read this file’s structure. It may be damaged or not a real media file.', String(e));
  }
}
