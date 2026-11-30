import { AlertCircle, CheckCircle2, Info, Skull, X } from 'lucide-react';
import type { ToastMessage } from '../types/unilife';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className="fixed top-[calc(4rem+env(safe-area-inset-top,0px))] inset-x-3 sm:inset-x-auto sm:top-20 sm:right-4 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
    >
      {toasts.map((t) => {
        const tone =
          t.type === 'penalty'
            ? 'bg-slate-950 text-white border border-rose-500/75 ring-1 ring-rose-500/35'
            : t.type === 'error'
            ? 'bg-rose-600 text-white'
            : t.type === 'info'
            ? 'bg-slate-900 text-white'
            : 'bg-[#2563EB] text-white';

        const Icon =
          t.type === 'penalty'
            ? Skull
            : t.type === 'error'
            ? AlertCircle
            : t.type === 'info'
            ? Info
            : CheckCircle2;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl shadow-lg text-xs sm:text-sm font-medium flex items-start justify-between gap-2 animate-fade-in ${tone}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  t.type === 'penalty' ? 'text-rose-400' : ''
                }`}
              />
              <span className="leading-snug break-words">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="opacity-80 hover:opacity-100 shrink-0 min-w-[36px] min-h-[36px] -my-1.5 -mr-1.5 flex items-center justify-center cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
