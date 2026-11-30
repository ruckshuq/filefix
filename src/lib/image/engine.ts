// Runs image jobs in a Web Worker (OffscreenCanvas) so big images never freeze
// the UI; falls back to the main thread on browsers without OffscreenCanvas.
import { processImage, type ImageOps, type ImageResult } from './core';
import type { Detected } from '../files';

const workerCapable =
  typeof Worker !== 'undefined' &&
  typeof OffscreenCanvas !== 'undefined' &&
  'convertToBlob' in OffscreenCanvas.prototype;

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (r: ImageResult) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (!workerCapable) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, ok, result, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      ok ? p.resolve(result) : p.reject(new Error(error));
    };
    worker.onerror = () => {
      pending.forEach((p) => p.reject(new Error('Image worker crashed – the image may be too large.')));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

export async function runImageJob(file: Blob, fmt: Detected, ops: ImageOps): Promise<ImageResult> {
  const w = getWorker();
  if (!w) return processImage(file, fmt, ops);
  const id = ++seq;
  return new Promise<ImageResult>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, file, fmt, ops });
  });
}

/** Small preview for formats the <img> tag can't show (TIFF) */
export async function previewUrl(file: File, fmt: Detected): Promise<string | null> {
  if (fmt !== 'tiff') return URL.createObjectURL(file);
  try {
    const r = await runImageJob(file, fmt, { to: 'png', quality: 0.8, background: '#fff', maxDimension: 480 });
    return r.blob ? URL.createObjectURL(r.blob) : null;
  } catch { return null; }
}

export async function readMetadata(file: File): Promise<Record<string, unknown> | null> {
  const exifr = (await import('exifr')).default;
  try {
    const data = await exifr.parse(file, { tiff: true, exif: true, gps: true, iptc: true, xmp: true, icc: false, jfif: true, ihdr: true, mergeOutput: true, translateValues: true, reviveValues: true });
    return data ?? null;
  } catch {
    return null;
  }
}
