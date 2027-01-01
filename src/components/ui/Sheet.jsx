import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

let openSheetCount = 0;
let initialBodyOverflow = '';

export function Sheet({
  open,
  onClose,
  title,
  headerExtra = null,
  footer,
  mobileFull = false,
  dialogOnLg = false,
  closeOnBackdrop = true,
  className = '',
  bodyClassName = '',
  footerClassName = '',
  children,
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return undefined;

    if (openSheetCount === 0) {
      const current = document.body.style.overflow;
      initialBodyOverflow = current === 'hidden' ? '' : current;
    }
    openSheetCount += 1;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      openSheetCount = Math.max(0, openSheetCount - 1);
      if (openSheetCount === 0) {
        document.body.style.overflow = initialBodyOverflow;
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const mobileSizeCls = mobileFull
    ? 'top-0 h-dvh max-h-dvh rounded-none border-t-0'
    : 'max-h-[90dvh] rounded-t-2xl border-t';

  const lgDialogCls = dialogOnLg
    ? 'lg:inset-auto lg:top-1/2 lg:left-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2 lg:h-auto lg:max-h-[90dvh] lg:w-full lg:max-w-xl lg:rounded-2xl lg:border'
    : '';

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-text/40"
        onClick={() => {
          if (closeOnBackdrop) onClose?.();
        }}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={`fixed inset-x-0 bottom-0 z-50 flex w-full flex-col overflow-hidden border-border bg-surface shadow-xl md:inset-y-0 md:right-0 md:left-auto md:h-full md:max-h-none md:w-[420px] md:rounded-none md:border-t-0 md:border-l ${mobileSizeCls} ${lgDialogCls} ${className}`.trim()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-2.5 md:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <h2 id={titleId} className="truncate text-base font-bold text-text">
              {title}
            </h2>
            {headerExtra}
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Tutup"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-2 transition-colors hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-600 outline-none cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className={`min-h-0 flex-1 ${
            bodyClassName || 'overflow-y-auto p-4 md:p-5'
          }`}
        >
          {children}
        </div>

        {footer && (
          <div
            className={`sticky bottom-0 z-10 shrink-0 border-t border-border bg-surface lg:static ${
              footerClassName ||
              'p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-5'
            }`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default Sheet;

