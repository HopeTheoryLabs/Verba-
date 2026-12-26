import { ShieldAlert, X } from 'lucide-react';
import { useEffect } from 'react';
import { HOPE_THEORY_BRAND } from './BrandMark';

export type LegalDocKind = 'privacy' | 'terms';

interface LegalModalProps {
  doc: LegalDocKind | null;
  onClose: () => void;
  onSwitchDoc: (next: LegalDocKind) => void;
}

export function LegalModal({ doc, onClose, onSwitchDoc }: LegalModalProps) {
  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPrivacy = doc === 'privacy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      data-testid="legal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close legal notice backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-[#0b1220]/70 backdrop-blur-xs"
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[85vh] bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2
              id="legal-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {isPrivacy ? 'Privacy Policy (Draft)' : 'Terms of Service (Draft)'}
            </h2>
            <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium mt-0.5">
              Draft notice — pending legal counsel sign-off before general public launch
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal notice"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 p-3.5 flex items-start gap-2.5 text-amber-950 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#8f6814] dark:text-[#d9ac48]" />
            <p className="text-xs leading-relaxed">
              <strong>Important safety &amp; eligibility notice:</strong> Verba is intended for users{' '}
              <strong>18 years and older</strong>. AI translations can contain errors or omissions.
              Do <strong>not</strong> rely on Verba for medical diagnosis or treatment, legal advice,
              financial contracts, or life-safety emergencies.
            </p>
          </div>

          {isPrivacy ? (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  1. What audio &amp; text data Verba processes
                </h3>
                <p>
                  When you use online voice or typed translation, Verba streams microphone audio or
                  typed text through {HOPE_THEORY_BRAND.companyName}’s backend proxy to the Google
                  Gemini API solely to generate live translations and spoken audio. Raw microphone
                  audio is not saved by Verba.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  2. Saved conversation history &amp; 365-day auto-expiry
                </h3>
                <p>
                  If you sign in with Google and leave <em>Save conversation history</em> enabled,
                  translated text turns and your language preferences are stored in your private
                  Cloud Firestore space. Saved turns carry a 365-day automatic expiration timestamp
                  and are never readable by other users. You can pause history saving at any time,
                  delete individual turns, clear all history, or permanently delete your account
                  from <strong>Data &amp; Privacy</strong>.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  3. Consent of the other speaker
                </h3>
                <p>
                  Before starting live translation with another person, let them know that speech is
                  processed by AI and text may be saved. Use the <strong>Notify speaker</strong>{' '}
                  card in Interpret view to show a notice in their language.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">4. Contact</h3>
                <p>
                  Privacy inquiries:{' '}
                  <a
                    href={`mailto:${HOPE_THEORY_BRAND.contactEmail}`}
                    className="underline text-[#8f6814] dark:text-[#d9ac48]"
                  >
                    {HOPE_THEORY_BRAND.contactEmail}
                  </a>
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  1. Eligibility (18+)
                </h3>
                <p>
                  You must be at least 18 years old to use {HOPE_THEORY_BRAND.productName}’s
                  AI-powered translation features.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  2. No medical, legal, or emergency reliance
                </h3>
                <p>
                  Translations and bundled offline phrases are provided “as is” for everyday travel
                  and general communication. Automated speech recognition and machine translation may
                  mistranslate dosages, allergies, legal terms, or urgent instructions. Always use a
                  qualified human interpreter or local emergency services for high-stakes situations.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  3. Fair use &amp; daily voice limits
                </h3>
                <p>
                  To keep the service reliable, live voice sessions enforce idle timeouts, maximum
                  session duration, and daily per-account voice minute allowances. Offline phrase
                  packs remain available without limits.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">4. Contact</h3>
                <p>
                  Questions about these terms:{' '}
                  <a
                    href={`mailto:${HOPE_THEORY_BRAND.contactEmail}`}
                    className="underline text-[#8f6814] dark:text-[#d9ac48]"
                  >
                    {HOPE_THEORY_BRAND.contactEmail}
                  </a>
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSwitchDoc(isPrivacy ? 'terms' : 'privacy')}
            className="min-h-[44px] px-3 py-2 text-xs font-semibold text-[#8f6814] dark:text-[#d9ac48] hover:underline"
          >
            {isPrivacy ? 'Read Terms of Service' : 'Read Privacy Policy'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
