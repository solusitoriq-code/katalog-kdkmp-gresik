import { Share, Smartphone } from 'lucide-react';
import { Button, Num, Sheet } from '../components/ui';
import { getInstallInstructions } from '../lib/pwaInstall';

export function PwaInstallSheet({ open, onClose, platform }) {
  const { title, steps, note } = getInstallInstructions(platform);
  const isIos = platform?.os === 'ios';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Instal Aplikasi Admin KDKMP"
      dialogOnLg
      footer={
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={onClose}
        >
          Tutup
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-3/50 p-3">
          <img
            src="/icons/icon-192.png"
            alt="Ikon Aplikasi Admin KDKMP"
            width="44"
            height="44"
            className="h-11 w-11 shrink-0 rounded-lg border border-border bg-surface object-contain"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-text">
              Admin KDKMP Gresik
            </p>
            <p className="truncate text-xs text-text-2">{title}</p>
          </div>
          <Smartphone
            className="h-5 w-5 shrink-0 text-primary-700"
            aria-hidden="true"
          />
        </div>

        <ol className="space-y-2.5">
          {steps.map((step, index) => (
            <li
              key={step}
              className="flex items-start gap-3 rounded-lg border border-border bg-surface p-3"
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
                <Num value={index + 1} />
              </span>
              <span className="flex-1 text-sm text-text leading-relaxed">
                {step}
                {isIos && index === 0 && (
                  <Share
                    className="ml-1.5 inline h-4 w-4 align-text-bottom text-primary-700"
                    aria-hidden="true"
                  />
                )}
              </span>
            </li>
          ))}
        </ol>

        {note ? (
          <p className="rounded-lg border border-border bg-surface-3 px-3 py-2.5 text-xs text-text-2 leading-relaxed">
            {note}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

export default PwaInstallSheet;
