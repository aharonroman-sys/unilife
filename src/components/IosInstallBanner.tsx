import { useEffect, useState } from 'react';
import { Share, X } from 'lucide-react';

const DISMISS_STORAGE_KEY = 'unilife_ios_install_dismissed';

function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIosDevice =
    /iPhone|iPad|iPod/i.test(ua) ||
    (platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (!isIosDevice) {
    return false;
  }

  const isSafari =
    /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser/i.test(ua);

  if (!isSafari) {
    return false;
  }

  const navStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const displayStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  return !navStandalone && !displayStandalone;
}

export function IosInstallBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
      if (!dismissed && isIosSafariNotStandalone()) {
        setVisible(true);
      }
    } catch {
      if (isIosSafariNotStandalone()) {
        setVisible(true);
      }
    }
  }, []);

  if (!visible) return null;

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  };

  return (
    <aside
      aria-label="Instalar UniLife en iPhone o iPad"
      className="fixed left-3 right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5 md:left-auto md:right-5 md:max-w-sm z-30 theme-card border rounded-2xl p-3.5 shadow-lg animate-fade-in"
    >
      <div className="flex items-start gap-3">
        <img
          src="/icon-192.png?v=2"
          alt="UniLife Algeciras"
          className="w-10 h-10 aspect-square rounded-xl border border-slate-800/80 shrink-0 bg-black object-contain"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900 leading-tight">
              Instala UniLife en tu iPhone
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Cerrar aviso de instalación"
              className="p-1 -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
            Pulsa el botón{' '}
            <span className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] dark:text-blue-400 align-middle">
              <Share className="w-3.5 h-3.5 inline" aria-hidden="true" />
              Compartir
            </span>{' '}
            de Safari y elige{' '}
            <strong className="font-semibold text-slate-900">
              “Añadir a pantalla de inicio”
            </strong>{' '}
            para usarla como app.
          </p>
        </div>
      </div>
    </aside>
  );
}
