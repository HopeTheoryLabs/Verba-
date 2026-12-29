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
        className="fixed inset-0 bg-[#0B0B0A]/80 backdrop-blur-[2px]"
      />
      <div className="animate-modal-enter relative z-10 w-full max-w-2xl max-h-[85vh] bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[3px] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-3 bg-[#E5E2DB]/40 dark:bg-[#111110]">
          <div>
            <h2
              id="legal-modal-title"
              className="font-display text-lg font-semibold text-[#111110] dark:text-[#F3F2EE]"
            >
              {isPrivacy ? 'Privacy Policy (Draft)' : 'Terms of Service (Draft)'}
            </h2>
            <p className="text-[11px] font-mono text-[#D9381E] dark:text-[#F04E32] mt-0.5">
              Draft notice — pending legal counsel sign-off before general public launch
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal notice"
            className="min-h-[40px] min-w-[40px] rounded-[2px] text-[#595751] dark:text-[#A3A19A] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1C] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-4 text-xs sm:text-sm text-[#3F3E39] dark:text-[#D4D2C9] leading-relaxed">
          <div className="rounded-[2px] border border-[#D97706]/40 bg-[#FEF3C7] dark:bg-[#2A2210] p-3.5 flex items-start gap-2.5 text-[#92400E] dark:text-[#FDE68A]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#D9381E] dark:text-[#F04E32]" />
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
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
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
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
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
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
                  3. Consent of the other speaker
                </h3>
                <p>
                  Before starting live translation with another person, let them know that speech is
                  processed by AI and text may be saved. Use the <strong>Notify speaker</strong>{' '}
                  card in Interpret view to show a notice in their language.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">4. Contact</h3>
                <p>
                  Privacy inquiries:{' '}
                  <a
                    href={`mailto:${HOPE_THEORY_BRAND.contactEmail}`}
                    className="underline text-[#D9381E] dark:text-[#F04E32]"
                  >
                    {HOPE_THEORY_BRAND.contactEmail}
                  </a>
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
                  1. Eligibility (18+)
                </h3>
                <p>
                  You must be at least 18 years old to use {HOPE_THEORY_BRAND.productName}’s
                  AI-powered translation features.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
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
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
                  3. Fair use &amp; daily voice limits
                </h3>
                <p>
                  To keep the service reliable, live voice sessions enforce idle timeouts, maximum
                  session duration, and daily per-account voice minute allowances. Offline phrase
                  packs remain available without limits.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-[#111110] dark:text-[#F3F2EE]">4. Contact</h3>
                <p>
                  Questions about these terms:{' '}
                  <a
                    href={`mailto:${HOPE_THEORY_BRAND.contactEmail}`}
                    className="underline text-[#D9381E] dark:text-[#F04E32]"
                  >
                    {HOPE_THEORY_BRAND.contactEmail}
                  </a>
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSwitchDoc(isPrivacy ? 'terms' : 'privacy')}
            className="min-h-[40px] px-3 py-2 text-xs font-semibold text-[#D9381E] dark:text-[#F04E32] hover:underline cursor-pointer"
          >
            {isPrivacy ? 'Read Terms of Service' : 'Read Privacy Policy'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-[2px] bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold uppercase tracking-[0.06em] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
