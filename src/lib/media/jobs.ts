// Video & audio jobs: builds FFmpeg arguments per tool and returns real output files.
import type { AudioOut, VideoOut } from '../../data/tools';
import { baseName, formatDuration } from '../format';
import { LOSSLESS, MAX_FRAMES } from '../constants';
import {
  withFile, requireEncoders, explainFailure, MediaError, CancelledError,
  type EngineStatus, type Job, type ProbeInfo,
} from './ffmpeg';

export interface OutputFile { name: string; blob: Blob; note?: string }
export interface MediaCallbacks {
  onStatus?: (s: EngineStatus) => void;
  onProgress?: (ratio: number) => void;
  onStage?: (label: string) => void;
  signal?: AbortSignal;
}

const VIDEO_MIME: Record<VideoOut, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska' };
const AUDIO_MIME: Record<AudioOut, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg',
};

async function readOut(job: Job, path: string, name: string, mime: string, note?: string): Promise<OutputFile> {
  const data = await job.read(path);
  if (!data || data.byteLength === 0) throw new MediaError('The conversion produced an empty file, so it was discarded.');
  return { name, blob: new Blob([data as BlobPart], { type: mime }), note };
}

function requireVideo(info: ProbeInfo) {
  if (!info.video) throw new MediaError('No video track found in this file.');
  return info.video;
}

