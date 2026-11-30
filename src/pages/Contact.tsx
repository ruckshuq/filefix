import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Send } from 'lucide-react';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';
import { STATIC_PAGES } from '../data/tools';
import { CONTACT_EMAIL } from './Privacy';
import { MIN_FILL_MS, rateLimited, recordSend, spamReason } from '../lib/spam';

const ENDPOINT = import.meta.env.VITE_CONTACT_ENDPOINT as string | undefined;
const TURNSTILE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

interface Values { name: string; email: string; topic: string; message: string; agree: boolean; website: string }
type Errors = Partial<Record<keyof Values | 'form', string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function validate(v: Values): Errors {
  const e: Errors = {};
  const name = v.name.trim();
  if (!name) e.name = 'Enter your name.';
  else if (name.length < 2) e.name = 'Name must be at least 2 characters.';
  else if (name.length > 80) e.name = 'Name must be 80 characters or fewer.';
  if (!v.email.trim()) e.email = 'Enter your email so we can reply.';
  else if (!EMAIL_RE.test(v.email.trim()) || v.email.length > 254) e.email = 'Enter a valid email, like name@example.com.';
  if (!v.topic) e.topic = 'Choose a topic.';
  const msg = v.message.trim();
  if (!msg) e.message = 'Write a message.';
  else if (msg.length < 20) e.message = `Add a bit more detail – at least 20 characters (${msg.length} so far).`;
  else if (msg.length > 2000) e.message = `Keep it under 2000 characters (${msg.length} now).`;
  else { const s = spamReason(msg); if (s) e.message = s; }
  if (!v.agree) e.agree = 'Please confirm you’ve read the privacy policy.';
  return e;
}

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } } }

