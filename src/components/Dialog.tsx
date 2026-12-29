import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * Modal built on the native <dialog>, which provides the focus trap, Escape to close, an inert
 * background and focus return. Render it only while it should be open.
 */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="animate-modal-enter m-auto w-[calc(100%-2rem)] max-w-md rounded-[3px] border border-[#D1CEC6] bg-[#FAFAF7] p-0 text-[#111110] shadow-2xl backdrop:bg-[#0B0B0A]/70 backdrop:backdrop-blur-xs dark:border-[#2A2A27] dark:bg-[#141413] dark:text-[#F3F2EE]"
    >
      <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3.5 border-b border-[#D1CEC6] dark:border-[#2A2A27]">
        <h2 id={titleId} className="font-display text-base font-bold tracking-tight dark:text-[#F3F2EE]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 -mt-1 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[2px] text-[#595751] hover:bg-[#E5E2DB] dark:text-[#A3A19A] dark:hover:bg-[#1F1F1D] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-4 px-6 py-5 text-sm leading-relaxed text-[#595751] dark:text-[#A3A19A]">
        {children}
      </div>
    </dialog>
  );
}
