import type { AudioOut } from '../data/tools';
export const LOSSLESS: AudioOut[] = ['wav', 'flac'];
export const MAX_FRAMES = 300;

let avifSupport: Promise<boolean> | null = null;
/** Can this browser *encode* AVIF? (Decoding support is separate.) */
export function canEncodeAvif(): Promise<boolean> {
  avifSupport ??= new Promise((res) => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 2;
      c.toBlob((b) => res(!!b && b.type === 'image/avif'), 'image/avif', 0.5);
    } catch { res(false); }
  });
  return avifSupport;
}