/** Displayed size, accounting for phone rotation metadata. */
function displaySize(info: ProbeInfo) {
  const v = info.video;
  if (!v?.width || !v.height) return { w: 0, h: 0 };
  const rotated = Math.abs(v.rotation ?? 0) % 180 === 90;
  return rotated ? { w: v.height, h: v.width } : { w: v.width, h: v.height };
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

// ── Video ──────────────────────────────────────────────────────────────────
export type Quality = 'high' | 'balanced' | 'small';
export interface VideoSettings {
  to: VideoOut;
  quality: Quality;
  /** target height (e.g. 720) or 0 for original */
  height: number;
  /** custom size for the resizer */
  custom?: { width: number; height: number; lockAspect: boolean };
  fastCopy: boolean;
  removeAudio: boolean;
  /** compressor strength */
  compress?: 'light' | 'medium' | 'strong';
}

const X264_CRF: Record<Quality, number> = { high: 20, balanced: 24, small: 30 };
const VP8: Record<Quality, { crf: number; bpp: number }> = { high: { crf: 6, bpp: 0.12 }, balanced: { crf: 10, bpp: 0.08 }, small: { crf: 20, bpp: 0.045 } };
const OPUS = ['-c:a', 'opus', '-strict', '-2', '-ar', '48000'];
const COMPRESS_CRF: Record<NonNullable<VideoSettings['compress']>, number> = { light: 26, medium: 29, strong: 33 };

function remuxable(info: ProbeInfo, to: VideoOut): boolean {
  const v = info.video?.codec, a = info.audio?.codec;
  const okV: Record<VideoOut, string[]> = {
    mp4: ['h264', 'hevc', 'av1'],
    mov: ['h264', 'hevc', 'prores'],
    mkv: ['h264', 'hevc', 'mpeg4', 'vp8', 'vp9', 'av1', 'mpeg2video', 'theora'],
    webm: ['vp8', 'vp9', 'av1'],
  };
  const okA: Record<VideoOut, string[]> = {
    mp4: ['aac', 'mp3', 'alac', 'opus', 'ac3'],
    mov: ['aac', 'mp3', 'alac', 'pcm_s16le', 'pcm_s24le'],
    mkv: ['aac', 'mp3', 'opus', 'vorbis', 'flac', 'ac3', 'pcm_s16le', 'alac'],
    webm: ['opus', 'vorbis'],
  };
  if (!v || !okV[to].includes(v)) return false;
  // every audio stream must fit too
  return info.streams.filter((s) => s.type === 'audio').every((s) => okA[to].includes(s.codec)) || !a;
}

function scaleFilter(info: ProbeInfo, s: VideoSettings): string {
  const { w, h } = displaySize(info);
  if (s.custom) {
    const cw = s.custom.width, ch = s.custom.height;
    if (s.custom.lockAspect) {
      if (cw && w) return `scale=${even(cw)}:-2`;
      if (ch) return `scale=-2:${even(ch)}`;
    } else if (cw && ch) return `scale=${even(cw)}:${even(ch)},setsar=1`;
  }
  if (s.height && h && s.height < Math.min(w, h)) {
    // "720p" means the short edge – works for both landscape and portrait video
    return w >= h ? `scale=-2:${s.height}` : `scale=${s.height}:-2`;
  }
  return 'scale=trunc(iw/2)*2:trunc(ih/2)*2'; // yuv420p needs even dimensions
}

function containerArgs(to: VideoOut) {
  if (to === 'mp4') return ['-movflags', '+faststart', '-f', 'mp4'];
  if (to === 'mov') return ['-movflags', '+faststart', '-f', 'mov'];
  if (to === 'webm') return ['-f', 'webm'];
  return ['-f', 'matroska'];
}

export async function convertVideo(file: File, s: VideoSettings, cb: MediaCallbacks): Promise<OutputFile[]> {
  // Note: in the @ffmpeg/core 0.12 wasm build libvpx-vp9, libopus and mjpeg crash
  // ("memory access out of bounds"), so WebM uses VP8 + FFmpeg's native Opus encoder.
  const needs = s.to === 'webm' ? ['libvpx', 'opus'] : ['libx264', 'aac'];
  await requireEncoders(needs, cb.onStatus);
  return withFile(file, async (job) => {
    cb.onStage?.('Reading video');
    const info = await job.probe();
    requireVideo(info);
    const out = `${job.outDir}/output.${s.to}`;
    const suffix = s.compress ? '-compressed' : s.height || s.custom ? `-${s.custom ? `${s.custom.width || 'auto'}x${s.custom.height || 'auto'}` : `${s.height}p`}` : '';
    const name = `${baseName(file.name)}${suffix}.${s.to}`;
    const runOpts = { duration: info.duration, onProgress: cb.onProgress, signal: cb.signal };

    const resized = !!s.custom || (!!s.height && s.height < Math.min(displaySize(info).w, displaySize(info).h));
    if (s.fastCopy && !s.compress && !resized && remuxable(info, s.to)) {
      cb.onStage?.('Remuxing (no quality loss)');
      const { code } = await job.run([
        '-i', job.input, '-map', '0:v:0', ...(s.removeAudio ? ['-an'] : ['-map', '0:a?']),
        '-c', 'copy', ...(info.video?.codec === 'hevc' && (s.to === 'mp4' || s.to === 'mov') ? ['-tag:v', 'hvc1'] : []), '-map_metadata', '0', ...containerArgs(s.to), out,
      ], runOpts);
      if (code === 0) return [await readOut(job, out, name, VIDEO_MIME[s.to], 'Copied streams without re-encoding – no quality lost.')];
      // fall through to a full re-encode
    }

    cb.onStage?.('Encoding video');
    const vf = scaleFilter(info, s);
    const v = s.to === 'webm'
      ? ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-crf', String(VP8[s.quality].crf), '-b:v', `${vp8Bitrate(info, s)}k`, '-auto-alt-ref', '0']
      : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(s.compress ? COMPRESS_CRF[s.compress] : X264_CRF[s.quality]), '-pix_fmt', 'yuv420p'];
    const abr = s.compress ? (s.compress === 'strong' ? '96k' : '128k') : '160k';
    const a = s.removeAudio || !info.audio ? ['-an'] : s.to === 'webm' ? [...OPUS, '-b:a', '128k'] : ['-c:a', 'aac', '-b:a', abr];
    const { code, logs } = await job.run([
      '-i', job.input, '-map', '0:v:0', ...(s.removeAudio || !info.audio ? [] : ['-map', '0:a:0']),
      '-vf', vf, ...v, ...a, '-map_metadata', '0', ...containerArgs(s.to), out,
    ], runOpts);
    if (code !== 0) throw explainFailure(logs);
    return [await readOut(job, out, name, VIDEO_MIME[s.to])];
  }, cb.onStatus);
}

