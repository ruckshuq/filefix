import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cookie } from 'lucide-react';
import { useConsent, OPEN_CONSENT_EVENT } from '../lib/consent';
import { analyticsConfigured, startAnalytics, stopAnalytics } from '../lib/analytics';

export function ConsentBanner() {
  const { consent, decided, save } = useConsent();
  const [open, setOpen] = useState(!decided);
  const [detail, setDetail] = useState(false);
  const [analytics, setAnalytics] = useState(consent?.analytics ?? false);

  useEffect(() => {
    if (consent?.analytics) startAnalytics();
  }, [consent?.analytics]);

  useEffect(() => {
    const reopen = () => { setOpen(true); setDetail(true); setAnalytics(consent?.analytics ?? false); };
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, [consent?.analytics]);

  if (!open) return null;

  const decide = (a: boolean) => {
    save(a);
    if (!a) stopAnalytics();
    setOpen(false);
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="consent-title"
      className="fixed z-[60] bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-[420px] sticker p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-[14px] bg-sun text-on-candy border-2 border-line shrink-0" aria-hidden="true"><Cookie size={20} strokeWidth={2.4} /></span>
        <div>
          <h2 id="consent-title" className="text-lg font-bold">Cookies, but only the useful kind</h2>
          <p className="text-[0.92rem] text-muted mt-1">
            We store your theme, favorites and history in this browser so FileFix works. With your OK we also count visits
            {analyticsConfigured ? '' : ' (analytics is currently switched off on this site)'}. Your files are never tracked. <Link to="/privacy#cookies" className="text-link underline underline-offset-2">Details</Link>
          </p>
        </div>
      </div>
      {detail && (
        <div className="mt-4 space-y-2.5">
          <label className="flex items-center justify-between gap-3 panel p-3">
            <span><span className="font-bold block text-[0.95rem]">Essential</span><span className="hint">Theme, favorites, history, this choice</span></span>
            <input type="checkbox" checked disabled className="w-5 h-5 accent-grape" aria-label="Essential storage, always on" />
          </label>
          <label className="flex items-center justify-between gap-3 panel p-3 cursor-pointer">
            <span><span className="font-bold block text-[0.95rem]">Analytics</span><span className="hint">Anonymous page and tool usage counts</span></span>
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="w-5 h-5 accent-grape" />
          </label>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {detail ? (
          <button type="button" className="btn btn-primary btn-sm flex-1" onClick={() => decide(analytics)}>Save choices</button>
        ) : (
          <>
            <button type="button" className="btn btn-primary btn-sm flex-1" onClick={() => decide(true)}>Accept all</button>
            <button type="button" className="btn btn-secondary btn-sm flex-1" onClick={() => decide(false)}>Essential only</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setDetail(true)}>Customize</button>
          </>
        )}
      </div>
    </section>
  );
}
