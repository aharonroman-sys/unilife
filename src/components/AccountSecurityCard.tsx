import React, { useEffect, useMemo, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Info,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  disableDeviceBiometricLock,
  getBiometricEnvironmentInfo,
  getBiometricLockConfig,
  isPlatformAuthenticatorSupported,
  mapWebAuthnError,
  registerDeviceBiometricLock,
  type BiometricLockConfig,
} from '../lib/biometricLock';
import { auth } from '../lib/firebase';

interface AccountSecurityCardProps {
  user: User;
  onLockNow?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PASSWORD_RESET_NEUTRAL_MSG =
  'Si existe una cuenta asociada a ese correo, te hemos enviado un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada y spam.';

function evaluatePasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  checks: {
    length: boolean;
    upperLower: boolean;
    number: boolean;
    symbol: boolean;
  };
} {
  const checks = {
    length: pw.length >= 8,
    upperLower: /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };
  if (!pw) {
    return { score: 0, label: '', barClass: 'bg-slate-200', checks };
  }
  const count =
    (checks.length ? 1 : 0) +
    (checks.upperLower ? 1 : 0) +
    (checks.number ? 1 : 0) +
    (checks.symbol ? 1 : 0);
  if (!checks.length || count <= 1) {
    return { score: 1, label: 'Débil', barClass: 'bg-rose-500', checks };
  }
  if (count === 2) {
    return { score: 2, label: 'Media', barClass: 'bg-amber-500', checks };
  }
  if (count === 3) {
    return { score: 3, label: 'Buena', barClass: 'bg-blue-500', checks };
  }
  return { score: 4, label: 'Fuerte', barClass: 'bg-emerald-500', checks };
}

function mapPasswordChangeError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return 'La contraseña actual no es correcta.';
  }
  if (code === 'auth/weak-password') {
    return 'La nueva contraseña es demasiado débil. Usa al menos 8 caracteres combinando letras y números.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Por seguridad, vuelve a iniciar sesión e intenta cambiar la contraseña de nuevo.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiados intentos seguidos. Espera unos minutos antes de volver a intentarlo.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sin conexión. Revisa tu red e inténtalo de nuevo.';
  }
  return 'No se pudo actualizar la contraseña. Comprueba tus datos e inténtalo de nuevo.';
}

function mapResetEmailError(err: unknown): string | null {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  // Never reveal whether the account exists
  if (code === 'auth/user-not-found') {
    return null;
  }
  if (code === 'auth/invalid-email') {
    return 'El correo electrónico no tiene un formato válido.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiadas solicitudes. Espera unos minutos antes de volver a intentarlo.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sin conexión. Revisa tu red e inténtalo de nuevo.';
  }
  return 'No se pudo enviar el correo en este momento. Inténtalo de nuevo en unos minutos.';
}

