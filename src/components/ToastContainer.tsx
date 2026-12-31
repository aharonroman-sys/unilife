import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import type { ToastMessage } from '../types/unilife';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-[calc(4rem+env(safe-area-inset-top,0px))] inset-x-3 sm:inset-x-auto sm:top-20 sm:right-4 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
    >
      {toasts.map((t) => {
        const tone =
          t.type === 'penalty'
            ? 'bg-slate-950 text-white border border-rose-500/75'
            : t.type === 'error'
            ? 'bg-[#BE123C] text-white border border-rose-400/30'
            : t.type === 'info'
            ? 'bg-slate-900 text-white border border-slate-700'
            : 'bg-[#047857] text-white border border-emerald-400/30';

        const Icon =
          t.type === 'penalty'
            ? ShieldAlert
            : t.type === 'error'
            ? AlertCircle
            : t.type === 'info'
            ? Info
            : CheckCircle2;

        return (
          <div
            key={t.id}
            role={t.type === 'error' || t.type === 'penalty' ? 'alert' : 'status'}
            className={`pointer-events-auto px-4 py-3 rounded-[12px] shadow-[var(--shadow-elevated)] text-sm font-semibold flex items-center justify-between gap-2.5 animate-modal-enter ${tone}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Icon
                aria-hidden="true"
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  t.type === 'penalty' ? 'text-rose-400' : ''
                }`}
              />
              <span className="leading-snug break-words">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="opacity-85 hover:opacity-100 shrink-0 min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-[999px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label="Cerrar notificación"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