export async function probeMedia(file: File, cb: MediaCallbacks): Promise<ProbeInfo> {
  return withFile(file, (job) => job.probe(), cb.onStatus);
}

export interface ThumbSettings { time: number; format: 'jpg' | 'png'; width: number /* 0 = original */ }

/** FFmpeg writes PNG (its MJPEG encoder crashes in wasm); JPG is made by the Canvas engine. */
async function stillToFormat(png: Uint8Array, format: 'jpg' | 'png'): Promise<Blob> {
  const blob = new Blob([png as BlobPart], { type: 'image/png' });
  if (format === 'png') return blob;
  const { runImageJob } = await import('../image/engine');
  const r = await runImageJob(blob, 'png', { to: 'jpg', quality: 0.92, background: '#000000' });
  return r.blob!;
}

export async function videoThumbnail(file: File, s: ThumbSettings, cb: MediaCallbacks): Promise<OutputFile[]> {
  const { data, t } = await withFile(file, async (job) => {
    const info = await job.probe();
    requireVideo(info);
    const t = Math.max(0, Math.min(s.time, Math.max(0, info.duration - 0.05)));
    const out = `${job.outDir}/thumb.png`;
    const scale = s.width ? ['-vf', `scale=${even(s.width)}:-2`] : [];
    const { code, logs } = await job.run(['-ss', t.toFixed(3), '-i', job.input, '-frames:v', '1', ...scale, '-update', '1', out], { signal: cb.signal });
    if (code !== 0) throw explainFailure(logs);
    const data = await job.read(out);
    if (!data?.byteLength) throw new MediaError('No frame could be read at that moment. Try a slightly earlier time.');
    return { data, t };
  }, cb.onStatus);
  const stamp = formatDuration(t).replace(/:/g, '-');
  return [{ name: `${baseName(file.name)}-${stamp}.${s.format}`, blob: await stillToFormat(data, s.format) }];
}

export interface FrameSettings { mode: 'interval' | 'count'; every: number; count: number; start: number; end: number; format: 'jpg' | 'png'; width: number }
export async function extractFrames(file: File, s: FrameSettings, cb: MediaCallbacks): Promise<OutputFile[]> {
  const { frames, start, fps } = await withFile(file, async (job) => {
    const info = await job.probe();
    requireVideo(info);
    const start = Math.max(0, Math.min(s.start, info.duration));
    const end = s.end > start ? Math.min(s.end, info.duration) : info.duration;
    const len = end - start;
    if (len <= 0) throw new MediaError('The selected range is empty.');
    const fps = s.mode === 'interval' ? 1 / Math.max(0.04, s.every) : Math.max(1, s.count) / len;
    const expected = Math.ceil(len * fps);
    if (expected > MAX_FRAMES) throw new MediaError(`That would create about ${expected} frames. The limit is ${MAX_FRAMES} – use a longer interval or a shorter range.`);
    const scale = s.width ? `,scale=${even(s.width)}:-2` : '';
    const { code, logs } = await job.run([
      '-ss', start.toFixed(3), '-i', job.input, '-t', len.toFixed(3), '-vf', `fps=${fps}${scale}`, `${job.outDir}/f_%04d.png`,
    ], { duration: len, onProgress: (p) => cb.onProgress?.(p * (s.format === 'jpg' ? 0.7 : 1)), signal: cb.signal });
    if (code !== 0) throw explainFailure(logs);
    const names = (await job.list(job.outDir)).filter((n) => n.startsWith('f_')).sort();
    if (!names.length) throw new MediaError('No frames were produced for that range.');
    const frames: Uint8Array[] = [];
    for (const n of names) frames.push(await job.read(`${job.outDir}/${n}`));
    return { frames, start, fps };
  }, cb.onStatus);
  const outs: OutputFile[] = [];
  for (let i = 0; i < frames.length; i++) {
    if (cb.signal?.aborted) throw new CancelledError();
    const stamp = formatDuration(start + i / fps).replace(/:/g, '-');
    outs.push({ name: `${baseName(file.name)}-${String(i + 1).padStart(3, '0')}-${stamp}.${s.format}`, blob: await stillToFormat(frames[i], s.format) });
    if (s.format === 'jpg') cb.onProgress?.(0.7 + 0.3 * ((i + 1) / frames.length));
  }
  return outs;
}

