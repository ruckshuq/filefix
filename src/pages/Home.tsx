import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Zap, Gift, X } from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { SearchBox } from '../components/SearchBox';
import { ToolGrid } from '../components/ToolCard';
import { CAT_COLOR, CAT_ICON, ToolGlyph } from '../components/Brand';
import { Container } from '../components/ui';
import { TOOLS, CATEGORY_INFO, STATIC_PAGES, toolBySlug, toolPath, toolsForExtension, IMAGE_IN, VIDEO_IN, AUDIO_IN, type Category, type Tool } from '../data/tools';
import { extOf, formatBytes } from '../lib/format';
import { useFavorites, useRecent } from '../lib/storage';
import { setPendingFiles } from '../lib/handoff';
import { useSeo } from '../lib/seo';

const HEADLINE = ['Every', 'file.', 'One', 'simple', 'solution.'];
const STICKERS = [
  { t: 'PNG', c: 'bg-mint', pos: '-left-1 top-0 -rotate-12' },
  { t: 'MP4', c: 'bg-sun', pos: '-right-1 top-3 rotate-[10deg]' },
  { t: 'MP3', c: 'bg-cyan', pos: 'left-12 -bottom-1 rotate-6' },
  { t: 'WEBP', c: 'bg-grape', pos: 'right-14 bottom-0 -rotate-[8deg]' },
];

const ORDER: Category[] = ['image', 'video', 'audio'];

