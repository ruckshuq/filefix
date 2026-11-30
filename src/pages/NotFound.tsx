import { Link } from 'react-router-dom';
import { Container } from '../components/ui';
import { SearchBox } from '../components/SearchBox';
import { useSeo } from '../lib/seo';
import { TOOLS, toolPath } from '../data/tools';
import { useLocation } from 'react-router-dom';

export default function NotFound() {
  const loc = useLocation();
  useSeo('Page not found – FileFix', 'This page doesn’t exist. Search FileFix tools or head back home.', loc.pathname, { noindex: true });
  const picks = TOOLS.filter((t) => t.popular).slice(0, 5);
  return (
    <Container className="pt-16 pb-10">
      <div className="max-w-2xl">
        <p className="font-display font-extrabold text-[clamp(6rem,22vw,12rem)] leading-none tracking-tighter" style={{ fontStretch: '75%' }} aria-hidden="true">
          <span className="inline-block -rotate-6 text-pink">4</span><span className="inline-block text-cyan">0</span><span className="inline-block rotate-6 text-sun">4</span>
        </p>
        <h1 className="mt-2 text-4xl font-extrabold">This file went missing</h1>
        <p className="mt-3 text-lg text-muted">There’s no page at <code className="px-1.5 py-0.5 rounded-md bg-surface-2 text-ink break-all">{loc.pathname}</code>. It may have moved, or the link has a typo.</p>
        <div className="mt-7"><SearchBox variant="big" /></div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/" className="btn btn-primary">Go to the homepage</Link>
          <Link to="/tools" className="btn btn-secondary">Browse all tools</Link>
        </div>
        <h2 className="mt-12 font-bold text-lg">Popular right now</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {picks.map((t) => <li key={t.slug}><Link to={toolPath(t)} className="btn btn-secondary btn-sm">{t.title}</Link></li>)}
        </ul>
      </div>
    </Container>
  );
}