function vp8Bitrate(info: ProbeInfo, s: VideoSettings): number {
  const { w, h } = displaySize(info);
  let ow = w || 1280, oh = h || 720;
  const short = Math.min(ow, oh);
  if (s.height && s.height < short) { const k = s.height / short; ow *= k; oh *= k; }
  if (s.custom?.width) { const k = s.custom.width / ow; ow = s.custom.width; oh = s.custom.lockAspect ? oh * k : s.custom.height || oh; }
  const fps = Math.min(60, info.video?.fps || 30);
  return Math.round(Math.max(300, (ow * oh * fps * VP8[s.quality].bpp) / 1000));
}

// ── Audio ──────────────────────────────────────────────────────────────────
export interface AudioSettings {
  to: AudioOut;
  bitrate: number; // kbps
  sampleRate: number; // 0 = original
  channels: number; // 0 = original
  fastCopy: boolean;
}
const ENCODER: Record<AudioOut, string> = {
  mp3: 'libmp3lame', m4a: 'aac', aac: 'aac', wav: 'pcm_s16le', flac: 'flac', ogg: 'libvorbis', opus: 'opus', // native opus – libopus crashes in the wasm build
};
const COPYABLE: Record<AudioOut, string[]> = {
  mp3: ['mp3'], m4a: ['aac', 'alac'], aac: ['aac'], wav: ['pcm_s16le', 'pcm_s24le'], flac: ['flac'], ogg: ['vorbis', 'opus'], opus: ['opus'],
};
function audioFormatArgs(to: AudioOut) {
  if (to === 'm4a') return ['-movflags', '+faststart', '-f', 'ipod'];
  if (to === 'aac') return ['-f', 'adts'];
  if (to === 'opus') return ['-f', 'opus'];
  if (to === 'ogg') return ['-f', 'ogg'];
  return ['-f', to];
}

export async function convertAudio(file: File, s: AudioSettings, cb: MediaCallbacks, fromVideo: boolean): Promise<OutputFile[]> {
  await requireEncoders([ENCODER[s.to]], cb.onStatus);
  return withFile(file, async (job) => {
    cb.onStage?.(fromVideo ? 'Finding the audio track' : 'Reading audio');
    const info = await job.probe();
    if (!info.audio) throw new MediaError(fromVideo ? 'This video has no audio track to extract.' : 'No audio stream was found in this file.');
    const out = `${job.outDir}/output.${s.to}`;
    const name = `${baseName(file.name)}.${s.to}`;
    const runOpts = { duration: info.duration, onProgress: cb.onProgress, signal: cb.signal };
    const base = ['-i', job.input, '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '0'];

    if (s.fastCopy && COPYABLE[s.to].includes(info.audio.codec) && !s.sampleRate && !s.channels) {
      cb.onStage?.('Copying audio (no re-encode)');
      const { code } = await job.run([...base, '-c:a', 'copy', ...audioFormatArgs(s.to), out], runOpts);
      if (code === 0) return [await readOut(job, out, name, AUDIO_MIME[s.to], 'Audio copied as-is – original quality, bitrate setting not applied.')];
    }

    cb.onStage?.('Encoding audio');
    const enc = s.to === 'opus' ? [...OPUS] : ['-c:a', ENCODER[s.to]];
    if (!LOSSLESS.includes(s.to)) enc.push('-b:a', `${s.to === 'mp3' ? Math.min(320, s.bitrate) : s.bitrate}k`);
    if (s.to === 'flac') enc.push('-compression_level', '5');
    if (s.sampleRate && s.to !== 'opus') enc.push('-ar', String(s.sampleRate));
    if (s.channels) enc.push('-ac', String(s.channels));
    const { code, logs } = await job.run([...base, ...enc, ...audioFormatArgs(s.to), out], runOpts);
    if (code !== 0) throw explainFailure(logs);
    return [await readOut(job, out, name, AUDIO_MIME[s.to])];
  }, cb.onStatus);
}