export function Home() {
  const page = STATIC_PAGES[0];
  useSeo(page.title, page.description, '/');
  const nav = useNavigate();
  const [dropped, setDropped] = useState<File[] | null>(null);
  const recent = useRecent().map(toolBySlug).filter(Boolean) as Tool[];
  const { favs } = useFavorites();
  const favorites = favs.map(toolBySlug).filter(Boolean) as Tool[];
  const popular = TOOLS.filter((t) => t.popular).slice(0, 12);

  useEffect(() => { if (dropped) document.getElementById('pick')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [dropped]);

  const ext = dropped ? extOf(dropped[0].name) : '';
  const sameKind = dropped?.every((f) => extOf(f.name) === ext);
  const suggestions = dropped ? toolsForExtension(ext) : [];

  const openTool = (t: Tool) => {
    if (dropped) setPendingFiles(t.multiple ? dropped : dropped.slice(0, 1));
    nav(toolPath(t));
  };

  return (
    <>
      <section className="relative overflow-hidden">
        <Container className="pt-10 sm:pt-14 pb-14">
          <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:grid-rows-[auto_auto]">
            <div className="lg:col-start-1 lg:row-start-1 self-end">
              <h1 className="font-display font-extrabold leading-[0.9] text-[clamp(3rem,8.4vw,6.2rem)] tracking-[-0.035em]" style={{ fontStretch: '78%' }}>
                {HEADLINE.map((w, i) => (
                  <span key={i} className="inline-block animate-pop mr-[0.22em]" style={{ animationDelay: `${i * 70}ms` }}>{w}</span>
                ))}
              </h1>
              <p className="mt-5 text-xl sm:text-2xl text-muted max-w-[34ch]">Convert, compress, resize, and transform your files in seconds.</p>
            </div>

            <div className="relative px-4 sm:px-10 py-8 sm:py-10 lg:col-start-2 lg:row-start-1 lg:row-span-2 self-center">
              {/* candy card stack behind the drop zone */}
              <div aria-hidden="true" className="absolute inset-x-5 inset-y-3 sm:inset-x-8 rounded-[32px] bg-sun border-2 border-line rotate-[6deg]" />
              <div aria-hidden="true" className="absolute inset-x-5 inset-y-3 sm:inset-x-8 rounded-[32px] bg-cyan border-2 border-line -rotate-[5deg]" />
              <div aria-hidden="true" className="absolute inset-x-3 inset-y-4 sm:inset-x-5 rounded-[32px] bg-pink border-2 border-line rotate-[2deg]" />
              {STICKERS.map((st) => (
                <span key={st.t} aria-hidden="true" className={`hidden sm:inline-flex absolute z-20 ${st.pos} ${st.c} text-on-candy font-display font-extrabold text-lg px-3.5 py-1 rounded-full border-2 border-line shadow-[3px_3px_0_var(--shadow)]`}>.{st.t}</span>
              ))}
              <div className="relative z-10 rounded-[28px] shadow-[6px_6px_0_var(--shadow)]">
                <Dropzone variant="hero" onFiles={setDropped} title="Drop any image, video or audio file">
                  <p className="text-sm text-muted mt-1">Up to 2 GB per video, processed on your device</p>
                </Dropzone>
              </div>
            </div>
            <div className="lg:col-start-1 lg:row-start-2 self-start">
              <div className="max-w-lg"><SearchBox variant="big" /></div>
              <ul className="mt-6 flex flex-wrap gap-2 max-w-lg" aria-label="Supported formats">
                {ORDER.flatMap((c) => (c === 'image' ? IMAGE_IN : c === 'video' ? VIDEO_IN : AUDIO_IN)
                  .filter((e) => e !== 'jpeg' && e !== 'tif')
                  .map((e) => <li key={c + e} className={`badge ${CAT_COLOR[c]}`}>{e.toUpperCase()}</li>))}
              </ul>
            </div>
          </div>

          {dropped && (
            <div id="pick" className="mt-10 sticker p-5 sm:p-6 scroll-mt-24" aria-live="polite">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-2xl font-bold">What should we do with {dropped.length > 1 ? `${dropped.length} files` : <span className="break-all">{dropped[0].name}</span>}?</h2>
                  <p className="text-muted mt-1 text-[0.95rem]">
                    {dropped.length === 1 ? formatBytes(dropped[0].size) : `${formatBytes(dropped.reduce((a, f) => a + f.size, 0))} in total`}
                    {!sameKind && ' – mixed types, showing tools for the first file'}
                  </p>
                </div>
                <button type="button" className="icon-btn" aria-label="Clear files" onClick={() => setDropped(null)}><X size={20} /></button>
              </div>
              {suggestions.length ? (
                <ul className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {suggestions.slice(0, 9).map((t) => (
                    <li key={t.slug}>
                      <button type="button" onClick={() => openTool(t)} className="w-full text-left panel hover:border-line p-3 flex items-center gap-3 transition-colors">
                        <ToolGlyph tool={t} />
                        <span className="font-bold leading-tight">{t.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-danger font-semibold">
                  .{ext || '?'} files aren’t supported yet. FileFix works with {[...IMAGE_IN, ...VIDEO_IN, ...AUDIO_IN].filter((e) => e !== 'jpeg' && e !== 'tif').map((e) => e.toUpperCase()).join(', ')}.
                </p>
              )}
            </div>
          )}

        </Container>
      </section>

      <Container>
        <section aria-labelledby="cats" className="pt-6">
          <h2 id="cats" className="sr-only">Tool categories</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {ORDER.map((c, i) => {
              const info = CATEGORY_INFO[c];
              const Icon = CAT_ICON[c];
              const count = TOOLS.filter((t) => t.category === c).length;
              return (
                <Link key={c} to={info.path} className={`group ${CAT_COLOR[c]} text-on-candy rounded-[26px] border-2 border-line p-6 shadow-[5px_5px_0_var(--shadow)] transition-transform hover:-translate-y-1 hover:rotate-[-0.6deg] ${i === 1 ? 'md:translate-y-4' : ''}`}>
                  <Icon size={34} strokeWidth={2.4} aria-hidden="true" />
                  <h3 className="mt-6 text-[2rem] font-extrabold" style={{ fontStretch: '85%' }}>{info.name}</h3>
                  <p className="mt-1 font-medium opacity-90">{info.blurb}</p>
                  <p className="mt-5 font-bold underline decoration-2 underline-offset-4">Browse {count} tools</p>
                </Link>
              );
            })}
          </div>
        </section>

        {favorites.length > 0 && (
          <section className="mt-20" aria-labelledby="favs">
            <h2 id="favs" className="text-3xl font-extrabold mb-5">Your favorites</h2>
            <ToolGrid tools={favorites} />
          </section>
        )}

        <section className="mt-20" aria-labelledby="recent">
          <h2 id="recent" className="text-3xl font-extrabold mb-5">Recently used</h2>
          {recent.length ? <ToolGrid tools={recent.slice(0, 6)} /> : (
            <p className="panel p-5 text-muted">Tools you open show up here, so you can jump back in. Nothing yet – try <Link className="text-link underline underline-offset-2" to="/tools/mp4-to-mp3">MP4 to MP3</Link> or <Link className="text-link underline underline-offset-2" to="/tools/image-compressor">compressing an image</Link>.</p>
          )}
        </section>

        <section className="mt-20" aria-labelledby="popular">
          <div className="flex items-end justify-between gap-4 mb-5">
            <h2 id="popular" className="text-3xl font-extrabold">Popular tools</h2>
            <Link to="/tools" className="font-bold text-link underline underline-offset-4 shrink-0">See all {TOOLS.length}</Link>
          </div>
          <ToolGrid tools={popular} />
        </section>

        <section className="mt-24 grid gap-4 md:grid-cols-3" aria-label="Why FileFix">
          {[
            { icon: ShieldCheck, c: 'bg-mint', t: 'Private by design', d: 'Your files are processed inside this browser tab. They’re never uploaded to us or anyone else.' },
            { icon: Zap, c: 'bg-sun', t: 'Fast, no waiting room', d: 'No upload queue or download wait – images convert in a blink, video speed depends on your device.' },
            { icon: Gift, c: 'bg-pink', t: 'Free, no account', d: 'No sign-up, no watermarks, no daily limits. Open a tool and go.' },
          ].map(({ icon: Icon, c, t, d }) => (
            <div key={t} className="panel p-6">
              <span className={`${c} text-on-candy w-11 h-11 rounded-[14px] border-2 border-line grid place-items-center`} aria-hidden="true"><Icon size={22} strokeWidth={2.4} /></span>
              <h3 className="mt-4 text-xl font-bold">{t}</h3>
              <p className="mt-1.5 text-muted">{d}</p>
            </div>
          ))}
        </section>
      </Container>
    </>
  );
}
