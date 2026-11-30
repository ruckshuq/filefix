import type { InfoData } from '../../lib/runner';
import { aspectLabel, formatBytes, formatDuration } from '../../lib/format';

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-hair last:border-0 text-[0.95rem]">
      <dt className="text-muted shrink-0">{k}</dt>
      <dd className="font-semibold text-right break-all">{v}</dd>
    </div>
  );
}

function fmtVal(v: unknown): string {
  if (v instanceof Date) return v.toLocaleString();
  if (Array.isArray(v)) return v.length > 12 ? `${v.slice(0, 12).join(', ')}…` : v.join(', ');
  if (v instanceof Uint8Array || ArrayBuffer.isView(v)) return `${(v as Uint8Array).byteLength} bytes of binary data`;
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/0+$/, '');
  if (v && typeof v === 'object') return JSON.stringify(v).slice(0, 160);
  return String(v);
}

export function InfoView({ info, size }: { info: InfoData; size: number }) {
  if (info.kind === 'image') {
    const meta = info.meta;
    const gps = meta && typeof meta.latitude === 'number' && typeof meta.longitude === 'number';
    const entries = meta ? Object.entries(meta).filter(([k, v]) => v != null && v !== '' && !['latitude', 'longitude'].includes(k) && !(v instanceof Uint8Array)) : [];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            ['Width', `${info.width}px`], ['Height', `${info.height}px`],
            ['Aspect', aspectLabel(info.width, info.height)], ['Megapixels', ((info.width * info.height) / 1e6).toFixed(2)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-[14px] bg-surface-2 p-3">
              <div className="text-sm text-muted">{k}</div>
              <div className="font-display text-2xl font-extrabold">{v}</div>
            </div>
          ))}
        </div>
        <dl>
          <Row k="Format" v={info.format.toUpperCase()} />
          <Row k="File size" v={formatBytes(size)} />
          <Row k="Transparency" v={info.hasAlpha ? 'Yes' : 'No'} />
        </dl>
        {meta !== undefined && (
          <div>
            <h4 className="font-bold mb-1">Metadata</h4>
            {gps && (
              <p className="rounded-[14px] bg-sun text-on-candy p-3 font-semibold text-[0.95rem] mb-2">
                This photo contains GPS location: {(meta!.latitude as number).toFixed(5)}, {(meta!.longitude as number).toFixed(5)}. Converting it with FileFix removes this data.
              </p>
            )}
            {entries.length ? (
              <dl className="max-h-[420px] overflow-auto pr-1">
                {entries.map(([k, v]) => <Row key={k} k={k} v={fmtVal(v)} />)}
              </dl>
            ) : <p className="text-muted text-[0.95rem]">No EXIF, IPTC or XMP metadata found in this image.</p>}
          </div>
        )}
      </div>
    );
  }

  const p = info.probe;
  if (!p.streams.length) {
    return (
      <div>
        <div className="text-sm text-muted">Duration</div>
        <div className="font-display text-4xl font-extrabold">{formatDuration(p.duration, true)}</div>
        <div className="text-muted text-[0.95rem]">{p.duration.toFixed(3)} seconds, {formatBytes(p.size)}</div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <dl>
        <Row k="Duration" v={`${formatDuration(p.duration, true)} (${p.duration.toFixed(2)} s)`} />
        <Row k="Container" v={p.formatLong || p.format} />
        <Row k="File size" v={formatBytes(p.size)} />
        {p.bitrate && <Row k="Overall bitrate" v={`${Math.round(p.bitrate / 1000)} kbps`} />}
      </dl>
      {p.streams.map((s) => (
        <div key={s.index} className="rounded-[14px] bg-surface-2 p-3.5">
          <h4 className="font-bold capitalize">{s.attachedPic ? 'Cover image' : s.type} stream #{s.index}</h4>
          <dl className="mt-1">
            <Row k="Codec" v={`${s.codec}${s.profile ? ` (${s.profile})` : ''}`} />
            {s.width && <Row k="Resolution" v={`${s.width}×${s.height}${s.rotation ? `, rotated ${s.rotation}°` : ''}`} />}
            {s.fps && s.type === 'video' && !s.attachedPic && <Row k="Frame rate" v={`${s.fps} fps`} />}
            {s.pixFmt && <Row k="Pixel format" v={s.pixFmt} />}
            {s.sampleRate && <Row k="Sample rate" v={`${(s.sampleRate / 1000).toFixed(1)} kHz`} />}
            {s.channels && <Row k="Channels" v={`${s.channels}${s.channelLayout ? ` (${s.channelLayout})` : ''}`} />}
            {s.bitrate && <Row k="Bitrate" v={`${Math.round(s.bitrate / 1000)} kbps`} />}
            {s.language && s.language !== 'und' && <Row k="Language" v={s.language} />}
          </dl>
        </div>
      ))}
      {Object.keys(p.tags).length > 0 && (
        <div>
          <h4 className="font-bold mb-1">Tags</h4>
          <dl>{Object.entries(p.tags).map(([k, v]) => <Row key={k} k={k} v={String(v)} />)}</dl>
        </div>
      )}
    </div>
  );
}
