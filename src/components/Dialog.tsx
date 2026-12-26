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
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 text-[#0b1220] shadow-xl backdrop:bg-[#0b1220]/60 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-100"
    >
      <div className="flex items-start justify-between gap-3 px-6 pt-5">
        <h2 id={titleId} className="font-display text-lg font-bold dark:text-white">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 -mt-1 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-4 px-6 pb-6 pt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {children}
      </div>
    </dialog>
  );
}
