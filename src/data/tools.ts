// Tool registry – pure data (no React) so the build scripts can import it for
// prerendering, the sitemap and search.

export type Category = 'image' | 'video' | 'audio';
export type ImageOut = 'png' | 'jpg' | 'webp' | 'avif' | 'bmp';
export type VideoOut = 'mp4' | 'mov' | 'webm' | 'mkv';
export type AudioOut = 'mp3' | 'wav' | 'm4a' | 'aac' | 'flac' | 'ogg' | 'opus';

export type ToolKind =
  | { type: 'image-convert'; to?: ImageOut }
  | { type: 'image-compress' }
  | { type: 'image-quality' }
  | { type: 'image-resize' }
  | { type: 'image-crop' }
  | { type: 'image-info'; mode: 'dimensions' | 'metadata' }
  | { type: 'video-convert'; to?: VideoOut }
  | { type: 'video-compress' }
  | { type: 'video-resize'; mode: 'resize' | 'resolution' }
  | { type: 'video-info'; mode: 'metadata' | 'duration' }
  | { type: 'video-thumbnail' }
  | { type: 'video-frames' }
  | { type: 'audio-convert'; to?: AudioOut }
  | { type: 'audio-extract'; to?: AudioOut };

export interface Tool {
  slug: string;
  category: Category;
  group: 'convert' | 'utility' | 'extract';
  title: string;
  /** one-line summary used on cards */
  short: string;
  /** meta description (≤ 160 chars) */
  description: string;
  accept: string[];
  from?: string;
  to?: string;
  kind: ToolKind;
  multiple: boolean;
  popular?: boolean;
  keywords: string[];
}

export const IMAGE_IN = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'avif'];
export const VIDEO_IN = ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'];
export const AUDIO_IN = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'];

const U = (s: string) => s.toUpperCase();
const extsFor = (label: string): string[] => {
  const l = label.toLowerCase();
  if (l === 'jpg') return ['jpg', 'jpeg'];
  if (l === 'jpeg') return ['jpeg', 'jpg'];
  if (l === 'tiff') return ['tiff', 'tif'];
  if (l === 'mp4') return ['mp4', 'm4v'];
  return [l];
};

function imgConv(from: string, to: ImageOut, popular = false): Tool {
  const keepsAlpha = to === 'png' || to === 'webp' || to === 'avif';
  return {
    slug: `${from}-to-${to}`,
    category: 'image',
    group: 'convert',
    title: `${U(from)} to ${U(to)}`,
    short: `Turn ${U(from)} images into ${U(to)}${keepsAlpha ? ', transparency kept' : ''}.`,
    description: `Convert ${U(from)} to ${U(to)} online for free. Batch convert in your browser${keepsAlpha ? ' with transparency preserved' : ''} – no uploads, no sign-up.`,
    accept: extsFor(from),
    from: U(from),
    to: U(to),
    kind: { type: 'image-convert', to },
    multiple: true,
    popular,
    keywords: [from, to, 'convert', 'image', 'picture', 'photo'],
  };
}

function vidConv(from: string, to: VideoOut, popular = false): Tool {
  return {
    slug: `${from}-to-${to}`,
    category: 'video',
    group: 'convert',
    title: `${U(from)} to ${U(to)}`,
    short: `Convert ${U(from)} videos to ${U(to)}, with quality and resolution options.`,
    description: `Convert ${U(from)} to ${U(to)} free in your browser. Pick quality and resolution, convert in batches. Your video never leaves your device.`,
    accept: extsFor(from),
    from: U(from),
    to: U(to),
    kind: { type: 'video-convert', to },
    multiple: true,
    popular,
    keywords: [from, to, 'convert', 'video', 'movie', 'clip'],
  };
}

function audConv(from: string, to: AudioOut, popular = false): Tool {
  return {
    slug: `${from}-to-${to}`,
    category: 'audio',
    group: 'convert',
    title: `${U(from)} to ${U(to)}`,
    short: `Convert ${U(from)} audio to ${U(to)} with your choice of bitrate.`,
    description: `Convert ${U(from)} to ${U(to)} online for free. Choose the bitrate, convert many files at once – processed locally, never uploaded.`,
    accept: extsFor(from),
    from: U(from),
    to: U(to),
    kind: { type: 'audio-convert', to },
    multiple: true,
    popular,
    keywords: [from, to, 'convert', 'audio', 'sound', 'music', 'song'],
  };
}

