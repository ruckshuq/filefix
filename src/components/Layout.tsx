import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigation } from 'react-router-dom';
import { Menu, Moon, Sun, X, ShieldCheck } from 'lucide-react';
import { Logo } from './Brand';
import { SearchBox } from './SearchBox';
import { ConsentBanner } from './ConsentBanner';
import { useTheme } from '../lib/storage';
import { openConsent } from '../lib/consent';
import { trackPage } from '../lib/analytics';
import { CATEGORY_INFO } from '../data/tools';

const NAV = [
  { to: '/image-tools', label: 'Image' },
  { to: '/video-tools', label: 'Video' },
  { to: '/audio-tools', label: 'Audio' },
  { to: '/tools', label: 'All tools' },
];

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
      {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  const link = ({ isActive }: { isActive: boolean }) =>
    `px-3.5 py-2 rounded-full font-semibold text-[0.98rem] transition-colors ${isActive ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink hover:bg-surface-2'}`;

  return (
    <header className="sticky top-0 z-40 bg-bg/85 backdrop-blur-md border-b-2 border-hair">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-[68px] flex items-center gap-3">
        <Link to="/" aria-label="FileFix home" className="rounded-xl"><Logo /></Link>
        <nav aria-label="Main" className="hidden lg:flex items-center gap-1 ml-4">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end className={link}>{n.label}</NavLink>)}
        </nav>
        <div className="flex-1" />
        <div className="hidden md:block w-[280px]"><SearchBox /></div>
        <ThemeToggle />
        <button type="button" className="icon-btn lg:hidden" aria-label="Open menu" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(true)}>
          <Menu size={22} />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" id="mobile-nav">
          <div className="absolute inset-0 bg-[#05030d]/60" onClick={() => setOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute right-0 top-0 bottom-0 w-[min(88vw,360px)] bg-bg border-l-2 border-line p-5 flex flex-col gap-5 overflow-y-auto">
            <div className="flex items-center justify-between">
              <Logo />
              <button type="button" className="icon-btn" aria-label="Close menu" onClick={() => setOpen(false)} autoFocus><X size={22} /></button>
            </div>
            <SearchBox onNavigate={() => setOpen(false)} />
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {[{ to: '/', label: 'Home' }, ...NAV, { to: '/history', label: 'History' }, { to: '/about', label: 'About' }, { to: '/contact', label: 'Contact' }].map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `px-4 py-3 rounded-[14px] font-display text-xl font-bold ${isActive ? 'bg-surface-2' : 'hover:bg-surface-2'}`}>{n.label}</NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 border-t-2 border-hair">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo />
          <p className="text-muted text-[0.95rem] max-w-[30ch]">Convert, compress and fix files right in your browser.</p>
          <p className="flex items-center gap-2 text-[0.92rem] font-semibold text-success"><ShieldCheck size={18} aria-hidden="true" /> Files never leave your device</p>
        </div>
        <FooterCol title="Tools" links={[
          ...(['image', 'video', 'audio'] as const).map((c) => ({ to: CATEGORY_INFO[c].path, label: CATEGORY_INFO[c].name })),
          { to: '/tools', label: 'All tools' },
        ]} />
        <FooterCol title="Popular" links={[
          { to: '/tools/mp4-to-mp3', label: 'MP4 to MP3' },
          { to: '/tools/png-to-jpg', label: 'PNG to JPG' },
          { to: '/tools/video-compressor', label: 'Video compressor' },
          { to: '/tools/image-compressor', label: 'Image compressor' },
        ]} />
        <div>
          <FooterCol title="FileFix" links={[
            { to: '/about', label: 'About' },
            { to: '/contact', label: 'Contact' },
            { to: '/history', label: 'Your history' },
            { to: '/privacy', label: 'Privacy policy' },
            { to: '/terms', label: 'Terms and conditions' },
          ]} />
          <button type="button" onClick={openConsent} className="mt-2 text-muted hover:text-ink text-[0.95rem] underline underline-offset-4 decoration-hair">Cookie settings</button>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-10 text-sm text-muted">
        © {year} FileFix. Speed depends on your device – everything runs locally.
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <div>
      <h2 className="font-display text-lg font-bold mb-3">{title}</h2>
      <ul className="space-y-2">
        {links.map((l) => <li key={l.to}><Link to={l.to} className="text-muted hover:text-ink text-[0.95rem]">{l.label}</Link></li>)}
      </ul>
    </div>
  );
}

export function Layout() {
  const loc = useLocation();
  useEffect(() => {
    if (!loc.hash) window.scrollTo(0, 0);
    else setTimeout(() => document.getElementById(decodeURIComponent(loc.hash.slice(1)))?.scrollIntoView({ block: 'start' }), 60);
    trackPage(loc.pathname);
  }, [loc.pathname, loc.hash]);
  const navigating = useNavigation().state === 'loading';
  return (
    <>
      {navigating && <div role="progressbar" aria-label="Loading page" className="fixed top-0 left-0 right-0 z-[70] h-1 overflow-hidden"><div className="h-full w-1/3 bg-grape animate-[indet_1s_ease-in-out_infinite]" /></div>}
      <a href="#main" className="skip-link btn btn-primary btn-sm">Skip to content</a>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <Footer />
      <ConsentBanner />
    </>
  );
}
