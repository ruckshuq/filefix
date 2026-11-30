import {
  Image, Images, Film, Music, Crop, Scaling, Minimize2, Gauge, Ruler, ScanSearch, Clock, Clapperboard,
  Layers, AudioLines, FileAudio, FileVideo, Info, Repeat, type LucideIcon,
} from 'lucide-react';
import type { Category, Tool } from '../data/tools';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
        <rect x="6" y="6" width="54" height="54" rx="18" fill="#05030d" opacity=".9" />
        <rect x="2" y="2" width="54" height="54" rx="18" fill="#9D7BFF" stroke="#160F2E" strokeWidth="3" />
        <path d="M18 17h22v8H27v6h11v8H27v11h-9z" fill="#FFC93C" stroke="#160F2E" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="44" cy="44" r="6" fill="#FF5DA2" stroke="#160F2E" strokeWidth="3" />
      </svg>
      <span className="font-display text-[1.45rem] font-extrabold tracking-tight" style={{ fontStretch: '85%' }}>FileFix</span>
    </span>
  );
}

export const CAT_COLOR: Record<Category, string> = { image: 'bg-pink', video: 'bg-cyan', audio: 'bg-sun' };
export const CAT_ICON: Record<Category, LucideIcon> = { image: Image, video: Film, audio: Music };

export function toolIcon(t: Tool): LucideIcon {
  switch (t.kind.type) {
    case 'image-convert': return t.to ? Repeat : Images;
    case 'image-compress': return Minimize2;
    case 'image-quality': return Gauge;
    case 'image-resize': return Scaling;
    case 'image-crop': return Crop;
    case 'image-info': return t.kind.mode === 'dimensions' ? Ruler : ScanSearch;
    case 'video-convert': return t.to ? Repeat : FileVideo;
    case 'video-compress': return Minimize2;
    case 'video-resize': return Scaling;
    case 'video-info': return t.kind.mode === 'duration' ? Clock : Info;
    case 'video-thumbnail': return Clapperboard;
    case 'video-frames': return Layers;
    case 'audio-convert': return t.to ? Repeat : FileAudio;
    case 'audio-extract': return AudioLines;
  }
}

export function ToolGlyph({ tool, size = 'md' }: { tool: Tool; size?: 'md' | 'lg' }) {
  const Icon = toolIcon(tool);
  const dim = size === 'lg' ? 'w-14 h-14 rounded-[18px]' : 'w-11 h-11 rounded-[14px]';
  return (
    <span className={`${dim} ${CAT_COLOR[tool.category]} text-on-candy grid place-items-center border-2 border-line shrink-0`} aria-hidden="true">
      <Icon size={size === 'lg' ? 28 : 21} strokeWidth={2.4} />
    </span>
  );
}