function extract(from: string, to: AudioOut, popular = false): Tool {
  return {
    slug: `${from}-to-${to}`,
    category: 'audio',
    group: 'extract',
    title: `${U(from)} to ${U(to)}`,
    short: `Pull the audio out of ${U(from)} videos as ${U(to)}.`,
    description: `Extract audio from ${U(from)} video and save it as ${U(to)}. Choose the bitrate, batch convert, all inside your browser – free and private.`,
    accept: extsFor(from),
    from: U(from),
    to: U(to),
    kind: { type: 'audio-extract', to },
    multiple: true,
    popular,
    keywords: [from, to, 'extract', 'audio', 'rip', 'sound', 'video to audio', 'music'],
  };
}

export const TOOLS: Tool[] = [
  // ── Image conversions
  imgConv('png', 'jpg', true),
  imgConv('jpg', 'png', true),
  imgConv('jpeg', 'png'),
  imgConv('png', 'webp', true),
  imgConv('webp', 'png', true),
  imgConv('webp', 'jpg'),
  imgConv('jpg', 'webp'),
  imgConv('gif', 'png'),
  imgConv('bmp', 'png'),
  imgConv('tiff', 'png'),
  imgConv('avif', 'png'),
  imgConv('avif', 'jpg'),
  // ── Image utilities
  {
    slug: 'image-compressor', category: 'image', group: 'utility', title: 'Image compressor',
    short: 'Shrink JPG, PNG and WebP files while keeping them sharp.',
    description: 'Compress JPG, PNG, WebP and more in your browser. Control quality and size, see exactly how much you saved. Free, private, batch ready.',
    accept: IMAGE_IN, kind: { type: 'image-compress' }, multiple: true, popular: true,
    keywords: ['compress', 'reduce', 'shrink', 'smaller', 'optimize', 'image', 'photo', 'jpg', 'png', 'size'],
  },
  {
    slug: 'image-resizer', category: 'image', group: 'utility', title: 'Image resizer',
    short: 'Resize by pixels or percentage, aspect ratio locked.',
    description: 'Resize images to exact pixel dimensions or by percentage. Keep the aspect ratio, batch resize and download as ZIP – right in your browser.',
    accept: IMAGE_IN, kind: { type: 'image-resize' }, multiple: true, popular: true,
    keywords: ['resize', 'scale', 'dimensions', 'width', 'height', 'smaller', 'bigger', 'image'],
  },
  {
    slug: 'image-cropper', category: 'image', group: 'utility', title: 'Image cropper',
    short: 'Drag to crop, or use 1:1, 4:3, 16:9 and 9:16 presets.',
    description: 'Crop images online with a drag-to-select editor and aspect ratio presets for posts, stories and thumbnails. Free and private.',
    accept: IMAGE_IN, kind: { type: 'image-crop' }, multiple: false,
    keywords: ['crop', 'cut', 'trim', 'aspect', 'square', 'instagram', 'story', 'image'],
  },
  {
    slug: 'image-converter', category: 'image', group: 'utility', title: 'Image converter',
    short: 'Any image to PNG, JPG, WebP, BMP or AVIF.',
    description: 'Convert images between PNG, JPG, WebP, GIF, BMP, TIFF and AVIF. Batch convert and download as ZIP – processed locally in your browser.',
    accept: IMAGE_IN, kind: { type: 'image-convert' }, multiple: true, popular: true,
    keywords: ['convert', 'format', 'image', 'png', 'jpg', 'webp', 'avif', 'bmp', 'tiff', 'gif', 'batch'],
  },
  {
    slug: 'image-quality', category: 'image', group: 'utility', title: 'Image quality adjuster',
    short: 'Dial JPG, WebP or AVIF quality up or down.',
    description: 'Adjust image quality from 1 to 100 and compare file sizes. Works with JPG, WebP and AVIF output, entirely in your browser.',
    accept: IMAGE_IN, kind: { type: 'image-quality' }, multiple: true,
    keywords: ['quality', 'jpeg quality', 'adjust', 'image', 'compression level'],
  },
  {
    slug: 'image-dimensions', category: 'image', group: 'utility', title: 'Image dimension viewer',
    short: 'Width, height, aspect ratio and megapixels at a glance.',
    description: 'Check the width, height, aspect ratio and megapixels of any image instantly. Drop in many images at once. Nothing is uploaded.',
    accept: IMAGE_IN, kind: { type: 'image-info', mode: 'dimensions' }, multiple: true,
    keywords: ['dimensions', 'size', 'width', 'height', 'resolution', 'aspect ratio', 'pixels', 'image'],
  },
  {
    slug: 'image-metadata', category: 'image', group: 'utility', title: 'Image metadata viewer',
    short: 'See EXIF camera, date and GPS data hidden in photos.',
    description: 'View EXIF, GPS, camera and date metadata hidden inside your photos. Read locally in your browser so your location data stays private.',
    accept: IMAGE_IN, kind: { type: 'image-info', mode: 'metadata' }, multiple: true,
    keywords: ['metadata', 'exif', 'gps', 'camera', 'info', 'details', 'photo', 'image'],
  },

  // ── Video conversions
  vidConv('mp4', 'mov'),
  vidConv('mov', 'mp4', true),
  vidConv('mp4', 'webm'),
  vidConv('webm', 'mp4', true),
  vidConv('mov', 'webm'),
  vidConv('mkv', 'mp4', true),
  vidConv('avi', 'mp4'),
  // ── Video utilities
  {
    slug: 'video-compressor', category: 'video', group: 'utility', title: 'Video compressor',
    short: 'Make videos smaller for sharing, with optional downscaling.',
    description: 'Compress MP4, MOV, WebM, MKV and AVI videos in your browser. Choose the strength and resolution, see the real size saved. Free and private.',
    accept: VIDEO_IN, kind: { type: 'video-compress' }, multiple: true, popular: true,
    keywords: ['compress', 'reduce', 'shrink', 'smaller', 'video', 'mp4', 'discord', 'email', 'size'],
  },
  {
    slug: 'video-converter', category: 'video', group: 'utility', title: 'Video converter',
    short: 'Any video to MP4, MOV, WebM or MKV.',
    description: 'Convert videos between MP4, MOV, WebM, MKV, AVI and M4V. Pick quality and resolution, batch convert – all inside your browser.',
    accept: VIDEO_IN, kind: { type: 'video-convert' }, multiple: true,
    keywords: ['convert', 'format', 'video', 'mp4', 'mov', 'webm', 'mkv', 'avi'],
  },
  {
    slug: 'video-resizer', category: 'video', group: 'utility', title: 'Video resizer',
    short: 'Set an exact width and height for any video.',
    description: 'Resize videos to custom pixel dimensions with the aspect ratio locked or free. Runs locally in your browser, no upload needed.',
    accept: VIDEO_IN, kind: { type: 'video-resize', mode: 'resize' }, multiple: true,
    keywords: ['resize', 'scale', 'dimensions', 'width', 'height', 'video'],
  },
  {
    slug: 'video-resolution', category: 'video', group: 'utility', title: 'Video resolution changer',
    short: 'Switch to 1080p, 720p, 480p or 360p in one click.',
    description: 'Change video resolution to 4K, 1440p, 1080p, 720p, 480p or 360p. Fast, free and private – your video stays on your device.',
    accept: VIDEO_IN, kind: { type: 'video-resize', mode: 'resolution' }, multiple: true,
    keywords: ['resolution', '1080p', '720p', '480p', '4k', 'downscale', 'video', 'quality'],
  },
  {
    slug: 'video-metadata', category: 'video', group: 'utility', title: 'Video metadata viewer',
    short: 'Codecs, bitrate, frame rate and every stream inside.',
    description: 'Inspect video metadata: container, codecs, bitrate, frame rate, resolution, audio tracks and tags. Read locally, nothing uploaded.',
    accept: VIDEO_IN, kind: { type: 'video-info', mode: 'metadata' }, multiple: true,
    keywords: ['metadata', 'info', 'codec', 'bitrate', 'fps', 'frame rate', 'details', 'video', 'ffprobe'],
  },
  {
    slug: 'video-duration', category: 'video', group: 'utility', title: 'Video duration viewer',
    short: 'Exact length of one video, or the total of many.',
    description: 'Find the exact duration of your videos and the total length of a whole batch. Works with MP4, MOV, WebM, MKV and AVI in your browser.',
    accept: VIDEO_IN, kind: { type: 'video-info', mode: 'duration' }, multiple: true,
    keywords: ['duration', 'length', 'time', 'how long', 'runtime', 'video'],
  },
  {
    slug: 'video-thumbnail', category: 'video', group: 'utility', title: 'Video thumbnail generator',
    short: 'Pick a moment, save it as a JPG or PNG thumbnail.',
    description: 'Create a thumbnail from any moment in your video. Scrub to the perfect frame and save it as JPG or PNG – free and private.',
    accept: VIDEO_IN, kind: { type: 'video-thumbnail' }, multiple: false, popular: true,
    keywords: ['thumbnail', 'cover', 'poster', 'screenshot', 'frame', 'still', 'video', 'youtube'],
  },
  {
    slug: 'video-frames', category: 'video', group: 'utility', title: 'Video frame extractor',
    short: 'Export frames at an interval, download them all as ZIP.',
    description: 'Extract frames from a video every few seconds or as an even set, then download them all as a ZIP. Runs entirely in your browser.',
    accept: VIDEO_IN, kind: { type: 'video-frames' }, multiple: false,
    keywords: ['frames', 'extract', 'images', 'stills', 'screenshots', 'sequence', 'video to images', 'video to jpg', 'video to png'],
  },

  // ── Audio conversions
  audConv('wav', 'mp3', true),
  audConv('mp3', 'wav'),
  audConv('m4a', 'mp3', true),
  audConv('flac', 'mp3'),
  audConv('ogg', 'mp3'),
  audConv('aac', 'mp3'),
  audConv('mp3', 'm4a'),
  audConv('wav', 'flac'),
  {
    slug: 'audio-converter', category: 'audio', group: 'utility', title: 'Audio converter',
    short: 'Any audio to MP3, WAV, M4A, AAC, FLAC, OGG or Opus.',
    description: 'Convert audio between MP3, WAV, M4A, AAC, FLAC, OGG and Opus with bitrates up to 320 kbps. Batch ready, processed in your browser.',
    accept: AUDIO_IN, kind: { type: 'audio-convert' }, multiple: true,
    keywords: ['convert', 'audio', 'format', 'mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'music'],
  },
  // ── Video → audio extraction
  extract('mp4', 'mp3', true),
  extract('mov', 'mp3', true),
  extract('webm', 'mp3'),
  extract('mkv', 'mp3'),
  extract('avi', 'mp3'),
  extract('mp4', 'wav'),
  extract('mov', 'wav'),
  extract('mp4', 'm4a'),
  {
    slug: 'extract-audio', category: 'audio', group: 'extract', title: 'Extract audio from video',
    short: 'Any video in, the soundtrack out in the format you pick.',
    description: 'Extract the audio from MP4, MOV, WebM, MKV or AVI videos as MP3, WAV, M4A, FLAC, OGG or Opus. Free, fast and private.',
    accept: VIDEO_IN, kind: { type: 'audio-extract' }, multiple: true, popular: true,
    keywords: ['extract', 'audio', 'video to audio', 'video to mp3', 'rip', 'soundtrack', 'music', 'sound'],
  },
];

export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug);

