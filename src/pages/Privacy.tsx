import { Link } from 'react-router-dom';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';
import { STATIC_PAGES } from '../data/tools';
import { openConsent } from '../lib/consent';
import { analyticsConfigured } from '../lib/analytics';

export const LEGAL_UPDATED = '15 November 2026';
export const CONTACT_EMAIL = String(import.meta.env.VITE_CONTACT_EMAIL || 'ruckshuq.contact@gmail.com');

export default function Privacy() {
  const p = STATIC_PAGES.find((x) => x.path === '/privacy')!;
  useSeo(p.title, p.description, p.path);
  return (
    <Container>
      <PageHeader title="Privacy policy" crumbs={[{ to: '/', label: 'Home' }, { label: 'Privacy policy' }]} intro={<>Last updated {LEGAL_UPDATED}</>} />
      <div className="prose-ff">
        <div className="panel p-5 !max-w-none">
          <p className="!text-ink font-semibold">The short version: your files never leave your device. FileFix processes everything inside your browser. We don’t receive, store or see the files you convert.</p>
        </div>

        <h2>1. Who we are</h2>
        <p>FileFix (“we”, “us”) provides the website at this domain. Questions about this policy can be sent to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or through our <Link to="/contact">contact form</Link>.</p>

        <h2>2. Your files</h2>
        <p>When you add a file to a FileFix tool, it is read by code running in your browser. Conversion, compression, resizing, cropping and metadata reading all happen on your device using browser technologies (Canvas, Web Workers and WebAssembly). Your files are not uploaded to our servers or sent to any third party, and they are discarded when you close or reload the page.</p>
        <p>To run video and audio tools, your browser downloads the FFmpeg processing engine from our own website the first time you use one. This is a one-way download of program code; no file data is sent back.</p>

        <h2>3. Information stored in your browser</h2>
        <p>FileFix uses your browser’s local storage (not server-side cookies) to remember:</p>
        <ul>
          <li>your theme choice (dark or light);</li>
          <li>favorite and recently used tools;</li>
          <li>conversion history – file names, formats, sizes and dates only, never the files themselves;</li>
          <li>your cookie consent choice;</li>
          <li>a short-lived counter used to block spam on the contact form.</li>
        </ul>
        <p>This data stays on your device. You can delete history on the <Link to="/history">history page</Link>, or clear everything through your browser’s site data settings.</p>

        <h2 id="cookies">4. Cookies and analytics</h2>
        <p>Essential storage (above) is needed for the site to work and is always on. Analytics are optional and only load if you click “Accept all” or enable them in cookie settings.{!analyticsConfigured && ' Analytics are currently not enabled on this site.'}</p>
        <p>If enabled, we use privacy-focused analytics to count page visits and which tools are used (for example “MP4 to MP3 used, succeeded”). We never send file names, file contents or file sizes. Depending on configuration, the provider may be Plausible Analytics (cookieless) or Google Analytics 4 with IP anonymisation, which sets cookies named <code>_ga</code>.</p>
        <p><button type="button" onClick={openConsent} className="btn btn-secondary btn-sm">Change cookie settings</button></p>

        <h2>5. Contact form</h2>
        <p>If you send us a message, we receive the name, email address and message you enter so we can reply. We keep messages only as long as needed to handle your request and for no longer than 12 months. To prevent abuse, the form may use Cloudflare Turnstile, which processes technical data such as your IP address to tell humans from bots.</p>

        <h2>6. Server logs</h2>
        <p>Like every website, our hosting provider may record standard technical logs (IP address, browser type, page requested, time) for security and reliability. These logs do not contain your files and are deleted on a rolling basis.</p>

        <h2>7. Legal bases (EU/UK visitors)</h2>
        <p>We process contact form data to respond to you (legitimate interest), analytics only with your consent, and security logs under our legitimate interest in keeping the service safe.</p>

        <h2>8. Your rights</h2>
        <p>Depending on where you live (for example under the GDPR, UK GDPR or CCPA/CPRA), you may have the right to access, correct, delete or object to the processing of your personal data, and to withdraw consent at any time. We don’t sell or share personal information for advertising. Contact us to exercise these rights.</p>

        <h2>9. Children</h2>
        <p>FileFix is a general-audience tool and does not knowingly collect personal information from children under 13.</p>

        <h2>10. Changes</h2>
        <p>If we change this policy, we’ll update the date at the top of this page. Significant changes will be highlighted on the site.</p>
      </div>
    </Container>
  );
}
