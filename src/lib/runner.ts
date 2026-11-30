// Connects each tool kind to its engine. UI-free.
import type { ImageOut, Tool, AudioOut, VideoOut } from '../data/tools';
import type { Detected } from './files';
import { baseName } from './format';
import type { Crop } from './image/core';
import type { EngineStatus, ProbeInfo } from './media/ffmpeg';
import type { OutputFile, Quality, ThumbSettings, FrameSettings } from './media/jobs';

export interface ImageSettings {
  to: ImageOut | 'same' | 'smart';
  quality: number; // 1..100
  background: string;
  maxDim: number; // 0 = off
  resizeMode: 'px' | 'percent';
  width: number; // 0 = auto
  height: number;
  percent: number;
  lockAspect: boolean;
  crop?: Crop;
}
export interface VideoUiSettings {
  to: VideoOut;
  quality: Quality;
  height: number;
  width: number;
  customHeight: number;
  lockAspect: boolean;
  fastCopy: boolean;
  removeAudio: boolean;
  compress: 'light' | 'medium' | 'strong';
}
export interface AudioUiSettings { to: AudioOut; bitrate: number; sampleRate: number; channels: number; fastCopy: boolean }

export interface AllSettings {
  image: ImageSettings;
  video: VideoUiSettings;
  audio: AudioUiSettings;
  thumb: ThumbSettings;
  frames: FrameSettings;
}

export function defaultSettings(tool: Tool): AllSettings {
  const k = tool.kind;
  const imgTo: ImageSettings['to'] =
    k.type === 'image-convert' ? (k.to ?? 'png')
    : k.type === 'image-compress' ? 'smart'
    : k.type === 'image-quality' ? 'jpg'
    : 'same';
  return {
    image: {
      to: imgTo,
      quality: k.type === 'image-compress' ? 72 : k.type === 'image-quality' ? 80 : 92,
      background: '#ffffff', maxDim: 0, resizeMode: 'px', width: 0, height: 0, percent: 50, lockAspect: true,
    },
    video: {
      to: k.type === 'video-convert' && k.to ? k.to : 'mp4',
      quality: 'balanced',
      height: k.type === 'video-resize' && k.mode === 'resolution' ? 720 : 0,
      width: 1280, customHeight: 720, lockAspect: true,
      fastCopy: true, removeAudio: false, compress: 'medium',
    },
    audio: {
      to: (k.type === 'audio-convert' || k.type === 'audio-extract') && k.to ? k.to : 'mp3',
      bitrate: 192, sampleRate: 0, channels: 0, fastCopy: false,
    },
    thumb: { time: 1, format: 'jpg', width: 0 },
    frames: { mode: 'interval', every: 1, count: 12, start: 0, end: 0, format: 'jpg', width: 0 },
  };
}

export type InfoData =
  | { kind: 'image'; width: number; height: number; hasAlpha: boolean; format: string; meta?: Record<string, unknown> | null }
  | { kind: 'media'; probe: ProbeInfo };

export interface RunResult { outputs: OutputFile[]; info?: InfoData }
export interface RunCallbacks {
  onStatus?: (s: EngineStatus) => void;
  onProgress?: (r: number | null) => void;
  onStage?: (s: string) => void;
  signal?: AbortSignal;
}

const IMG_EXT: Record<ImageOut, string> = { png: 'png', jpg: 'jpg', webp: 'webp', avif: 'avif', bmp: 'bmp' };

export async function runTool(tool: Tool, file: File, detected: Detected, s: AllSettings, cb: RunCallbacks): Promise<RunResult> {
  const k = tool.kind;

  // ── images
  if (tool.category === 'image') {
    const { runImageJob, readMetadata } = await import('./image/engine');
    const fmt = detected === 'unknown' ? 'png' : detected;
    if (k.type === 'image-info') {
      const r = await runImageJob(file, fmt, { to: 'png', quality: 1, background: '#fff', infoOnly: true });
      const meta = k.mode === 'metadata' ? await readMetadata(file) : undefined;
      return { outputs: [], info: { kind: 'image', width: r.srcWidth, height: r.srcHeight, hasAlpha: r.hasAlpha, format: fmt, meta } };
    }
    const i = s.image;
    const resize = k.type === 'image-resize'
      ? (i.resizeMode === 'percent' ? { percent: i.percent, lockAspect: true } : { width: i.width || undefined, height: i.height || undefined, lockAspect: i.lockAspect })
      : undefined;
    if (k.type === 'image-resize' && i.resizeMode === 'px' && !i.width && !i.height) throw new Error('Enter a width or a height first.');
    cb.onProgress?.(null);
    const r = await runImageJob(file, fmt, {
      to: i.to,
      quality: Math.min(1, Math.max(0.01, i.quality / 100)),
      background: i.background,
      resize,
      crop: k.type === 'image-crop' ? i.crop : undefined,
      maxDimension: k.type === 'image-compress' && i.maxDim ? i.maxDim : undefined,
    });
    const suffix = k.type === 'image-resize' ? `-${r.width}x${r.height}` : k.type === 'image-crop' ? '-cropped' : k.type === 'image-compress' ? '-compressed' : '';
    const note = r.hasAlpha && (r.format === 'jpg' || r.format === 'bmp') ? `Transparent areas filled with ${i.background}.` : undefined;
    return { outputs: [{ name: `${baseName(file.name)}${suffix}.${IMG_EXT[r.format]}`, blob: r.blob!, note }] };
  }

  // ── video & audio (FFmpeg)
  const jobs = await import('./media/jobs');
  const mcb = { onStatus: cb.onStatus, onProgress: cb.onProgress, onStage: cb.onStage, signal: cb.signal };

  switch (k.type) {
    case 'video-info': {
      // Duration often doesn't need FFmpeg at all – ask the browser first.
      if (k.mode === 'duration') {
        const d = await browserDuration(file);
        if (d != null) return { outputs: [], info: { kind: 'media', probe: { duration: d, size: file.size, streams: [], tags: {} } } };
      }
      const probe = await jobs.probeMedia(file, mcb);
      return { outputs: [], info: { kind: 'media', probe } };
    }
    case 'video-convert':
    case 'video-compress':
    case 'video-resize': {
      const v = s.video;
      const outs = await jobs.convertVideo(file, {
        to: k.type === 'video-compress' ? 'mp4' : v.to,
        quality: v.quality,
        height: k.type === 'video-resize' && k.mode === 'resize' ? 0 : v.height,
        custom: k.type === 'video-resize' && k.mode === 'resize' ? { width: v.width, height: v.customHeight, lockAspect: v.lockAspect } : undefined,
        fastCopy: k.type === 'video-convert' && v.fastCopy,
        removeAudio: v.removeAudio,
        compress: k.type === 'video-compress' ? v.compress : undefined,
      }, mcb);
      return { outputs: outs };
    }
    case 'video-thumbnail':
      return { outputs: await jobs.videoThumbnail(file, s.thumb, mcb) };
    case 'video-frames':
      return { outputs: await jobs.extractFrames(file, s.frames, mcb) };
    case 'audio-convert':
    case 'audio-extract':
      return { outputs: await jobs.convertAudio(file, s.audio, mcb, k.type === 'audio-extract') };
    default:
      throw new Error('This tool has no processor.');
  }
}

/** Read duration from a <video>/<audio> element; null if the browser can't parse the file. */
export function browserDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith('audio') ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    const done = (v: number | null) => { clearTimeout(t); el.removeAttribute('src'); el.load(); URL.revokeObjectURL(url); resolve(v); };
    const t = setTimeout(() => done(null), 6000);
    el.preload = 'metadata';
    el.muted = true;
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}
