import { ExternalLink, X } from 'lucide-react';
import { useEffect } from 'react';
import { ALL_OPEN_SOURCE_PHOTOS, OPEN_SOURCE_LIBRARIES } from '../data/openSourceAssets';

interface OpenSourceCreditsModalProps {
  open: boolean;
  onClose: () => void;
}

export function OpenSourceCreditsModal({ open, onClose }: OpenSourceCreditsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="oss-credits-title"
      data-testid="oss-credits-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <button
        type="button"
        aria-label="Close open-source credits backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-[#0B0B0A]/80 backdrop-blur-[2px]"
      />
      <div className="animate-modal-enter relative z-10 w-full max-w-3xl max-h-[85vh] overflow-hidden rounded-[3px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE] shadow-2xl flex flex-col">
        <div className="px-5 sm:px-6 py-4 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-4 bg-[#E5E2DB]/40 dark:bg-[#111110]">
          <div>
            <h2
              id="oss-credits-title"
              className="font-display text-lg font-semibold tracking-[-0.02em] text-[#111110] dark:text-[#F3F2EE]"
            >
              Open-Source Assets &amp; Attribution
            </h2>
            <p className="text-xs text-[#595751] dark:text-[#A3A19A] mt-0.5">
              All photography, vector flags, icons, and fonts are bundled locally from verified
              open-source repositories.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close open-source credits"
            data-testid="oss-credits-close"
            className="min-h-[40px] min-w-[40px] rounded-[2px] text-[#595751] dark:text-[#A3A19A] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1C] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          <section aria-label="Open-source design libraries" className="space-y-3">
            <h3 className="text-[11px] font-mono uppercase tracking-[0.14em] font-semibold text-[#595751] dark:text-[#A3A19A]">
              Vector Flags, Iconography &amp; Typography
            </h3>
            <div className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden">
              {OPEN_SOURCE_LIBRARIES.map((lib) => (
                <div
                  key={lib.name}
                  className="px-4 py-3 bg-[#E5E2DB]/30 dark:bg-[#191917] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
                        {lib.name}
                      </span>
                      <span aria-hidden="true" className="text-[#787670]">
                        ·
                      </span>
                      <span className="text-xs font-mono text-[#595751] dark:text-[#A3A19A]">
                        {lib.license}
                      </span>
                    </div>
                    <p className="text-xs text-[#595751] dark:text-[#A3A19A] mt-0.5">{lib.usage}</p>
                  </div>
                  <a
                    href={lib.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-xs font-semibold text-[#D9381E] dark:text-[#F04E32] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Wikimedia Commons architectural photography" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-mono uppercase tracking-[0.14em] font-semibold text-[#595751] dark:text-[#A3A19A]">
                Editorial &amp; Regional Photography (Wikimedia Commons)
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-[#787670] dark:text-[#8B8982]">
                {ALL_OPEN_SOURCE_PHOTOS.length} verified photos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ALL_OPEN_SOURCE_PHOTOS.map((photo) => (
                <article
                  key={photo.id}
                  className="flex items-center gap-3 p-2.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917]"
                >
                  <img
                    src={photo.localPath}
                    alt={photo.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-[2px] object-cover shrink-0 bg-[#191917] border border-[#D1CEC6] dark:border-[#2A2A27]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] truncate">
                      {photo.title}
                    </p>
                    <p className="text-[11px] text-[#595751] dark:text-[#A3A19A] truncate mt-0.5">
                      {photo.author} · {photo.license}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[11px]">
                      <a
                        href={photo.sourceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-[#D9381E] dark:text-[#F04E32] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Wikimedia</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                      <span aria-hidden="true" className="text-[#D1CEC6] dark:text-[#2A2A27]">
                        ·
                      </span>
                      <a
                        href={photo.licenseUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-[#595751] dark:text-[#A3A19A] hover:underline"
                      >
                        License
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>

        <div className="px-5 sm:px-6 py-3.5 border-t border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-[2px] bg-[#111110] dark:bg-[#F3F2EE] hover:bg-[#262624] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold uppercase tracking-[0.06em] cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
