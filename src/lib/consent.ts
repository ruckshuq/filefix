import { useStored } from './storage';

export interface Consent { analytics: boolean; decidedAt: number; version: 1 }
const KEY = 'ff:consent';

export function useConsent() {
  const [consent, setConsent] = useStored<Consent | null>(KEY, null);
  return {
    consent,
    decided: !!consent,
    save: (analytics: boolean) => setConsent({ analytics, decidedAt: Date.now(), version: 1 }),
    reset: () => setConsent(null),
  };
}

export function readConsent(): Consent | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}

/** Lets the footer "Cookie settings" link reopen the banner. */
export const OPEN_CONSENT_EVENT = 'ff:open-consent';
export const openConsent = () => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