export default function Contact() {
  const p = STATIC_PAGES.find((x) => x.path === '/contact')!;
  useSeo(p.title, p.description, p.path);
  const [v, setV] = useState<Values>({ name: '', email: '', topic: '', message: '', agree: false, website: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Values, boolean>>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'mailto'>('idle');
  const [token, setToken] = useState('');
  const openedAt = useRef(Date.now());
  const tsBox = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Optional Cloudflare Turnstile – only loaded on this page and only if configured.
  useEffect(() => {
    if (!TURNSTILE_KEY || !tsBox.current) return;
    const render = () => window.turnstile?.render(tsBox.current!, { sitekey: TURNSTILE_KEY, callback: setToken, 'expired-callback': () => setToken(''), theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light' });
    if (window.turnstile) { render(); return; }
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
  }, []);

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    const next = { ...v, [k]: val };
    setV(next);
    if (touched[k]) setErrors((e) => ({ ...e, [k]: validate(next)[k] }));
  };
  const blur = (k: keyof Values) => { setTouched((t) => ({ ...t, [k]: true })); setErrors((e) => ({ ...e, [k]: validate(v)[k] })); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validate(v);
    setTouched({ name: true, email: true, topic: true, message: true, agree: true });
    if (Object.keys(errs).length) {
      setErrors(errs);
      const firstKey = (['name', 'email', 'topic', 'message', 'agree'] as const).find((k) => errs[k]);
      formRef.current?.querySelector<HTMLElement>(`[name="${firstKey}"]`)?.focus();
      return;
    }
    // Bot traps: hidden honeypot field and a minimum time on page.
    if (v.website || Date.now() - openedAt.current < MIN_FILL_MS) {
      setState('sent'); // pretend success so bots learn nothing
      return;
    }
    const rl = rateLimited();
    if (rl.limited) { setErrors({ form: `You’ve sent several messages recently. Please try again in about ${rl.retryInMin} minutes.` }); return; }
    if (TURNSTILE_KEY && !token) { setErrors({ form: 'Please complete the “I’m human” check.' }); return; }

    const payload = { name: v.name.trim(), email: v.email.trim(), topic: v.topic, message: v.message.trim(), turnstileToken: token || undefined };
    if (!ENDPOINT) {
      const body = `${payload.message}\n\n– ${payload.name} (${payload.email})`;
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`[FileFix] ${payload.topic}`)}&body=${encodeURIComponent(body)}`;
      recordSend();
      setState('mailto');
      return;
    }
    setState('sending');
    setErrors({});
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) });
      if (res.status === 429) throw new Error('Too many messages from your network. Please try again later.');
      if (!res.ok) throw new Error('The message couldn’t be sent. Please try again, or email us directly.');
      recordSend();
      setState('sent');
    } catch (err) {
      setErrors({ form: err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'You seem to be offline. Check your connection and try again.' });
      setState('idle');
      window.turnstile?.reset();
    }
  }

  const err = (k: keyof Values) => (touched[k] ? errors[k] : undefined);
  const fieldProps = (k: 'name' | 'email' | 'message' | 'topic') => ({
    id: `c-${k}`, name: k, 'aria-invalid': !!err(k) || undefined, 'aria-describedby': err(k) ? `c-${k}-err` : undefined, onBlur: () => blur(k),
  });

  if (state === 'sent' || state === 'mailto') {
    return (
      <Container>
        <PageHeader title={state === 'sent' ? 'Message sent' : 'Almost there'} crumbs={[{ to: '/', label: 'Home' }, { label: 'Contact' }]} />
        <div className="sticker p-6 max-w-xl flex gap-4">
          <CheckCircle2 size={28} className="text-success shrink-0" aria-hidden="true" />
          <div>
            <p className="text-lg">{state === 'sent' ? 'Thanks – we’ll reply to your email, usually within two working days.' : 'Your email app should have opened with the message ready. Press send there to reach us.'}</p>
            {state === 'mailto' && <p className="text-muted mt-2">Nothing opened? Email <a className="text-link underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>}
            <Link to="/" className="btn btn-secondary btn-sm mt-4">Back to FileFix</Link>
          </div>
        </div>
      </Container>
    );
  }

  return (
    <Container>
      <PageHeader title="Contact us" crumbs={[{ to: '/', label: 'Home' }, { label: 'Contact' }]} intro="Found a bug, want a tool, or have a question? Send a message. Please don’t attach files – we don’t need them." />
      <form ref={formRef} onSubmit={submit} noValidate className="sticker p-5 sm:p-7 max-w-2xl space-y-5">
        <div className="grid sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="c-name" className="label">Name</label>
            <input {...fieldProps('name')} className="field" autoComplete="name" maxLength={80} value={v.name} onChange={(e) => set('name', e.target.value)} />
            {err('name') && <p id="c-name-err" className="text-danger text-sm font-semibold mt-1.5">{err('name')}</p>}
          </div>
          <div>
            <label htmlFor="c-email" className="label">Email</label>
            <input {...fieldProps('email')} type="email" inputMode="email" className="field" autoComplete="email" maxLength={254} value={v.email} onChange={(e) => set('email', e.target.value)} />
            {err('email') && <p id="c-email-err" className="text-danger text-sm font-semibold mt-1.5">{err('email')}</p>}
          </div>
        </div>
        <div>
          <label htmlFor="c-topic" className="label">Topic</label>
          <select {...fieldProps('topic')} className="field" value={v.topic} onChange={(e) => set('topic', e.target.value)}>
            <option value="">Choose a topic</option>
            <option>Bug report</option>
            <option>Tool request</option>
            <option>Question</option>
            <option>Privacy request</option>
            <option>Something else</option>
          </select>
          {err('topic') && <p id="c-topic-err" className="text-danger text-sm font-semibold mt-1.5">{err('topic')}</p>}
        </div>
        <div>
          <label htmlFor="c-message" className="label">Message</label>
          <textarea {...fieldProps('message')} rows={6} className="field resize-y" maxLength={2200} value={v.message} onChange={(e) => set('message', e.target.value)} />
          <div className="flex justify-between gap-3 mt-1.5">
            {err('message') ? <p id="c-message-err" className="text-danger text-sm font-semibold">{err('message')}</p> : <span className="hint">For bugs, include your browser and the file type.</span>}
            <span className={`hint shrink-0 ${v.message.length > 2000 ? '!text-danger font-semibold' : ''}`}>{v.message.length}/2000</span>
          </div>
        </div>
        {/* honeypot: hidden from people and assistive tech, bots fill it in */}
        <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
          <label htmlFor="c-website">Website</label>
          <input id="c-website" name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set('website', e.target.value)} />
        </div>
        <div>
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" name="agree" className="mt-1 w-5 h-5 accent-grape shrink-0" checked={v.agree} onChange={(e) => { set('agree', e.target.checked); setTouched((t) => ({ ...t, agree: true })); setErrors((x) => ({ ...x, agree: e.target.checked ? undefined : x.agree })); }}
              aria-invalid={!!err('agree') || undefined} aria-describedby={err('agree') ? 'c-agree-err' : undefined} />
            <span className="text-[0.95rem]">I’ve read the <Link to="/privacy" className="text-link underline underline-offset-2">privacy policy</Link> and agree that FileFix may use my details to reply.</span>
          </label>
          {err('agree') && <p id="c-agree-err" className="text-danger text-sm font-semibold mt-1.5">{err('agree')}</p>}
        </div>
        {TURNSTILE_KEY && <div ref={tsBox} />}
        {errors.form && <p role="alert" className="rounded-[14px] bg-coral text-on-candy font-semibold p-3">{errors.form}</p>}
        <button type="submit" className="btn btn-primary" disabled={state === 'sending'}>
          <Send size={18} aria-hidden="true" /> {state === 'sending' ? 'Sending…' : 'Send message'}
        </button>
      </form>
    </Container>
  );
}
