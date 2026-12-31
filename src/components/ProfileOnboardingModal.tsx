import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Compass,
  GraduationCap,
  Home,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_AVATAR_CONFIG, normalizeAvatarConfig } from '../data/avatarCatalog';
import { HABITS_OPTIONS } from '../data/campusData';
import {
  isUcaStudentEmail,
  STUDENT_EMAIL_ERROR_MESSAGE,
} from '../lib/authValidation';
import { auth } from '../lib/firebase';
import {
  DEGREE_GROUPS,
  FACULTY_OPTIONS,
  resolveFacultyFromDegree,
  resolveFacultyMeta,
} from '../lib/faculty';
import {
  careerStartYearFromCurrentYear,
  formatAcademicCourse,
  getCareerRankInfo,
  getCurrentAcademicYear,
  RANK_LADDER,
} from '../lib/ranks';
import {
  completeBusinessOnboarding,
  completeProfileOnboarding,
  saveOnboardingRoleChoice,
} from '../services/firestoreService';
import type { AvatarConfig, BusinessCategory, UserProfile } from '../types/unilife';
import { useOptionalAvatar } from '../context/AvatarContext';
import { AvatarStudio } from './AvatarStudio';
import { Modal } from './Modal';
import { RankIcon } from './RankBadge';

const LazyFacultyMap3DSelector = lazy(() => import('./FacultyMap3DSelector'));

interface ProfileOnboardingModalProps {
  isOpen: boolean;
  user: User | null;
  userProfile: UserProfile | null;
  initialAvatarConfig?: AvatarConfig;
  onClose: () => void;
  onCompleted: (role: 'student' | 'business', businessCategory?: BusinessCategory) => void;
  onRoleSaved?: () => void;
  onSwitchAccount?: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProfileOnboardingModal({
  isOpen,
  user,
  userProfile,
  initialAvatarConfig,
  onClose,
  onCompleted,
  onRoleSaved,
  onSwitchAccount,
  onNotify,
}: ProfileOnboardingModalProps) {
  const avatarCtx = useOptionalAvatar();
  const [step, setStep] = useState<'choose' | 'student' | 'avatar' | 'business'>('choose');
  const [selectedChoice, setSelectedChoice] = useState<'student' | 'business' | null>(null);
  const initializedForUidRef = useRef<string | null>(null);

  // Student fields ("Configura tu rango universitario")
  const [name, setName] = useState('');
  const [degree, setDegree] = useState<string>('');
  const [faculty, setFaculty] = useState<string>(FACULTY_OPTIONS[0]);
  const [selectedYear, setSelectedYear] = useState(1);
  const [ritmo, setRitmo] = useState(HABITS_OPTIONS.ritmo[2]);
  const [ambiente, setAmbiente] = useState(HABITS_OPTIONS.ambiente[2]);
  const [avatarDraft, setAvatarDraft] = useState<AvatarConfig>(() =>
    normalizeAvatarConfig(initialAvatarConfig || userProfile?.avatarConfig || DEFAULT_AVATAR_CONFIG)
  );

  // Business fields ("Configura tu perfil de Empresario" — 3 essential fields)
  const [businessName, setBusinessName] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('housing');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !user) {
      initializedForUidRef.current = null;
      return;
    }
    if (initializedForUidRef.current === user.uid) return;
    initializedForUidRef.current = user.uid;
    setAvatarDraft(
      normalizeAvatarConfig(initialAvatarConfig || userProfile?.avatarConfig || DEFAULT_AVATAR_CONFIG)
    );