export function AccountSecurityCard({ user, onLockNow, onNotify }: AccountSecurityCardProps) {
  const providers = useMemo(
    () => user.providerData.map((p) => p.providerId),
    [user.providerData]
  );
  const hasPasswordProvider = providers.includes('password');
  const hasGoogleProvider = providers.includes('google.com');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  // Reset email state (used for Google-only accounts or fallback)
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // WebAuthn local biometric lock state
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioConfig, setBioConfig] = useState<BiometricLockConfig | null>(() =>
    getBiometricLockConfig(user.uid)
  );
  const [bioBusy, setBioBusy] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const [bioSuccess, setBioSuccess] = useState<string | null>(null);

  const envInfo = useMemo(() => getBiometricEnvironmentInfo(), []);
  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const isDifferentDomain = Boolean(bioConfig && bioConfig.rpId !== envInfo.rpId);

  useEffect(() => {
    let active = true;
    setBioConfig(getBiometricLockConfig(user.uid));
    isPlatformAuthenticatorSupported().then((supported) => {
      if (active) setBioSupported(supported);
    });
    return () => {
      active = false;
    };
  }, [user.uid]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (!user.email) {
      setPwError('No se encontró un correo electrónico asociado a esta cuenta.');
      return;
    }
    if (!currentPassword) {
      setPwError('Introduce tu contraseña actual para confirmar el cambio.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword === currentPassword) {
      setPwError('La nueva contraseña debe ser diferente a la actual.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    setPwBusy(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Tu contraseña se ha actualizado correctamente.');
      onNotify('Contraseña actualizada correctamente', 'success');
    } catch (err) {
      setPwError(mapPasswordChangeError(err));
    } finally {
      setPwBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!user.email) {
      setResetMsg({
        type: 'error',
        text: 'No hay un correo electrónico asociado a esta cuenta.',
      });
      return;
    }
    setResetBusy(true);
    setResetMsg(null);
    try {
      await sendPasswordResetEmail(auth, user.email.trim());
      setResetMsg({ type: 'success', text: PASSWORD_RESET_NEUTRAL_MSG });
      onNotify('Solicitud de restablecimiento enviada', 'info');
    } catch (err) {
      const mapped = mapResetEmailError(err);
      if (mapped === null) {
        setResetMsg({ type: 'success', text: PASSWORD_RESET_NEUTRAL_MSG });
      } else {
        setResetMsg({ type: 'error', text: mapped });
      }
    } finally {
      setResetBusy(false);
    }
  };

  const handleEnableBiometric = async () => {
    setBioBusy(true);
    setBioError(null);
    setBioSuccess(null);
    try {
      const cfg = await registerDeviceBiometricLock({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email || 'Usuario UniLife',
      });
      setBioConfig(cfg);
      setBioSuccess(
        `Bloqueo biométrico activado en ${cfg.label} para el dominio ${cfg.rpId}.`
      );
      onNotify('Bloqueo biométrico activado en este dispositivo', 'success');
    } catch (err) {
      setBioError(mapWebAuthnError(err));
    } finally {
      setBioBusy(false);
    }
  };

  const handleDisableBiometric = () => {
    disableDeviceBiometricLock(user.uid);
    setBioConfig(null);
    setBioError(null);
    setBioSuccess('Bloqueo biométrico desactivado en este dispositivo.');
    onNotify('Bloqueo biométrico desactivado', 'info');
  };

  return (
    <div id="account-security-section" className="bg-[var(--bg-card)] rounded-[12px] border border-[var(--border-subtle)] p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
          <span>Seguridad de la cuenta</span>
        </h2>
        <span className="text-xs font-medium text-slate-500">
          {hasPasswordProvider && hasGoogleProvider
            ? 'Acceso: Correo y Google'
            : hasGoogleProvider
            ? 'Acceso: Cuenta de Google'
            : 'Acceso: Correo y contraseña'}
        </span>
      </div>

      {/* PASSWORD SECTION */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <KeyRound className="w-4 h-4 text-[#2563EB]" />
          <span>Contraseña</span>
        </div>

        {hasPasswordProvider ? (
          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            {pwError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwError}</span>
              </div>
            )}
            {pwSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Contraseña actual
                </label>
                <div className="relative">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Tu contraseña actual"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 pr-10 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <button
                    type="button"
                    aria-label={showPasswords ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
                    onClick={() => setShowPasswords((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nueva contraseña
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Confirmar nueva contraseña
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            {newPassword && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Fortaleza de la contraseña</span>
                  <span className="font-bold text-slate-700">{strength.label}</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        strength.score >= step ? strength.barClass : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  {strength.checks.length ? '✓' : '○'} 8+ caracteres ·{' '}
                  {strength.checks.upperLower ? '✓' : '○'} Mayús. y minús. ·{' '}
                  {strength.checks.number ? '✓' : '○'} Número ·{' '}
                  {strength.checks.symbol ? '✓' : '○'} Símbolo
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={pwBusy}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {pwBusy ? 'Actualizando...' : 'Cambiar contraseña'}
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={handleSendResetEmail}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{resetBusy ? 'Enviando...' : 'Enviar enlace al correo'}</span>
              </button>
            </div>

            {resetMsg && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  resetMsg.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {resetMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{resetMsg.text}</span>
              </div>
            )}
          </form>
        ) : (
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
              <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Has iniciado sesión con <strong>Google</strong> ({user.email}). Tu contraseña se
                gestiona directamente desde tu cuenta de Google. Si prefieres configurar o
                restablecer una contraseña de correo asociada en UniLife, puedes pedir un enlace.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={resetBusy}
                onClick={handleSendResetEmail}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{resetBusy ? 'Enviando...' : 'Enviar enlace de restablecimiento'}</span>
              </button>
            </div>
            {resetMsg && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  resetMsg.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {resetMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{resetMsg.text}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* WEBAUTHN LOCAL BIOMETRIC LOCK SECTION */}
      <div className="border-t border-slate-100 pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Fingerprint className="w-4 h-4 text-[#2563EB]" />
            <span>Bloqueo con huella / biometría (WebAuthn)</span>
          </div>
          {bioConfig && !isDifferentDomain ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Activo en este dispositivo
            </span>
          ) : bioSupported === false ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold">
              No disponible en este navegador
            </span>
          ) : null}
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Protege tu sesión ya iniciada en este dispositivo pidiendo huella, Face ID o Windows Hello
          al volver a abrir la app. No guardamos huellas ni claves privadas: la verificación la hace
          el sistema operativo mediante WebAuthn y queda vinculada solo a este dominio (
          <strong className="text-slate-800">{envInfo.rpId || 'actual'}</strong>).
        </p>

        {isDifferentDomain && bioConfig && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Este dispositivo tenía una credencial asociada a <strong>{bioConfig.rpId}</strong>.
              Por seguridad de WebAuthn, vuelve a activarlo para este dominio (
              <strong>{envInfo.rpId}</strong>).
            </span>
          </div>
        )}

        {bioError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{bioError}</span>
          </div>
        )}
        {bioSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{bioSuccess}</span>
          </div>
        )}

        {bioSupported === false && (
          <p className="text-[11px] text-slate-500">
            Requiere HTTPS y un dispositivo con lector de huella, Face ID, Touch ID o Windows Hello
            compatible con WebAuthn.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {!bioConfig || isDifferentDomain ? (
            <button
              type="button"
              disabled={bioBusy || bioSupported !== true}
              onClick={handleEnableBiometric}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Fingerprint className="w-4 h-4" />
              <span>{bioBusy ? 'Esperando huella...' : 'Activar bloqueo con huella'}</span>
            </button>
          ) : (
            <>
              {onLockNow && (
                <button
                  type="button"
                  onClick={onLockNow}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Bloquear ahora</span>
                </button>
              )}
              <button
                type="button"
                disabled={bioBusy || bioSupported !== true}
                onClick={handleEnableBiometric}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Fingerprint className="w-3.5 h-3.5" />
                <span>{bioBusy ? 'Esperando...' : 'Renovar credencial'}</span>
              </button>
              <button
                type="button"
                onClick={handleDisableBiometric}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Desactivar</span>
              </button>
            </>
          )}
        </div>

        <p className="text-[11px] text-slate-500">
          Nota: este bloqueo protege tu sesión activa en este navegador y no sustituye el inicio de
          sesión sin contraseña en servidor ni se comparte entre distintos dominios. Siempre podrás
          cerrar sesión y entrar con tu contraseña o Google.
        </p>
      </div>
    </div>
  );
}