export const CATEGORY_INFO: Record<Category, { name: string; path: string; blurb: string; title: string; description: string }> = {
  image: {
    name: 'Image tools', path: '/image-tools', blurb: 'Convert, compress, resize and crop pictures.',
    title: 'Free image tools – convert, compress, resize & crop',
    description: 'Convert PNG, JPG, WebP, GIF, BMP, TIFF and AVIF, compress, resize and crop images – free, private and right in your browser.',
  },
  video: {
    name: 'Video tools', path: '/video-tools', blurb: 'Convert, compress, resize and grab frames.',
    title: 'Free video tools – convert, compress & resize video',
    description: 'Convert MP4, MOV, WebM, MKV and AVI, compress and resize videos, make thumbnails and extract frames – all inside your browser.',
  },
  audio: {
    name: 'Audio tools', path: '/audio-tools', blurb: 'Convert audio and pull sound out of videos.',
    title: 'Free audio tools – convert audio & extract from video',
    description: 'Convert MP3, WAV, M4A, AAC, FLAC, OGG and Opus or extract audio from any video. Choose your bitrate, process locally, download instantly.',
  },
};

export const toolPath = (t: Tool) => `/tools/${t.slug}`;

/** Search with simple normalisation: "mp4 mp3", "mp4 2 mp3", "png→jpg" all work. */
export function searchTools(query: string, limit = 8): Tool[] {
  const q = query.toLowerCase().replace(/→|->|➡|\b2\b/g, ' to ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const words = q.split(' ').filter((w) => w && w !== 'to' && w !== 'convert' && w !== 'converter');
  const pair = q.match(/^([a-z0-9]+) (?:to )?([a-z0-9]+)$/);
  const scored = TOOLS.map((t) => {
    const hay = `${t.title} ${t.slug.replace(/-/g, ' ')} ${t.keywords.join(' ')} ${t.short}`.toLowerCase();
    let s = 0;
    if (pair && t.from && t.to) {
      const f = pair[1], to = pair[2];
      if (t.accept.includes(f) && t.to.toLowerCase() === (to === 'jpeg' ? 'jpg' : to)) s += 100;
    }
    if (t.title.toLowerCase() === q) s += 80;
    if (t.title.toLowerCase().startsWith(q)) s += 30;
    for (const w of words) {
      if (t.title.toLowerCase().includes(w)) s += 12;
      else if (hay.includes(w)) s += 5;
      else s -= 8;
    }
    if (t.popular) s += 1;
    return { t, s };
  }).filter((x) => x.s > 0);
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => x.t);
}

