import { Link } from 'react-router-dom';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';
import { STATIC_PAGES, TOOLS } from '../data/tools';

export default function About() {
  const p = STATIC_PAGES.find((x) => x.path === '/about')!;
  useSeo(p.title, p.description, p.path);
  return (
    <Container>
      <PageHeader title="About FileFix" crumbs={[{ to: '/', label: 'Home' }, { label: 'About' }]}
        intro="One place to fix any file: convert it, shrink it, resize it, or pull the audio out – without handing it to a stranger’s server." />
      <div className="prose-ff">
        <h2>Why it exists</h2>
        <p>Most online converters make you upload your photos, videos and voice notes to a server you know nothing about, wait in a queue, then download the result. FileFix flips that: the converter comes to your file. Every tool runs inside your browser tab, so your files stay on your device.</p>
        <h2>How it works</h2>
        <ul>
          <li><strong>Images</strong> are decoded and re-encoded with your browser’s own Canvas engine, in a background worker so the page stays smooth.</li>
          <li><strong>Video and audio</strong> run through FFmpeg compiled to WebAssembly – the same engine used by professional tools – loaded only when you first use a video or audio tool.</li>
          <li><strong>Downloads</strong> are created locally. Batches can be bundled into a ZIP right in the browser.</li>
        </ul>
        <h2>What to expect</h2>
        <p>Image tools are near-instant. Video work is real encoding done by your own processor, so a long 4K clip on a phone will take longer than a short clip on a laptop. When something can’t be done in your browser – an unsupported codec, too little memory – FileFix tells you plainly instead of handing you a broken file.</p>
        <p>There are {TOOLS.length} tools today. Missing one? <Link to="/contact">Tell us</Link>.</p>
      </div>
      <div className="mt-10"><Link to="/tools" className="btn btn-primary">Explore the tools</Link></div>
    </Container>
  );
}
