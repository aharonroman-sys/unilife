import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Compass,
  GraduationCap,
  Home,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { UniLifeLogo } from './UniLifeLogo';
import {
  isUcaStudentEmail,
  normalizeEmail,
  STUDENT_EMAIL_ERROR_MESSAGE,
  STUDENT_GOOGLE_ERROR_MESSAGE,
} from '../lib/authValidation';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  clearLoginFailures,
  getLoginLockStatus,
  recordFailedLoginAttempt,
} from '../lib/loginRateLimit';
import { signInWithGoogleSmart } from '../utils/nativeGoogleAuth';
import { DEGREE_GROUPS, FACULTY_OPTIONS, resolveFacultyFromDegree } from '../lib/faculty';
import {
  clearPendingStudentAuthState,
  isBootstrappedModeratorEmail,
  setPendingBusinessInfo,
  setPendingCareerYear,
  setPendingDegree,
  setPendingFaculty,
  setPendingRole,
} from '../services/firestoreService';
import type { BusinessCategory } from '../types/unilife';
import { Modal } from './Modal';
import { Button, InputField, SelectField } from './ui';

const LazyFacultyMap3DSelector = lazy(() => import('./FacultyMap3DSelector'));

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onOpenLegal?: (route: '/privacidad' | '/eliminar-cuenta') => void;
  onAuthCompleted?: (info: {
    role?: 'student' | 'business';
    businessCategory?: BusinessCategory;
  }) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface FieldErrors {
  loginEmail?: string | null;
  loginPassword?: string | null;
  resetEmail?: string | null;
  studentName?: string | null;
  studentEmail?: string | null;
  studentPassword?: string | null;
  businessName?: string | null;
  businessPhone?: string | null;
  businessEmail?: string | null;
  businessPassword?: string | null;
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
      />
    </svg>
  );
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  onClose,
  onOpenLegal,
  onAuthCompleted,
  onNotify,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [registerRole, setRegisterRole] = useState<'student' | 'business' | null>(null);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  // Student fields
  const [name, setName] = useState('');
  const [degree, setDegree] = useState<string>('');
  const [faculty, setFaculty] = useState<string>(FACULTY_OPTIONS[0]);
  const [careerYear, setCareerYear] = useState(1);

  // Business fields
  const [businessName, setBusinessName] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('housing');

  // Isolated credentials per flow
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [businessPassword, setBusinessPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [lockSeconds, setLockSeconds] = useState(0);

  const clearFeedback = () => {
    setErrorMsg(null);
    setResetSentMsg(null);
    setFieldErrors({});
  };

  const handleFacultyChange = (nextFaculty: string) => {
    setFaculty(nextFaculty);
    if (degree && resolveFacultyFromDegree(degree) !== nextFaculty) {
      setDegree('');
    }
  };

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setRegisterRole(null);
      setShowForgotPassword(false);
      setLoginEmail('');
      setLoginPassword('');
      setResetEmail('');
      setStudentEmail('');
      setStudentPassword('');
      setBusinessEmail('');
      setBusinessPassword('');
      clearFeedback();
      const status = getLoginLockStatus();
      setLockSeconds(status.remainingSeconds);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen || lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const status = getLoginLockStatus(loginEmail);
      setLockSeconds(status.remainingSeconds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, lockSeconds, loginEmail]);

  if (!isOpen) return null;

  const isValidEmailFormat = (value: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const formatGoogleAuthError = (err: unknown, fallback: string) => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const rawMsg = err instanceof Error ? err.message : '';
    if (code === 'auth/unauthorized-domain' || rawMsg.includes('unauthorized-domain')) {
      return 'Este dominio no está autorizado en Firebase para Google Sign-In. Si estás en local, abre la app en http://localhost:3000 (en lugar de 127.0.0.1).';
    }
    if (code === 'auth/popup-blocked' || rawMsg.includes('popup-blocked')) {
      return 'El navegador ha bloqueado la ventana emergente de Google. Permite los popups o ábrelo en tu navegador habitual (Chrome/Edge).';
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      rawMsg.includes('popup-closed-by-user')
    ) {
      return 'Se cerró la ventana de acceso de Google antes de completar el inicio de sesión.';
    }
    if (rawMsg && !rawMsg.includes('Firebase:')) {
      return rawMsg;
    }
    return fallback;
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    clearFeedback();
    try {
      await signInWithGoogleSmart(auth, googleProvider);
      clearLoginFailures();
      onNotify('Sesión iniciada con Google');
      onAuthCompleted?.({});
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        formatGoogleAuthError(
          err,
          'No pudimos completar el acceso con Google. Inténtalo de nuevo.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleStudentRegister = async () => {
    setBusy(true);
    clearFeedback();
    try {
      setPendingRole('student');
      const cred = await signInWithGoogleSmart(auth, googleProvider);
      let existingData: { role?: string } | null = null;
      try {
        const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
        existingData = userSnap.exists()
          ? (userSnap.data() as { role?: string })
          : null;
      } catch {
        existingData = null;
      }
      const isAlreadyRegisteredAccount = Boolean(
        existingData?.role && existingData.role !== 'client'
      );

      if (
        !isAlreadyRegisteredAccount &&
        !isBootstrappedModeratorEmail(cred.user.email, cred.user.emailVerified) &&
        !isUcaStudentEmail(cred.user.email)
      ) {
        await signOut(auth).catch(() => undefined);
        clearPendingStudentAuthState();
        setErrorMsg(STUDENT_GOOGLE_ERROR_MESSAGE);
        return;
      }

      onNotify(
        isAlreadyRegisteredAccount
          ? 'Sesión iniciada con Google'
          : 'Cuenta institucional conectada con Google'
      );
      onAuthCompleted?.({
        role: existingData?.role === 'business' ? 'business' : 'student',
      });
      onClose();
    } catch (err: unknown) {
      await signOut(auth).catch(() => undefined);
      clearPendingStudentAuthState();
      const raw = err instanceof Error ? err.message : '';
      setErrorMsg(
        raw === 'AUTH_STUDENT_DOMAIN_REQUIRED'
          ? STUDENT_GOOGLE_ERROR_MESSAGE
          : formatGoogleAuthError(
              err,
              'No se pudo completar el registro con Google. Comprueba tu cuenta @alum.uca.es.'
            )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleBusinessRegister = async () => {
    clearFeedback();
    const errs: FieldErrors = {};
    if (businessName.trim().length < 2) {
      errs.businessName = 'Introduce el nombre del negocio o propietario (mín. 2 caracteres).';
    }
    if (businessPhone.trim().length < 6) {
      errs.businessPhone = 'Introduce un teléfono o WhatsApp de contacto válido.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setBusy(true);
    try {
      setPendingRole('business');
      setPendingBusinessInfo({
        businessName: businessName.trim(),
        businessEmail: '',
        businessPhone: businessPhone.trim(),
        businessCategory,
      });
      await signInWithGoogleSmart(auth, googleProvider);
      onNotify(
        `¡Cuenta de Empresario lista! Ya puedes enviar tu solicitud en ${
          businessCategory === 'housing' ? 'Pisos' : 'Guía Estudiantil'
        }.`
      );
      onAuthCompleted?.({ role: 'business', businessCategory });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        formatGoogleAuthError(
          err,
          'No pudimos completar el registro con Google. Inténtalo de nuevo.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const nextErrors: FieldErrors = {};

    if (mode === 'register') {
      if (registerRole === 'business') {
        const cleanEmail = businessEmail.trim();
        if (businessName.trim().length < 2) {
          nextErrors.businessName = 'Introduce el nombre del negocio o propietario (mínimo 2 caracteres).';
        }
        if (businessPhone.trim().length < 6) {
          nextErrors.businessPhone = 'Introduce un teléfono o WhatsApp válido (mínimo 6 dígitos).';
        }
        if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
          nextErrors.businessEmail = 'Introduce un correo electrónico profesional válido.';
        }
        if (businessPassword.length < 6) {
          nextErrors.businessPassword = 'La contraseña debe tener al menos 6 caracteres.';
        }
      } else {
        const normalizedStudentEmail = normalizeEmail(studentEmail);
        if (name.trim().length < 2) {
          nextErrors.studentName = 'Introduce tu nombre y apellidos (mínimo 2 caracteres).';
        }
        if (!normalizedStudentEmail || !isValidEmailFormat(normalizedStudentEmail)) {
          nextErrors.studentEmail = 'Introduce un correo electrónico válido terminado en @alum.uca.es.';
        } else if (!isUcaStudentEmail(normalizedStudentEmail)) {
          nextErrors.studentEmail = STUDENT_EMAIL_ERROR_MESSAGE;
        }
        if (studentPassword.length < 6) {
          nextErrors.studentPassword = 'La contraseña debe tener al menos 6 caracteres.';
        }
      }
    } else {
      const cleanLoginEmail = loginEmail.trim();
      const currentLock = getLoginLockStatus(cleanLoginEmail);
      if (currentLock.locked) {
        setLockSeconds(currentLock.remainingSeconds);
        setErrorMsg(
          `Has realizado demasiados intentos fallidos. Espera ${currentLock.remainingSeconds} s antes de volver a intentarlo o restablece tu contraseña.`
        );
        return;
      }

      if (!cleanLoginEmail || !isValidEmailFormat(cleanLoginEmail)) {
        nextErrors.loginEmail = 'Introduce un correo electrónico válido.';
      }
      if (loginPassword.length < 6) {
        nextErrors.loginPassword = 'Introduce tu contraseña (mínimo 6 caracteres).';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        if (registerRole === 'business') {
          const cleanEmail = businessEmail.trim();
          setPendingRole('business');
          setPendingBusinessInfo({
            businessName: businessName.trim(),
            businessEmail: cleanEmail,
            businessPhone: businessPhone.trim(),
            businessCategory,
          });
          const cred = await createUserWithEmailAndPassword(auth, cleanEmail, businessPassword);
          await updateProfile(cred.user, { displayName: businessName.trim() });
          await sendEmailVerification(cred.user);
          onNotify(
            `Cuenta de Empresario creada. Revisa tu correo para verificarla y publica en ${
              businessCategory === 'housing' ? 'Pisos' : 'Guía Estudiantil'
            }.`,
            'info'
          );
          onAuthCompleted?.({ role: 'business', businessCategory });
        } else {
          const normalizedStudentEmail = normalizeEmail(studentEmail);
          setPendingRole('student');
          setPendingCareerYear(careerYear);
          setPendingFaculty(degree ? resolveFacultyFromDegree(degree) : faculty);
          setPendingDegree(degree);
          const cred = await createUserWithEmailAndPassword(
            auth,
            normalizedStudentEmail,
            studentPassword
          );
          if (name.trim()) {
            await updateProfile(cred.user, { displayName: name.trim() });
          }
          await sendEmailVerification(cred.user);
          onNotify('Cuenta de Estudiante creada. Revisa tu correo para verificarla.', 'info');
          onAuthCompleted?.({ role: 'student' });
        }
      } else {
        await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
        clearLoginFailures(loginEmail);
        setLockSeconds(0);
        onNotify('Sesión iniciada correctamente');
        onAuthCompleted?.({});
      }
      onClose();
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const raw = err instanceof Error ? err.message : String(err);

      if (mode === 'login') {
        const failInfo = recordFailedLoginAttempt(loginEmail);
        if (failInfo.locked) {
          setLockSeconds(failInfo.remainingSeconds);
          setErrorMsg(
            `Por seguridad, el acceso con contraseña se ha bloqueado temporalmente (${failInfo.remainingSeconds} s) tras varios intentos fallidos.`
          );
          return;
        }
      }

      if (code === 'auth/operation-not-allowed' || raw.includes('operation-not-allowed')) {
        setErrorMsg(
          'El acceso por correo y contraseña no está activado ahora mismo. Entra con Google.'
        );
      } else if (
        mode === 'login' &&
        (code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found')
      ) {
        setFieldErrors({
          loginPassword: 'El correo o la contraseña no son correctos. Revísalos e inténtalo de nuevo.',
        });
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('Ya existe una cuenta registrada con ese correo. Inicia sesión en su lugar.');
      } else if (code === 'auth/weak-password') {
        const msg = 'La contraseña es demasiado sencilla. Usa al menos 6 caracteres combinando letras y números.';
        if (registerRole === 'business') setFieldErrors({ businessPassword: msg });
        else setFieldErrors({ studentPassword: msg });
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('El formato del correo electrónico no es válido.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Demasiados intentos seguidos. Espera unos minutos o restablece tu contraseña.');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Sin conexión a internet. Comprueba tu red e inténtalo de nuevo.');
      } else {
        setErrorMsg('No pudimos completar la operación. Revisa los datos e inténtalo de nuevo.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim();
    const neutralMessage =
      'Si existe una cuenta asociada a ese correo, te hemos enviado un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada y spam.';

    clearFeedback();

    if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
      setFieldErrors({
        resetEmail: 'Introduce un correo electrónico válido para enviarte el enlace.',
      });
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSentMsg(neutralMessage);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/user-not-found') {
        setResetSentMsg(neutralMessage);
      } else if (code === 'auth/invalid-email') {
        setFieldErrors({ resetEmail: 'El correo electrónico no tiene un formato válido.' });
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Demasiadas solicitudes. Espera unos minutos antes de volver a intentarlo.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'El restablecimiento por correo no está habilitado ahora. Si entras con Google, gestiona tu contraseña desde Google.'
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Sin conexión. Revisa tu red e inténtalo de nuevo.');
      } else {
        setErrorMsg('No se pudo enviar el enlace ahora. Inténtalo de nuevo en unos minutos.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'register' ? 'Crear cuenta en UniLife' : 'Entrar en UniLife'}
      maxWidthClass={mode === 'register' && registerRole === 'student' ? 'max-w-2xl' : 'max-w-lg'}
    >
      <div className="p-4 sm:p-6 space-y-5">
        <div className="flex flex-col items-center gap-1.5">
          <UniLifeLogo className="w-16 h-16" decorative />
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Modo de acceso"
          className="grid grid-cols-2 p-1 bg-[var(--bg-subtle)] rounded-[12px] border border-[var(--border-subtle)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setShowForgotPassword(false);
              clearFeedback();
            }}
            className={`min-h-[40px] text-sm font-bold rounded-[10px] transition-colors duration-150 cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setRegisterRole(null);
              setShowForgotPassword(false);
              clearFeedback();
            }}
            className={`min-h-[40px] text-sm font-bold rounded-[10px] transition-colors duration-150 cursor-pointer ${
              mode === 'register'
                ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Crear cuenta
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-[12px] bg-[var(--color-error-soft)] border border-[var(--color-error-border)] text-[var(--color-error)] text-xs sm:text-sm font-semibold flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {lockSeconds > 0 && mode === 'login' && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 rounded-[12px] bg-[var(--color-error-soft)] border border-[var(--color-error-border)] text-[var(--color-error)] text-xs font-semibold flex items-start gap-2.5"
          >
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Protección temporal activa tras varios intentos fallidos. Podrás volver a intentarlo en{' '}
              <strong className="tabular-nums">{lockSeconds} s</strong>.
            </span>
          </div>
        )}

        {resetSentMsg && (
          <div
            role="status"
            className="p-3.5 rounded-[12px] bg-[var(--color-success-soft)] border border-[var(--color-success-border)] text-[var(--color-success)] text-xs sm:text-sm font-semibold flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{resetSentMsg}</span>
          </div>
        )}

        {/* LOGIN VIEW: Google primary action, email form directly below */}
        {mode === 'login' && (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 flex items-start gap-2.5 text-xs text-[var(--text-primary)]">
              <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Estudiantes UCA:</strong> para cuentas nuevas de estudiante necesitas tu
                correo institucional <strong>@alum.uca.es</strong>. Los empresarios pueden usar su
                correo profesional habitual.
              </span>
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={busy}
              loadingLabel="Conectando con Google..."
              leftIcon={<GoogleIcon />}
              onClick={handleGoogleLogin}
            >
              Continuar con Google
            </Button>

            <div className="relative flex items-center justify-center">
              <span className="h-px bg-[var(--border-subtle)] flex-1" />
              <span className="px-3 text-xs font-semibold text-[var(--text-secondary)]">
                o entra con tu correo
              </span>
              <span className="h-px bg-[var(--border-subtle)] flex-1" />
            </div>

            {!showForgotPassword ? (
              <form noValidate onSubmit={handleEmailSubmit} className="space-y-3.5">
                <InputField
                  label="Correo electrónico"
                  type="email"
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => {
                    setLoginEmail(e.target.value);
                    if (fieldErrors.loginEmail) {
                      setFieldErrors((prev) => ({ ...prev, loginEmail: null }));
                    }
                  }}
                  placeholder="nombre@alum.uca.es"
                  error={fieldErrors.loginEmail}
                />

                <div className="space-y-1">
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(loginEmail);
                        setShowForgotPassword(true);
                        clearFeedback();
                      }}
                      className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <InputField
                    label="Contraseña"
                    type="password"
                    autoComplete="current-password"
                    enablePasswordToggle
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (fieldErrors.loginPassword) {
                        setFieldErrors((prev) => ({ ...prev, loginPassword: null }));
                      }
                    }}
                    placeholder="Introduce tu contraseña"
                    error={fieldErrors.loginPassword}
                  />
                </div>

                <Button
                  type="submit"
                  variant="secondary"
                  size="md"
                  fullWidth
                  loading={busy}
                  disabled={lockSeconds > 0}
                  loadingLabel="Entrando..."
                >
                  {lockSeconds > 0 ? `Espera ${lockSeconds} s` : 'Entrar con correo'}
                </Button>
              </form>
            ) : (
              <form noValidate onSubmit={handlePasswordReset} className="space-y-3.5">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Escribe tu correo electrónico y te enviaremos un enlace para restablecer tu
                  contraseña. Si accedes con Google, tu contraseña se gestiona desde Google.
                </p>
                <InputField
                  label="Correo electrónico"
                  type="email"
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (fieldErrors.resetEmail) {
                      setFieldErrors((prev) => ({ ...prev, resetEmail: null }));
                    }
                  }}
                  placeholder="nombre@alum.uca.es"
                  error={fieldErrors.resetEmail}
                />
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  loading={busy}
                  loadingLabel="Enviando enlace..."
                >
                  Enviar enlace de restablecimiento
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
                  onClick={() => {
                    setShowForgotPassword(false);
                    clearFeedback();
                  }}
                >
                  Volver a iniciar sesión
                </Button>
              </form>
            )}
          </div>
        )}

        {/* REGISTER STEP 1: ROLE SELECTION */}
        {mode === 'register' && registerRole === null && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">
                Paso 1 de 2
              </p>
              <h3 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                ¿Eres estudiante o empresario?
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Los estudiantes nunca pagan. Solo las cuentas de empresario abonan tarifas por
                promocionar pisos, locales o fiestas.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setRegisterRole('student');
                  setBusinessEmail('');
                  setBusinessPassword('');
                  clearFeedback();
                }}
                className="group p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] text-left transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                      <GraduationCap className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <span className="px-2.5 py-1 rounded-[999px] text-xs font-bold bg-[var(--accent-soft)] text-[var(--accent)]">
                      Gratis · UCA
                    </span>
                  </div>
                  <div>
                    <p className="text-base font-bold text-[var(--text-primary)]">Soy Estudiante</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      Pisos compartidos, apuntes, quedadas, trayectos y ranking. Requiere correo{' '}
                      <strong>@alum.uca.es</strong>.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--accent)] group-hover:underline">
                  Registrarme como Estudiante →
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRegisterRole('business');
                  setStudentEmail('');
                  setStudentPassword('');
                  clearFeedback();
                }}
                className="group p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-amber-500 hover:bg-amber-500/8 text-left transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-[12px] bg-amber-500/12 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                      <Building2 className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <span className="px-2.5 py-1 rounded-[999px] text-xs font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300">
                      Anunciante
                    </span>
                  </div>
                  <div>
                    <p className="text-base font-bold text-[var(--text-primary)]">Soy Empresario</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      Publica pisos en alquiler, anuncia tu local en la Guía o promociona fiestas
                      universitarias.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-amber-700 dark:text-amber-300 group-hover:underline">
                  Registrarme como Empresario →
                </span>
              </button>
            </div>
          </div>
        )}

        {/* REGISTER STEP 2A: STUDENT FLOW */}
        {mode === 'register' && registerRole === 'student' && (
          <div className="space-y-4">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
              onClick={() => {
                setRegisterRole(null);
                setStudentEmail('');
                setStudentPassword('');
                clearFeedback();
              }}
              className="-ml-2"
            >
              Cambiar tipo de cuenta
            </Button>

            {/* Upfront @alum.uca.es notice */}
            <div className="rounded-[12px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 flex items-start gap-2.5 text-xs text-[var(--text-primary)]">
              <GraduationCap className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Solo correo universitario UCA:</strong> para verificar que formas parte del
                campus, usa tu cuenta terminada en <strong>@alum.uca.es</strong> (tanto con Google
                como con correo y contraseña).
              </span>
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={busy}
              loadingLabel="Conectando con Google..."
              leftIcon={<GoogleIcon />}
              onClick={handleGoogleStudentRegister}
            >
              Continuar con Google (@alum.uca.es)
            </Button>

            <div className="relative flex items-center justify-center">
              <span className="h-px bg-[var(--border-subtle)] flex-1" />
              <span className="px-3 text-xs font-semibold text-[var(--text-secondary)]">
                o regístrate con correo y contraseña
              </span>
              <span className="h-px bg-[var(--border-subtle)] flex-1" />
            </div>

            <form noValidate onSubmit={handleEmailSubmit} className="space-y-3">
              <InputField
                label="Nombre y apellidos"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.studentName) {
                    setFieldErrors((prev) => ({ ...prev, studentName: null }));
                  }
                }}
                placeholder="Ej. Sofía García"
                error={fieldErrors.studentName}
              />

              <Suspense
                fallback={
                  <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 h-[240px] flex items-center justify-center text-xs font-semibold text-[var(--text-secondary)]">
                    Preparando mapa 3D de Algeciras...
                  </div>
                }
              >
                <LazyFacultyMap3DSelector
                  variant="compact"
                  selectedFaculty={faculty}
                  onConfirmFaculty={handleFacultyChange}
                />
              </Suspense>

              <SelectField
                label="Carrera / Grado universitario"
                value={degree}
                onChange={(e) => {
                  const nextDegree = e.target.value;
                  setDegree(nextDegree);
                  if (nextDegree) {
                    setFaculty(resolveFacultyFromDegree(nextDegree));
                  }
                }}
              >
                <option value="">Elegir más tarde en Mi Perfil</option>
                {DEGREE_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.degrees.map((deg) => (
                      <option key={deg} value={deg}>
                        {deg}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </SelectField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SelectField
                  label="Facultad en Algeciras (respaldo)"
                  value={faculty}
                  onChange={(e) => handleFacultyChange(e.target.value)}
                >
                  {FACULTY_OPTIONS.map((fac) => (
                    <option key={fac} value={fac}>
                      {fac}
                    </option>
                  ))}
                </SelectField>

                <SelectField
                  label="Año actual en la carrera"
                  value={careerYear}
                  onChange={(e) => setCareerYear(Number(e.target.value))}
                >
                  <option value={1}>1er año — Novato</option>
                  <option value={2}>2º año — Veterano</option>
                  <option value={3}>3er año — Curtido</option>
                  <option value={4}>4º año — Profesional</option>
                  <option value={5}>5º año — Rango Dios</option>
                  <option value={6}>6º año — Rango Dios</option>
                  <option value={7}>7º año o más — Rango Dios</option>
                </SelectField>
              </div>

              <InputField
                label="Correo institucional (@alum.uca.es)"
                required
                type="email"
                autoComplete="off"
                value={studentEmail}
                onChange={(e) => {
                  setStudentEmail(e.target.value);
                  if (fieldErrors.studentEmail) {
                    setFieldErrors((prev) => ({ ...prev, studentEmail: null }));
                  }
                }}
                placeholder="nombre@alum.uca.es"
                helperText="Debe terminar exactamente en @alum.uca.es"
                error={fieldErrors.studentEmail}
              />

              <InputField
                label="Contraseña"
                required
                type="password"
                autoComplete="new-password"
                enablePasswordToggle
                value={studentPassword}
                onChange={(e) => {
                  setStudentPassword(e.target.value);
                  if (fieldErrors.studentPassword) {
                    setFieldErrors((prev) => ({ ...prev, studentPassword: null }));
                  }
                }}
                placeholder="Mínimo 6 caracteres"
                error={fieldErrors.studentPassword}
              />

              <Button
                type="submit"
                variant="secondary"
                size="md"
                fullWidth
                loading={busy}
                loadingLabel="Creando cuenta..."
              >
                Crear cuenta de Estudiante
              </Button>
            </form>
          </div>
        )}

        {/* REGISTER STEP 2B: BUSINESS FLOW */}
        {mode === 'register' && registerRole === 'business' && (
          <div className="space-y-4">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
              onClick={() => {
                setRegisterRole(null);
                setBusinessEmail('');
                setBusinessPassword('');
                clearFeedback();
              }}
              className="-ml-2"
            >
              Cambiar tipo de cuenta
            </Button>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Acceso directo para propietarios y negocios locales. Sin datos académicos: solo tu
              contacto comercial para gestionar anuncios y eventos.
            </p>

            <form noValidate onSubmit={handleEmailSubmit} className="space-y-3">
              <InputField
                label="Nombre del negocio o propietario"
                required
                maxLength={120}
                value={businessName}
                onChange={(e) => {
                  setBusinessName(e.target.value);
                  if (fieldErrors.businessName) {
                    setFieldErrors((prev) => ({ ...prev, businessName: null }));
                  }
                }}
                placeholder="Ej. Cafetería Campus / Inmobiliaria Bahía"
                error={fieldErrors.businessName}
              />

              <InputField
                label="Teléfono / WhatsApp de contacto"
                required
                type="tel"
                maxLength={24}
                value={businessPhone}
                onChange={(e) => {
                  setBusinessPhone(e.target.value);
                  if (fieldErrors.businessPhone) {
                    setFieldErrors((prev) => ({ ...prev, businessPhone: null }));
                  }
                }}
                placeholder="Ej. 600 123 456"
                error={fieldErrors.businessPhone}
              />

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[var(--text-secondary)]">
                  Tipo de anunciante
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    aria-pressed={businessCategory === 'housing'}
                    onClick={() => setBusinessCategory('housing')}
                    className={`p-3 rounded-[12px] border text-left transition-all duration-150 flex items-start gap-2.5 cursor-pointer ${
                      businessCategory === 'housing'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Home className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Alquiler de Pisos
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Pisos y habitaciones para estudiantes
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-pressed={businessCategory === 'guia'}
                    onClick={() => setBusinessCategory('guia')}
                    className={`p-3 rounded-[12px] border text-left transition-all duration-150 flex items-start gap-2.5 cursor-pointer ${
                      businessCategory === 'guia'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Compass className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Local / Ocio en Guía
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Bares, cafeterías, servicios u ocio
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <Button
                variant="primary"
                size="lg"
                fullWidth
                loading={busy}
                loadingLabel="Conectando con Google..."
                leftIcon={<GoogleIcon />}
                onClick={handleGoogleBusinessRegister}
              >
                Continuar con Google como Empresario
              </Button>

              <div className="relative flex items-center justify-center pt-1">
                <span className="h-px bg-[var(--border-subtle)] flex-1" />
                <span className="px-3 text-xs font-semibold text-[var(--text-secondary)]">
                  o crear cuenta con correo
                </span>
                <span className="h-px bg-[var(--border-subtle)] flex-1" />
              </div>

              <InputField
                label="Correo electrónico profesional"
                required
                type="email"
                autoComplete="off"
                value={businessEmail}
                onChange={(e) => {
                  setBusinessEmail(e.target.value);
                  if (fieldErrors.businessEmail) {
                    setFieldErrors((prev) => ({ ...prev, businessEmail: null }));
                  }
                }}
                placeholder="contacto@tunegocio.com"
                error={fieldErrors.businessEmail}
              />

              <InputField
                label="Contraseña"
                required
                type="password"
                autoComplete="new-password"
                enablePasswordToggle
                value={businessPassword}
                onChange={(e) => {
                  setBusinessPassword(e.target.value);
                  if (fieldErrors.businessPassword) {
                    setFieldErrors((prev) => ({ ...prev, businessPassword: null }));
                  }
                }}
                placeholder="Mínimo 6 caracteres"
                error={fieldErrors.businessPassword}
              />

              <Button
                type="submit"
                variant="secondary"
                size="md"
                fullWidth
                loading={busy}
                loadingLabel="Creando cuenta..."
              >
                Crear cuenta de Empresario
              </Button>
            </form>
          </div>
        )}

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
          <a
            href="/privacidad"
            onClick={(e) => {
              if (onOpenLegal) {
                e.preventDefault();
                onClose();
                onOpenLegal('/privacidad');
              }
            }}
            className="hover:text-[var(--accent)] underline-offset-2 hover:underline transition-colors"
          >
            Política de Privacidad
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/eliminar-cuenta"
            onClick={(e) => {
              if (onOpenLegal) {
                e.preventDefault();
                onClose();
                onOpenLegal('/eliminar-cuenta');
              }
            }}
            className="hover:text-[var(--color-error)] underline-offset-2 hover:underline transition-colors"
          >
            Eliminar cuenta
          </a>
        </div>
      </div>
    </Modal>
  );
}
