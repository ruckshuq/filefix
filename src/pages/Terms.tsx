import { Link } from 'react-router-dom';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';
import { STATIC_PAGES } from '../data/tools';
import { CONTACT_EMAIL, LEGAL_UPDATED } from './Privacy';

export default function Terms() {
  const p = STATIC_PAGES.find((x) => x.path === '/terms')!;
  useSeo(p.title, p.description, p.path);
  return (
    <Container>
      <PageHeader title="Terms and conditions" crumbs={[{ to: '/', label: 'Home' }, { label: 'Terms and conditions' }]} intro={<>Last updated {LEGAL_UPDATED}</>} />
      <div className="prose-ff">
        <p>These terms apply to your use of the FileFix website and tools (the “Service”). By using the Service you agree to them. If you don’t agree, please don’t use FileFix.</p>

        <h2>1. The Service</h2>
        <p>FileFix provides free tools to convert, compress, resize and inspect image, video and audio files. The tools run in your web browser on your own device. No account is required.</p>

        <h2>2. Your content</h2>
        <p>You keep all rights to the files you process. Because processing happens on your device, we don’t receive, store or claim any rights over your files. You are responsible for making sure you have the right to use, convert and share the files you process, including respecting copyright and other people’s privacy.</p>

        <h2>3. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>use the Service for anything unlawful, including infringing intellectual property rights or processing content that is illegal to possess;</li>
          <li>attempt to disrupt, overload, reverse-engineer for abuse, or gain unauthorised access to the Service or its infrastructure;</li>
          <li>use automated means to send spam through the contact form or scrape the site at a rate that harms its availability;</li>
          <li>present FileFix or its output as your own service in a misleading way.</li>
        </ul>
        <p>We may block access from sources that abuse the Service.</p>

        <h2>4. Results and limitations</h2>
        <p>Conversion speed and capability depend on your device, browser and available memory. Some formats or codecs may not be supported in every browser; when that happens, the tool will tell you. Lossy formats (such as JPG, WebP, MP3 or compressed video) reduce quality by design. Always keep your original files until you’ve checked the results.</p>

        <h2>5. Free service, no warranty</h2>
        <p>The Service is provided “as is” and “as available”, free of charge, without warranties of any kind, express or implied, including fitness for a particular purpose, accuracy, or uninterrupted availability. We may change, suspend or discontinue any part of the Service at any time.</p>

        <h2>6. Limitation of liability</h2>
        <p>To the maximum extent permitted by law, FileFix and its operators are not liable for any indirect, incidental, special or consequential damages, or for any loss of data, files, profits or business, arising from your use of the Service. Nothing in these terms limits liability that cannot be limited by law.</p>

        <h2>7. Third-party software</h2>
        <p>FileFix includes open-source software, including FFmpeg (LGPL/GPL), ffmpeg.wasm, JSZip, React and others, each under its own license. Those licenses apply to those components.</p>

        <h2>8. Privacy</h2>
        <p>Our <Link to="/privacy">privacy policy</Link> explains what little data we handle and why.</p>

        <h2>9. Changes and contact</h2>
        <p>We may update these terms; the date at the top shows the latest version. Continued use after a change means you accept the new terms. Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or use the <Link to="/contact">contact form</Link>.</p>
      </div>
    </Container>
  );
}
