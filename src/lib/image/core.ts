// Image pipeline shared by the Web Worker and the main-thread fallback.
// decode → crop → resize → flatten (if needed) → encode. Pure Canvas APIs.
import type { ImageOut } from '../../data/tools';
import type { Detected } from '../files';

export interface Crop { x: number; y: number; w: number; h: number }
export interface Resize { width?: number; height?: number; percent?: number; lockAspect: boolean }
export interface ImageOps {
  to: ImageOut | 'same' | 'smart';
  /** 0..1, used by JPG / WebP / AVIF */
  quality: number;
  /** fill colour for formats without alpha */
  background: string;
  resize?: Resize;
  crop?: Crop;
  /** downscale so the long edge is at most this many px */
  maxDimension?: number;
  /** don't produce output, just measure */
  infoOnly?: boolean;
}
export interface ImageResult {
  blob?: Blob;
  format: ImageOut;
  width: number;
  height: number;
  srcWidth: number;
  srcHeight: number;
  hasAlpha: boolean;
}

export const MIME: Record<ImageOut, string> = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp',
};

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function ctx2d(c: AnyCanvas): Ctx {
  const ctx = c.getContext('2d', { willReadFrequently: false }) as Ctx | null;
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  return ctx;
}

async function decode(file: Blob, fmt: Detected): Promise<ImageBitmap> {
  if (fmt === 'tiff') {
    const UTIF = (await import('utif2')).default;
    const buf = await file.arrayBuffer();
    const ifds = UTIF.decode(buf);
    // pick the largest page (some TIFFs store a thumbnail first)
    const page = ifds.reduce((best, cur) => {
      const area = (i: typeof cur) => Number((i as Record<string, unknown>)['t256']?.toString() ?? 0) * Number((i as Record<string, unknown>)['t257']?.toString() ?? 0);
      return area(cur) > area(best) ? cur : best;
    }, ifds[0]);
    if (!page) throw new Error('This TIFF has no readable image.');
    UTIF.decodeImage(buf, page);
    const rgba = UTIF.toRGBA8(page);
    const w = (page as unknown as { width: number }).width, h = (page as unknown as { height: number }).height;
    if (!w || !h) throw new Error('This TIFF uses an unsupported compression.');
    return createImageBitmap(new ImageData(new Uint8ClampedArray(rgba.subarray(0, w * h * 4)), w, h));
  }
  try {
    return await createImageBitmap(file);
  } catch {
    if (fmt === 'avif') throw new Error('Your browser can’t read AVIF images. Try a recent Chrome, Edge, Firefox or Safari 16+.');
    throw new Error('Couldn’t decode this image – it may be damaged or use an unsupported variant.');
  }
}

function detectAlpha(ctx: Ctx, w: number, h: number): boolean {
  // Sample a grid instead of every pixel – fast on huge images, accurate enough.
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) if (data[(y * w + x) * 4 + 3] < 255) return true;
  }
  return false;
}

function encodeBmp(ctx: Ctx, w: number, h: number): Blob {
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + rowSize * h;
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint16(0, 0x4d42, true); v.setUint32(2, size, true); v.setUint32(10, 54, true);
  v.setUint32(14, 40, true); v.setInt32(18, w, true); v.setInt32(22, h, true);
  v.setUint16(26, 1, true); v.setUint16(28, 24, true); v.setUint32(34, rowSize * h, true);
  v.setInt32(38, 2835, true); v.setInt32(42, 2835, true);
  const px = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(buf);
  for (let y = 0; y < h; y++) {
    const row = 54 + (h - 1 - y) * rowSize;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, o = row + x * 3;
      out[o] = px[i + 2]; out[o + 1] = px[i + 1]; out[o + 2] = px[i];
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

async function encode(c: AnyCanvas, ctx: Ctx, fmt: ImageOut, quality: number): Promise<Blob> {
  if (fmt === 'bmp') return encodeBmp(ctx, c.width, c.height);
  const type = MIME[fmt];
  const q = fmt === 'png' ? undefined : quality;
  const blob: Blob | null = 'convertToBlob' in c
    ? await (c as OffscreenCanvas).convertToBlob({ type, quality: q })
    : await new Promise<Blob | null>((res) => (c as HTMLCanvasElement).toBlob(res, type, q));
  if (!blob) throw new Error('The browser failed to encode the image (it may be too large).');
  // Browsers silently fall back to PNG for formats they can't encode – never pretend.
  if (blob.type !== type) throw new Error(`Your browser can’t create ${fmt.toUpperCase()} files. Choose another output format.`);
  return blob;
}

export function resolveOutput(to: ImageOps['to'], src: Detected, hasAlpha: boolean): ImageOut {
  if (to === 'same' || to === 'smart') {
    if (src === 'jpg') return 'jpg';
    if (src === 'webp') return 'webp';
    if (src === 'avif') return 'avif';
    if (to === 'smart') return hasAlpha ? 'webp' : 'jpg';
    return 'png';
  }
  return to;
}

const MAX_PIXELS = 16384 * 16384;

export async function processImage(file: Blob, fmt: Detected, ops: ImageOps): Promise<ImageResult> {
  const bmp = await decode(file, fmt);
  const srcWidth = bmp.width, srcHeight = bmp.height;
  try {
    let sx = 0, sy = 0, sw = srcWidth, sh = srcHeight;
    if (ops.crop) {
      sx = Math.max(0, Math.round(ops.crop.x)); sy = Math.max(0, Math.round(ops.crop.y));
      sw = Math.min(srcWidth - sx, Math.round(ops.crop.w)); sh = Math.min(srcHeight - sy, Math.round(ops.crop.h));
      if (sw < 1 || sh < 1) throw new Error('The crop area is empty.');
    }
    let dw = sw, dh = sh;
    const r = ops.resize;
    if (r) {
      if (r.percent) { dw = sw * (r.percent / 100); dh = sh * (r.percent / 100); }
      else if (r.width && r.height && !r.lockAspect) { dw = r.width; dh = r.height; }
      else if (r.width && r.height) { const s = Math.min(r.width / sw, r.height / sh); dw = sw * s; dh = sh * s; }
      else if (r.width) { dw = r.width; dh = sh * (r.width / sw); }
      else if (r.height) { dh = r.height; dw = sw * (r.height / sh); }
    }
    if (ops.maxDimension && Math.max(dw, dh) > ops.maxDimension) {
      const s = ops.maxDimension / Math.max(dw, dh); dw *= s; dh *= s;
    }
    dw = Math.max(1, Math.round(dw)); dh = Math.max(1, Math.round(dh));
    if (dw * dh > MAX_PIXELS) throw new Error(`Output of ${dw}×${dh}px is larger than browsers can handle.`);

    const c = makeCanvas(dw, dh);
    const ctx = ctx2d(c);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, dw, dh);
    const hasAlpha = fmt === 'jpg' || fmt === 'bmp' ? false : detectAlpha(ctx, dw, dh);
    const out = resolveOutput(ops.to, fmt, hasAlpha);
    if (ops.infoOnly) return { format: out, width: dw, height: dh, srcWidth, srcHeight, hasAlpha };

    if ((out === 'jpg' || out === 'bmp') && hasAlpha) {
      // Paint the chosen background *behind* the existing pixels.
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = ops.background || '#ffffff';
      ctx.fillRect(0, 0, dw, dh);
      ctx.globalCompositeOperation = 'source-over';
    }
    const blob = await encode(c, ctx, out, ops.quality);
    return { blob, format: out, width: dw, height: dh, srcWidth, srcHeight, hasAlpha };
  } finally {
    bmp.close();
  }
}