    if (userProfile?.role === 'business' && !userProfile.onboardingCompleted) {
      // Strictly block university setup for business accounts
      setStep('business');
      setSelectedChoice('business');
    } else if (
      userProfile?.role === 'student' &&
      userProfile.onboardingStep === 'university_setup' &&
      !userProfile.onboardingCompleted
    ) {
      setStep('student');
      setSelectedChoice('student');
    } else {
      setStep('choose');
      setSelectedChoice(isUcaStudentEmail(user.email) ? 'student' : null);
    }
  }, [
    isOpen,
    user,
    userProfile?.role,
    userProfile?.onboardingStep,
    userProfile?.onboardingCompleted,
    userProfile?.avatarConfig,
    initialAvatarConfig,
  ]);

  // Hard guard: a business profile must never render the university rank step
  useEffect(() => {
    if (userProfile?.role === 'business' && (step === 'student' || step === 'avatar')) {
      setStep('business');
    }
  }, [userProfile?.role, step]);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name && userProfile.name !== 'Estudiante UCA' ? userProfile.name : user?.displayName || '');
      setDegree(userProfile.degree || '');
      setFaculty(resolveFacultyMeta(userProfile.faculty).label);
      if (userProfile.habits?.ritmo) setRitmo(userProfile.habits.ritmo);
      if (userProfile.habits?.ambiente) setAmbiente(userProfile.habits.ambiente);
      setBusinessName(
        userProfile.businessName ||
          (userProfile.name && userProfile.name !== 'Estudiante UCA' ? userProfile.name : '') ||
          user?.displayName ||
          ''
      );
      setBusinessPhone(userProfile.businessPhone || '');
      if (userProfile.businessCategory) {
        setBusinessCategory(userProfile.businessCategory);
      }
    } else if (user) {
      setName(user.displayName || '');
      setBusinessName(user.displayName || '');
    }
  }, [user, userProfile]);

  if (!isOpen || !user) return null;

  const currentAcademicYear = getCurrentAcademicYear();
  const previewRank = getCareerRankInfo(selectedYear);

  const hasUcaStudentEmail = isUcaStudentEmail(user.email);
  const canUseStudentRole = userProfile?.role === 'student' || hasUcaStudentEmail;

  const handleConfirmRoleChoice = async (overrideChoice?: 'student' | 'business') => {
    const choice = overrideChoice || selectedChoice;
    if (!choice) {
      onNotify('Selecciona si eres Estudiante o Empresario para continuar', 'info');
      return;
    }
    if (choice === 'student' && !canUseStudentRole) {
      onNotify(STUDENT_EMAIL_ERROR_MESSAGE, 'error');
      return;
    }
    setSaving(true);
    try {
      await saveOnboardingRoleChoice(user.uid, choice);
      onRoleSaved?.();
      setStep(choice);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message === STUDENT_EMAIL_ERROR_MESSAGE
          ? STUDENT_EMAIL_ERROR_MESSAGE
          : 'No se pudo guardar tu elección. Inténtalo de nuevo.';
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFacultyChange = (nextFaculty: string) => {
    setFaculty(nextFaculty);
    if (degree && resolveFacultyFromDegree(degree) !== nextFaculty) {
      setDegree('');
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (userProfile?.role === 'business') {
      setStep('business');
      return;
    }
    if (name.trim().length < 2) {
      onNotify('Escribe tu nombre completo para continuar', 'error');
      return;
    }
    setStep('avatar');
  };

  const handleFinalizeStudentOnboarding = async (overrideAvatar?: AvatarConfig) => {
    if (userProfile?.role === 'business') {
      setStep('business');
      return;
    }
    setSaving(true);
    try {
      const startAcademicYear = careerStartYearFromCurrentYear(selectedYear);
      const resolvedFaculty = degree ? resolveFacultyFromDegree(degree) : faculty;
      const cleanAvatar = normalizeAvatarConfig(overrideAvatar || avatarDraft);
      avatarCtx?.applyAvatarLocally(cleanAvatar);
      await completeProfileOnboarding(user.uid, {
        name: name.trim(),
        faculty: resolvedFaculty.trim() || 'ETSIA (Ingeniería)',
        degree,
        careerStartAcademicYear: startAcademicYear,
        habits: {
          ritmo,
          ambiente,
          orden: userProfile?.habits?.orden || HABITS_OPTIONS.orden[1],
          otros: userProfile?.habits?.otros || ['No fumador'],
        },
        avatarConfig: cleanAvatar,
      });
      avatarCtx?.applyAvatarLocally(cleanAvatar);
      onCompleted('student');
      onNotify(
        `¡Bienvenido! Rango ${previewRank.name} y Avatar 3D configurados correctamente.`
      );
      onClose();
    } catch {
      onNotify('No se pudo guardar tu perfil universitario y avatar 3D', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBusinessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (businessName.trim().length < 2) {
      onNotify('Indica el nombre del negocio, local o propietario', 'error');
      return;
    }
    if (businessPhone.trim().length < 6) {
      onNotify('Introduce un teléfono o WhatsApp de contacto válido', 'error');
      return;
    }
    setSaving(true);
    try {
      const fallbackEmail = userProfile?.businessEmail || user.email || '';
      await completeBusinessOnboarding(user.uid, fallbackEmail, {
        businessName: businessName.trim(),
        businessEmail: fallbackEmail,
        businessPhone: businessPhone.trim(),
        businessCategory,
      });
      onCompleted('business', businessCategory);
      onNotify('¡Perfil de Empresario configurado! Ya puedes enviar solicitudes en Pisos y Guía Estudiantil.');
      onClose();
    } catch {
      onNotify('No se pudo finalizar la configuración de Empresario', 'error');
    } finally {
      setSaving(false);
    }
  };

  const effectiveStep =
    userProfile?.role === 'business' && (step === 'student' || step === 'avatar')
      ? 'business'
      : step;

  const modalTitle =
    effectiveStep === 'choose' ? (
      <span>¿Eres estudiante o empresario?</span>
    ) : effectiveStep === 'student' ? (
      <span className="inline-flex items-center gap-2">
        <GraduationCap className="w-5 h-5 text-[#2563EB]" />
        <span>Configura tu rango universitario</span>
      </span>
    ) : effectiveStep === 'avatar' ? (
      <span className="inline-flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-pink-500" />
        <span>Crea tu Avatar 3D Interactivo</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-2">
        <Building2 className="w-5 h-5 text-amber-600" />
        <span>Configura tu perfil de Empresario</span>
      </span>
    );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      maxWidthClass={
        effectiveStep === 'avatar'
          ? 'max-w-3xl'
          : effectiveStep === 'student'
          ? 'max-w-2xl'
          : 'max-w-xl'
      }
      dismissible={false}
      dark={effectiveStep === 'avatar'}
    >
      {effectiveStep === 'choose' && (
        <div className="p-4 sm:p-6 space-y-5">
          <div className="space-y-2">
            <p className="text-sm text-slate-600 leading-relaxed">
              Elige cómo quieres usar UniLife Algeciras para adaptar tu experiencia.
            </p>

            {hasUcaStudentEmail && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>
                  Correo institucional detectado (<strong>{user.email}</strong>). Hemos preseleccionado tu perfil de <strong>Estudiante</strong>.
                </span>
              </div>
            )}

            {!canUseStudentRole && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Has iniciado sesión con <strong>{user.email}</strong>. Para cuentas nuevas de <strong>Estudiante</strong> es obligatorio usar un correo terminado en <strong>@alum.uca.es</strong>. Si eres empresario o propietario, puedes continuar normalmente como Empresario.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    onClose();
                    onSwitchAccount?.();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cambiar a mi cuenta Google @alum.uca.es</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              disabled={saving || !canUseStudentRole}
              onClick={() => setSelectedChoice('student')}
              className={`group p-5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-4 ${
                !canUseStudentRole
                  ? 'border-slate-200 bg-slate-50/70 opacity-65 cursor-not-allowed'
                  : selectedChoice === 'student'
                  ? 'border-[#2563EB] bg-blue-50/60 dark:bg-blue-500/15 ring-2 ring-[#2563EB]/25 cursor-pointer'
                  : 'border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/40 dark:hover:bg-blue-500/10 cursor-pointer'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/35 flex items-center justify-center text-[#2563EB] dark:text-blue-400">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      selectedChoice === 'student'
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-300 border-blue-100 dark:border-blue-500/35'
                    }`}
                  >
                    {selectedChoice === 'student'
                      ? 'Seleccionado'
                      : !canUseStudentRole
                      ? 'Requiere @alum.uca.es'
                      : 'Campus UCA'}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Soy Estudiante</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Accede a pisos compartidos, apuntes, planes, trayectos y tu calendario académico del Campus Bahía de Algeciras.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                {!canUseStudentRole
                  ? 'Solo con correo @alum.uca.es'
                  : selectedChoice === 'student'
                  ? '✓ Listo para continuar'
                  : 'Seleccionar Estudiante →'}
              </span>
            </button>

            <button
              type="button"
              disabled={saving || hasUcaStudentEmail}
              onClick={() => setSelectedChoice('business')}
              className={`group p-5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-4 ${
                hasUcaStudentEmail
                  ? 'border-slate-200 bg-slate-50/70 opacity-60 cursor-not-allowed'
                  : selectedChoice === 'business'
                  ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-500/15 ring-2 ring-amber-500/25 cursor-pointer'
                  : 'border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-500/10 cursor-pointer'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-300">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      selectedChoice === 'business'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/35'
                    }`}
                  >
                    {selectedChoice === 'business' ? 'Seleccionado' : 'Anunciante'}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Soy Empresario</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Publica tus pisos en alquiler o anuncia tu local y promociones en la Guía Estudiantil.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                {hasUcaStudentEmail
                  ? 'Usa un correo no institucional para Empresario'
                  : selectedChoice === 'business'
                  ? '✓ Listo para continuar'
                  : 'Seleccionar Empresario →'}
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={saving || !selectedChoice || (selectedChoice === 'student' && !canUseStudentRole)}
            onClick={() => handleConfirmRoleChoice()}
            className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>{saving ? 'Guardando elección...' : 'Continuar'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 truncate">{user.email}</span>
            <button
              type="button"
              onClick={async () => {
                await signOut(auth);
                onClose();
                onNotify('Sesión cerrada', 'info');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      )}

      {effectiveStep === 'student' && (
        <form onSubmit={handleStudentSubmit} className="p-4 sm:p-5 space-y-4">
          <button
            type="button"
            onClick={() => setStep('choose')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a "¿Eres estudiante o empresario?"</span>
          </button>

          <p className="text-sm text-slate-600 leading-relaxed">
            Cuéntanos en qué año de la carrera estás. Tu rango subirá automáticamente cada curso en
            septiembre hasta que te des de baja al terminar el grado.
          </p>

          <Suspense
            fallback={
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 h-[280px] flex items-center justify-center text-xs font-semibold text-[var(--text-secondary)]">
                Preparando mapa 3D de Algeciras...
              </div>
            }
          >
            <LazyFacultyMap3DSelector
              variant="full"
              selectedFaculty={faculty}
              onConfirmFaculty={handleFacultyChange}
            />
          </Suspense>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nombre completo
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Sofía García"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">Seleccionar más tarde en Mi Perfil</option>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Facultad en Algeciras (respaldo)
              </label>
              <select
                value={faculty}
                onChange={(e) => handleFacultyChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                Hábito de estudio
              </label>
              <select
                value={ritmo}
                onChange={(e) => setRitmo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {HABITS_OPTIONS.ritmo.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Convivencia en piso
              </label>
              <select
                value={ambiente}
                onChange={(e) => setAmbiente(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {HABITS_OPTIONS.ambiente.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-slate-700">
                ¿Qué año de carrera estás cursando? (Curso {formatAcademicCourse(currentAcademicYear)})
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RANK_LADDER.map((item) => {
                const isSelected =
                  item.tier === 5 ? selectedYear >= 5 : selectedYear === item.minYear;
                const info = getCareerRankInfo(item.minYear);
                return (
                  <button
                    key={item.tier}
                    type="button"
                    onClick={() => setSelectedYear(item.minYear)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                      item.tier === 5 ? 'sm:col-span-2' : ''
                    } ${
                      isSelected
                        ? 'border-[#2563EB] bg-blue-50/60 dark:bg-blue-500/15 ring-2 ring-[#2563EB]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${info.badgeClass}`}
                    >
                      <RankIcon tier={item.tier} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{item.name}</span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {item.yearTag}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{item.summary}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedYear >= 5 && (
              <div className="mt-2.5 flex items-center gap-3 bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5">
                <label className="text-xs font-semibold text-amber-900 whitespace-nowrap">
                  Año exacto (5º o más):
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {[5, 6, 7, 8, 9, 10].map((y) => (
                    <option key={y} value={y}>
                      {y}º año (Rango Dios)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
            <CalendarClock className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
            <span>
              Tu rango asignado será <strong className="text-slate-900">{previewRank.badgeText}</strong>.
              Avanzará de año automáticamente cada septiembre hasta que te des de baja al graduarte.
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Siguiente: Personaliza tu Avatar 3D</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {effectiveStep === 'avatar' && (
        <div className="p-3 sm:p-4 space-y-3 bg-[#130F26]">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep('student')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D8B4FE] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver ({previewRank.name})</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinalizeStudentOnboarding(DEFAULT_AVATAR_CONFIG)}
              className="text-xs font-semibold text-slate-300 hover:text-white underline cursor-pointer"
            >
              Omitir y usar avatar por defecto
            </button>
          </div>

          <AvatarStudio
            initialConfig={avatarDraft}
            puntosUnilife={userProfile?.credits || 0}
            userId={null}
            compact
            saving={saving}
            saveLabel="¡GUARDAR Y EMPEZAR! 🚀"
            onChangeConfig={setAvatarDraft}
            onSave={(cfg) => handleFinalizeStudentOnboarding(cfg)}
            onNotify={onNotify}
          />
        </div>
      )}

      {effectiveStep === 'business' && (
        <form onSubmit={handleBusinessSubmit} className="p-4 sm:p-5 space-y-4">
          <button
            type="button"
            onClick={() => setStep('choose')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a "¿Eres estudiante o empresario?"</span>
          </button>

          <p className="text-sm text-slate-600 leading-relaxed">
            Completa solo tus 3 datos profesionales esenciales. Todas tus publicaciones se enviarán como solicitud para revisión previa de moderación.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nombre del negocio, local o propietario
            </label>
            <input
              required
              minLength={2}
              maxLength={120}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Ej. Cafetería El Campus / Propietario Pisos Centro"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Teléfono o WhatsApp de contacto para estudiantes
            </label>
            <input
              type="tel"
              required
              minLength={6}
              maxLength={24}
              value={businessPhone}
              onChange={(e) => setBusinessPhone(e.target.value)}
              placeholder="Ej. 600 123 456"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Actividad principal
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBusinessCategory('housing')}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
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
                    Pisos y habitaciones para estudiantes en Algeciras.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setBusinessCategory('guia')}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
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
                    Bares, cafeterías, copisterías, gimnasios u ocio.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Guardando configuración...' : 'Finalizar configuración'}</span>
          </button>
        </form>
      )}
    </Modal>
  );
}
