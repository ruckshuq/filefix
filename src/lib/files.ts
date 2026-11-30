import { IMAGE_IN, VIDEO_IN, AUDIO_IN, type Tool } from '../data/tools';
import { extOf } from './format';

export type Detected =
  | 'png' | 'jpg' | 'gif' | 'bmp' | 'webp' | 'tiff' | 'avif'
  | 'mp4' | 'mov' | 'm4a' | 'webm' | 'mkv' | 'avi'
  | 'wav' | 'mp3' | 'flac' | 'ogg' | 'aac'
  | 'unknown';

/** Identify a file by its first bytes so renamed or mislabelled files are caught. */
export async function sniff(file: File): Promise<Detected> {
  const b = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const ascii = (o: number, n: number) => String.fromCharCode(...b.slice(o, o + n));
  if (b.length < 4) return 'unknown';
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (ascii(0, 3) === 'GIF') return 'gif';
  if (ascii(0, 2) === 'BM') return 'bmp';
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 0x2a)) return 'tiff';
  if (ascii(0, 4) === 'RIFF') {
    const t = ascii(8, 4);
    if (t === 'WEBP') return 'webp';
    if (t === 'WAVE') return 'wav';
    if (t.startsWith('AVI')) return 'avi';
  }
  if (ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4);
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (brand === 'qt  ') return 'mov';
    if (brand.startsWith('M4A') || brand.startsWith('M4B')) return 'm4a';
    return 'mp4';
  }
  if (['moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(ascii(4, 4))) return 'mov';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    // EBML: WebM and Matroska share the header; the DocType string tells them apart.
    return ascii(0, 64).includes('webm') ? 'webm' : 'mkv';
  }
  if (ascii(0, 4) === 'fLaC') return 'flac';
  if (ascii(0, 4) === 'OggS') return 'ogg';
  if (ascii(0, 3) === 'ID3') return 'mp3';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'aac'; // ADTS
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'mp3'; // MPEG audio frame sync
  return 'unknown';
}

export type Kind = 'image' | 'video' | 'audio' | 'other';
export function kindOfExt(ext: string): Kind {
  if (IMAGE_IN.includes(ext)) return 'image';
  if (VIDEO_IN.includes(ext)) return 'video';
  if (AUDIO_IN.includes(ext)) return 'audio';
  return 'other';
}

const SNIFF_FAMILY: Record<Detected, string[]> = {
  png: ['png'], jpg: ['jpg', 'jpeg'], gif: ['gif'], bmp: ['bmp'], webp: ['webp'], tiff: ['tiff', 'tif'], avif: ['avif'],
  mp4: ['mp4', 'm4v', 'mov', 'm4a'], mov: ['mov', 'mp4', 'm4v'], m4a: ['m4a', 'mp4', 'aac'],
  webm: ['webm', 'mkv'], mkv: ['mkv', 'webm'], avi: ['avi'],
  wav: ['wav'], mp3: ['mp3'], flac: ['flac'], ogg: ['ogg', 'opus'], aac: ['aac', 'm4a'], unknown: [],
};

export const SIZE_WARN = 500 * 1024 * 1024; // 500 MB
export const SIZE_MAX = 2 * 1024 * 1024 * 1024; // 2 GB – WebAssembly memory ceiling
export const IMAGE_MAX = 200 * 1024 * 1024;

export interface Validation { ok: boolean; error?: string; warning?: string; detected: Detected }

/** Validate a file for a tool by extension *and* content. */
export async function validateForTool(file: File, tool: Tool): Promise<Validation> {
  const ext = extOf(file.name);
  if (file.size === 0) return { ok: false, detected: 'unknown', error: 'This file is empty (0 bytes).' };
  const detected = await sniff(file);
  const accepted = tool.accept;
  const list = [...new Set(accepted.map((a) => (a === 'jpeg' ? 'jpg' : a === 'tif' ? 'tiff' : a).toUpperCase()))].join(', ');
  const extOk = accepted.includes(ext);
  // Content may legitimately belong to a family (e.g. MOV and MP4 share ISO-BMFF)
  const contentOk = detected !== 'unknown' && SNIFF_FAMILY[detected].some((e) => accepted.includes(e));

  if (!extOk && !contentOk) {
    return { ok: false, detected, error: `${ext ? `.${ext.toUpperCase()}` : 'This file type'} isn't supported here. This tool accepts ${list}.` };
  }
  const isMedia = tool.category !== 'image';
  if (detected === 'unknown' && !isMedia) {
    return { ok: false, detected, error: "This doesn't look like a valid image – the file may be damaged or mislabelled." };
  }
  const max = isMedia ? SIZE_MAX : IMAGE_MAX;
  if (file.size > max) {
    return { ok: false, detected, error: `This file is too large to process in a browser (limit ${isMedia ? '2 GB' : '200 MB'}).` };
  }
  let warning: string | undefined;
  if (extOk && !contentOk && detected !== 'unknown') warning = `Named .${ext} but the contents look like ${detected.toUpperCase()}. We'll try anyway.`;
  if (!extOk && contentOk) warning = `Named .${ext || '?'} but it's really ${detected.toUpperCase()} – processing it as ${detected.toUpperCase()}.`;
  if (isMedia && file.size > SIZE_WARN) warning = 'Big file: this may take a while and could exceed your browser’s memory on some devices.';
  return { ok: true, detected, warning };
}
