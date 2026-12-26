import React, { useState } from 'react';
import { AlertCircle, Fingerprint, LogOut, ShieldCheck } from 'lucide-react';
import { mapWebAuthnError, verifyDeviceBiometricLock } from '../lib/biometricLock';
import { UniLifeLogo } from './UniLifeLogo';

interface BiometricLockOverlayProps {
  uid: string;
  accountLabel: string;
  onUnlocked: () => void;
  onSignOutFallback: () => void;
}

export function BiometricLockOverlay({
  uid,
  accountLabel,
  onUnlocked,
  onSignOutFallback,
}: BiometricLockOverlayProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUnlock = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const ok = await verifyDeviceBiometricLock(uid);
      if (ok) {
        onUnlocked();
      } else {
        setErrorMsg('No se pudo verificar la huella. Inténtalo de nuevo o cierra sesión.');
      }
    } catch (err) {
      setErrorMsg(mapWebAuthnError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-lock-title"
      className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-7 text-center space-y-5">
        <div className="space-y-3">
          <UniLifeLogo className="w-20 h-20 mx-auto" />
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-[#2563EB] flex items-center justify-center mx-auto">
            <Fingerprint className="w-6 h-6" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Sesión protegida</span>
          </div>
          <h2 id="biometric-lock-title" className="font-display font-extrabold text-xl text-slate-900">
            Desbloquear UniLife
          </h2>
          <p className="text-xs text-slate-600 break-all">
            Cuenta activa: <strong className="text-slate-900">{accountLabel}</strong>
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleUnlock}
            className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Fingerprint className="w-4 h-4" />
            <span>{busy ? 'Verificando...' : 'Desbloquear con huella / biometría'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onSignOutFallback}
            className="w-full min-h-[42px] py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Usar contraseña / Cerrar sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
}
