import React, { useEffect, useState } from 'react';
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
  Mail,
} from 'lucide-react';
import { UniLifeLogo } from './UniLifeLogo';
import {
  isUcaStudentEmail,
  normalizeEmail,
  STUDENT_EMAIL_ERROR_MESSAGE,
  STUDENT_GOOGLE_ERROR_MESSAGE,
} from '../lib/authValidation';
import { auth, db, googleProvider } from '../lib/firebase';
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
  const [showEmailLogin, setShowEmailLogin] = useState(false);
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

  // Isolated auth credentials per flow so switching tabs/roles never leaks values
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
  const [studentEmailError, setStudentEmailError] = useState<string | null>(null);

  const clearFeedback = () => {
    setErrorMsg(null);
    setResetSentMsg(null);
    setStudentEmailError(null);
  };

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setRegisterRole(null);
      setShowEmailLogin(false);
      setShowForgotPassword(false);
      setLoginEmail('');
      setLoginPassword('');
      setResetEmail('');
      setStudentEmail('');
      setStudentPassword('');
      setBusinessEmail('');
      setBusinessPassword('');
      clearFeedback();
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const isValidEmailFormat = (value: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleGoogleLogin = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStudentEmailError(null);
    try {
      await signInWithGoogleSmart(auth, googleProvider);
      onNotify('Sesión iniciada con Google');
      onAuthCompleted?.({});
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión con Google';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleStudentRegister = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStudentEmailError(null);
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
      const raw = err instanceof Error ? err.message : 'Error al registrarse con Google';
      setErrorMsg(raw === 'AUTH_STUDENT_DOMAIN_REQUIRED' ? STUDENT_GOOGLE_ERROR_MESSAGE : raw);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleBusinessRegister = async () => {
    if (businessName.trim().length < 2) {
      setErrorMsg('Introduce el nombre del negocio o propietario.');
      return;
    }
    if (businessPhone.trim().length < 6) {
      setErrorMsg('Introduce un teléfono o WhatsApp de contacto válido.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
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
      const msg = err instanceof Error ? err.message : 'Error al registrarse con Google';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (mode === 'register') {
      if (registerRole === 'business') {
        const cleanEmail = businessEmail.trim();
        if (businessName.trim().length < 2) {
          setErrorMsg('Introduce el nombre del negocio o propietario (mínimo 2 caracteres).');
          return;
        }
        if (businessPhone.trim().length < 6) {
          setErrorMsg('Introduce un teléfono o WhatsApp de contacto válido (mínimo 6 dígitos).');
          return;
        }
        if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
          setErrorMsg('Introduce un correo electrónico profesional válido.');
          return;
        }
        if (businessPassword.length < 6) {
          setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
          return;
        }
      } else {
        const normalizedStudentEmail = normalizeEmail(studentEmail);
        if (name.trim().length < 2) {
          setErrorMsg('Introduce tu nombre y apellidos (mínimo 2 caracteres).');
          return;
        }
        if (!normalizedStudentEmail || !isValidEmailFormat(normalizedStudentEmail)) {
          setStudentEmailError('Introduce un correo electrónico válido terminado en @alum.uca.es.');
          return;
        }
        if (!isUcaStudentEmail(normalizedStudentEmail)) {
          setStudentEmailError(STUDENT_EMAIL_ERROR_MESSAGE);
          return;
        }
        if (studentPassword.length < 6) {
          setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
          return;
        }
      }
    } else {
      const cleanLoginEmail = loginEmail.trim();
      if (!cleanLoginEmail || !isValidEmailFormat(cleanLoginEmail)) {
        setErrorMsg('Introduce un correo electrónico válido.');
        return;
      }
      if (loginPassword.length < 6) {
        setErrorMsg('Introduce tu contraseña (mínimo 6 caracteres).');
        return;
      }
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
            `Cuenta de Empresario creada. Revisa tu correo para verificarla y envía tu solicitud en ${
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
        onNotify('Sesión iniciada');
        onAuthCompleted?.({});
      }
      onClose();
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const raw = err instanceof Error ? err.message : String(err);
      if (code === 'auth/operation-not-allowed' || raw.includes('operation-not-allowed')) {
        setErrorMsg(
          'El acceso por correo y contraseña no está activado en este momento. Usa el botón de Google.'
        );
      } else if (
        mode === 'login' &&
        (code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found')
      ) {
        setErrorMsg('Correo o contraseña incorrectos.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('Ya existe una cuenta registrada con ese correo. Inicia sesión en su lugar.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('La contraseña es demasiado débil. Usa al menos 6 caracteres.');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('El correo electrónico no tiene un formato válido.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Demasiados intentos seguidos. Espera unos minutos o restablece tu contraseña.');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Sin conexión. Revisa tu red e inténtalo de nuevo.');
      } else {
        setErrorMsg('No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.');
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

    setErrorMsg(null);
    setResetSentMsg(null);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Introduce un correo electrónico válido para enviarte el enlace.');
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
      // Never reveal whether the email address exists
      if (code === 'auth/user-not-found') {
        setResetSentMsg(neutralMessage);
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('El correo electrónico no tiene un formato válido.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Demasiadas solicitudes. Espera unos minutos antes de volver a intentarlo.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'El restablecimiento por correo no está habilitado en Firebase Console. Si entras con Google, gestiona tu contraseña desde Google.'
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Sin conexión. Revisa tu red e inténtalo de nuevo.');
      } else {
        setErrorMsg('No se pudo procesar la solicitud ahora. Inténtalo de nuevo en unos minutos.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'register' ? 'Crear cuenta en UniLife Algeciras' : 'Acceder a UniLife Algeciras'}
      maxWidthClass="max-w-lg"
    >
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col items-center gap-1 pt-0.5">
          <UniLifeLogo className="w-24 h-24" />
        </div>
        {/* Top Mode Tabs: Iniciar sesión | Crear cuenta */}
        <div className="flex p-1 bg-slate-100 rounded-xl border border-slate-200/70">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setShowForgotPassword(false);
              setErrorMsg(null);
              setResetSentMsg(null);
              setStudentEmailError(null);
            }}
            className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer ${
              mode === 'login' ? 'bg-white text-[#2563EB] shadow-sm' : 'text-slate-600'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setRegisterRole(null);
              setShowForgotPassword(false);
              setErrorMsg(null);
              setResetSentMsg(null);
              setStudentEmailError(null);
            }}
            className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer ${
              mode === 'register' ? 'bg-white text-[#2563EB] shadow-sm' : 'text-slate-600'
            }`}
          >
            Registrarse / Crear cuenta
          </button>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {resetSentMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{resetSentMsg}</span>
          </div>
        )}

        {/* LOGIN VIEW */}
        {mode === 'login' && (
          <div className="space-y-4">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Entra con tu cuenta. Si es la primera vez que accedes con Google, te preguntaremos antes si eres <strong>Estudiante</strong> o <strong>Empresario</strong>.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{busy ? 'Conectando...' : 'Continuar con Google'}</span>
            </button>

            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setShowEmailLogin(!showEmailLogin);
                  setShowForgotPassword(false);
                  setErrorMsg(null);
                  setResetSentMsg(null);
                }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{showEmailLogin ? 'Ocultar acceso con correo' : 'O entrar con correo y contraseña'}</span>
              </button>

              {showEmailLogin && !showForgotPassword && (
                <form noValidate onSubmit={handleEmailSubmit} className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-slate-600">
                        Contraseña
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(loginEmail);
                          setShowForgotPassword(true);
                          clearFeedback();
                        }}
                        className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    </div>
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Tu contraseña"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {busy ? 'Entrando...' : 'Entrar con correo'}
                  </button>
                </form>
              )}

              {showEmailLogin && showForgotPassword && (
                <form noValidate onSubmit={handlePasswordReset} className="mt-3 space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Escribe tu correo electrónico y te enviaremos un enlace para restablecer tu
                    contraseña. Si entras con Google, tu contraseña se gestiona desde tu cuenta de
                    Google.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {busy ? 'Enviando...' : 'Enviar enlace de restablecimiento'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(false);
                      clearFeedback();
                    }}
                    className="w-full py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Volver a iniciar sesión</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* REGISTER STEP 1: MANDATORY ROLE SELECTION */}
        {mode === 'register' && registerRole === null && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                Paso 1 obligatorio
              </p>
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                ¿Eres estudiante o empresario?
              </h3>
              <p className="text-xs text-slate-500">
                Elige tu tipo de cuenta para mostrarte solo los campos y secciones que necesitas.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setRegisterRole('student');
                  setBusinessEmail('');
                  setBusinessPassword('');
                  clearFeedback();
                }}
                className="group p-5 rounded-2xl border-2 border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/40 dark:hover:bg-blue-500/15 text-left transition-all flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/35 flex items-center justify-center text-[#2563EB] dark:text-blue-400">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-300 border border-blue-100 dark:border-blue-500/35">
                      Campus UCA
                    </span>
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900">Soy Estudiante</div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Accede a pisos compartidos, apuntes, planes, trayectos y tu calendario académico del Campus Bahía de Algeciras.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 group-hover:underline">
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
                className="group p-5 rounded-2xl border-2 border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-500/15 text-left transition-all flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-300">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35">
                      Anunciante
                    </span>
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900">Soy Empresario</div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Publica tus pisos en alquiler o anuncia tu local y promociones en la Guía Estudiantil.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 group-hover:underline">
                  Registrarme como Empresario →
                </span>
              </button>
            </div>
          </div>
        )}

        {/* REGISTER STEP 2A: STUDENT FLOW */}
        {mode === 'register' && registerRole === 'student' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setRegisterRole(null);
                setStudentEmail('');
                setStudentPassword('');
                clearFeedback();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a "¿Eres estudiante o empresario?"</span>
            </button>

            <div className="space-y-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleStudentRegister}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{busy ? 'Conectando...' : 'Continuar con Google como Estudiante'}</span>
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                Requiere cuenta de Google institucional terminada en{' '}
                <span className="font-semibold text-slate-700">@alum.uca.es</span>
              </p>
            </div>

            <div className="relative flex items-center justify-center">
              <span className="h-px bg-slate-200 flex-1" />
              <span className="px-3 text-[11px] font-semibold text-slate-400">
                o regístrate con tu correo
              </span>
              <span className="h-px bg-slate-200 flex-1" />
            </div>

            <form noValidate onSubmit={handleEmailSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre y Apellidos
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Sofía García"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Carrera / Grado universitario
                </label>
                <select
                  value={degree}
                  onChange={(e) => {
                    const nextDegree = e.target.value;
                    setDegree(nextDegree);
                    if (nextDegree) {
                      setFaculty(resolveFacultyFromDegree(nextDegree));
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Facultad en Algeciras
                  </label>
                  <select
                    value={faculty}
                    onChange={(e) => setFaculty(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    {FACULTY_OPTIONS.map((fac) => (
                      <option key={fac} value={fac}>
                        {fac}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Año actual en la carrera
                  </label>
                  <select
                    value={careerYear}
                    onChange={(e) => setCareerYear(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    <option value={1}>1er año — Novato</option>
                    <option value={2}>2º año — Veterano</option>
                    <option value={3}>3er año — Curtido</option>
                    <option value={4}>4º año — Profesional</option>
                    <option value={5}>5º año — Rango Dios</option>
                    <option value={6}>6º año — Rango Dios</option>
                    <option value={7}>7º año o más — Rango Dios</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Correo electrónico institucional (@alum.uca.es)
                </label>
                <input
                  type="email"
                  autoComplete="off"
                  value={studentEmail}
                  onChange={(e) => {
                    setStudentEmail(e.target.value);
                    if (studentEmailError) setStudentEmailError(null);
                  }}
                  placeholder="nombre@alum.uca.es"
                  aria-invalid={Boolean(studentEmailError)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:ring-2 ${
                    studentEmailError
                      ? 'border-rose-400 bg-rose-50/40 focus:ring-rose-500'
                      : 'border-slate-200 focus:ring-[#2563EB]'
                  }`}
                />
                {studentEmailError ? (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{studentEmailError}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Para cuentas de estudiante solo se admite correo institucional terminado en @alum.uca.es.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Contraseña
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={studentPassword}
                  onChange={(e) => setStudentPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {busy ? 'Creando cuenta...' : 'Crear cuenta de Estudiante'}
              </button>
            </form>
          </div>
        )}

        {/* REGISTER STEP 2B: BUSINESS FLOW (NO ACADEMIC FIELDS) */}
        {mode === 'register' && registerRole === 'business' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setRegisterRole(null);
                setBusinessEmail('');
                setBusinessPassword('');
                clearFeedback();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a "¿Eres estudiante o empresario?"</span>
            </button>

            <p className="text-xs text-slate-600 leading-relaxed">
              Acceso directo para propietarios y negocios locales. Sin datos académicos ni hábitos: solo tu contacto comercial para enviar solicitudes a moderación.
            </p>

            <form noValidate onSubmit={handleEmailSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre del negocio o propietario
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej. Cafetería Campus / Inmobiliaria Bahía"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Teléfono / WhatsApp de contacto
                </label>
                <input
                  type="tel"
                  maxLength={24}
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  placeholder="Ej. 600 123 456"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Tipo de anunciante
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setBusinessCategory('housing')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2 cursor-pointer ${
                      businessCategory === 'housing'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-500/15 ring-2 ring-amber-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Home className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Alquiler de Pisos / Inmobiliaria
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Pisos y habitaciones para estudiantes
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBusinessCategory('guia')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2 cursor-pointer ${
                      businessCategory === 'guia'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-500/15 ring-2 ring-amber-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Compass className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Local / Ocio / Comercio en Guía Estudiantil
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Bares, cafeterías, servicios u ocio
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleBusinessRegister}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{busy ? 'Conectando...' : 'Continuar con Google como Empresario'}</span>
              </button>

              <div className="relative flex items-center justify-center pt-1">
                <span className="h-px bg-slate-200 flex-1" />
                <span className="px-3 text-[11px] font-semibold text-slate-400">
                  o crear cuenta con correo y contraseña
                </span>
                <span className="h-px bg-slate-200 flex-1" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Correo electrónico profesional
                </label>
                <input
                  type="email"
                  autoComplete="off"
                  value={businessEmail}
                  onChange={(e) => setBusinessEmail(e.target.value)}
                  placeholder="contacto@tunegocio.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Contraseña
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={businessPassword}
                  onChange={(e) => setBusinessPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {busy ? 'Creando cuenta...' : 'Crear cuenta de Empresario'}
              </button>
            </form>
          </div>
        )}

        <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <a
            href="/privacidad"
            onClick={(e) => {
              if (onOpenLegal) {
                e.preventDefault();
                onClose();
                onOpenLegal('/privacidad');
              }
            }}
            className="hover:text-[#2563EB] underline-offset-2 hover:underline transition-colors"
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
            className="hover:text-rose-600 underline-offset-2 hover:underline transition-colors"
          >
            Eliminar cuenta
          </a>
        </div>
      </div>
    </Modal>
  );
}