/** Tools that accept a given extension, best matches first (used by the homepage drop zone). */
export function toolsForExtension(ext: string): Tool[] {
  return TOOLS.filter((t) => t.accept.includes(ext)).sort((a, b) => Number(!!b.popular) - Number(!!a.popular));
}

export interface StaticPage { path: string; title: string; description: string; heading: string }
export const STATIC_PAGES: StaticPage[] = [
  { path: '/', title: 'FileFix – Free private file converter for images, video & audio', heading: 'Every file. One simple solution.', description: 'Convert, compress, resize and transform images, videos and audio right in your browser. Free, fast and private – your files never leave your device.' },
  { path: '/tools', title: 'All tools – FileFix', heading: 'All tools', description: `Every FileFix tool in one place: ${TOOLS.length} free converters and utilities for images, video and audio that run privately in your browser.` },
  { path: '/about', title: 'About FileFix', heading: 'About FileFix', description: 'FileFix is a free file toolkit that converts images, video and audio entirely in your browser, so your files stay on your device.' },
  { path: '/privacy', title: 'Privacy policy – FileFix', heading: 'Privacy policy', description: 'How FileFix handles your data: files are processed locally in your browser and never uploaded. Read what we store and why.' },
  { path: '/terms', title: 'Terms and conditions – FileFix', heading: 'Terms and conditions', description: 'The terms for using FileFix, the free in-browser file converter: acceptable use, your content, disclaimers and liability.' },
  { path: '/contact', title: 'Contact – FileFix', heading: 'Contact us', description: 'Questions, bug reports or feature ideas for FileFix? Send us a message.' },
  { path: '/history', title: 'Conversion history – FileFix', heading: 'Conversion history', description: 'Your recent FileFix conversions, stored only in this browser.' },
];
