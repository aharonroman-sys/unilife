import React, { useEffect, useMemo, useState } from 'react';
import { sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  FileText,
  GraduationCap,
  Heart,
  Home,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquareText,
  PartyPopper,
  Phone,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Button, Card } from './ui';
import {
  DEFAULT_AVATAR_CHARACTER_ID,
  DEFAULT_AVATAR_CONFIG,
  getAvatarCharacterById,
  GOLDEN_CROWN_LEVEL_NAME,
  GOLDEN_CROWN_REQUIRED_POINTS,
  isAvatarCharacterUnlocked,
  isGoldenCrownUnlocked,
  KENNEY_AVATAR_CHARACTERS,
  normalizeAvatarConfig,
  sanitizeAvatarConfigForCredits,
  syncAvatarConfigFields,
} from '../data/avatarCatalog';
import { BARRIOS, HABITS_OPTIONS } from '../data/campusData';
import {
  DEGREE_GROUPS,
  FACULTY_OPTIONS,
  resolveFacultyFromDegree,
  resolveFacultyMeta,
} from '../lib/faculty';
import { auth } from '../lib/firebase';
import { getCarpoolSpotsMeta, getMeetupSpotsMeta } from '../lib/meetupUtils';
import {
  findSubjectByIdOrLegacy,
  isNoteLinkedToActiveSubject,
  isReviewLinkedToActiveSubject,
} from '../lib/officialSubjectsCatalog';
import {
  careerStartYearFromCurrentYear,
  formatAcademicCourse,
  getActivityRankInfo,
  getCareerRankInfo,
  getCareerYearFromStart,
  getCurrentAcademicYear,
  RANK_LADDER,
  REPUTATION_LEVELS,
} from '../lib/ranks';
import {
  deleteContentItem,
  getUserJoinedMeetupIds,
  loadLocalCustomExamDates,
  loadLocalEnrolledSubjects,
  saveBusinessProfile,
  saveUserAvatarConfig,
  saveUserProfile,
  unsubscribeGraduatedAccount,
} from '../services/firestoreService';
import type { CustomExamDatesMap } from '../lib/examCatalog2627';
import { AcademicGradesCard } from './AcademicGradesCard';
import { AccountSecurityCard } from './AccountSecurityCard';
import { PushNotificationsCard } from './PushNotificationsCard';
import { AvatarStudioModal } from './AvatarStudio';
import { useOptionalAvatar } from '../context/AvatarContext';
import { Avatar3DCanvas } from './avatar3d/Avatar3DCanvas';
import { AvatarPortraitSvg } from './avatar3d/AvatarPortraitSvg';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import { PersonalCalendarCard } from './PersonalCalendarCard';
import { PhotoPicker } from './PhotoPicker';
import { RankBadge, RankIcon } from './RankBadge';
import type {
  AvatarConfig,
  AvatarGestureId,
  BusinessCategory,
  CarpoolPassenger,
  CarpoolRide,
  DeepLinkFocusTarget,
  GestoDesbloqueado,
  HousingListing,
  LocalSpot,
  Meetup,
  MeetupAttendee,
  NavTab,
  NoClassNotice,
  StudyNote,
  Subject,
  SubjectReview,
  TutorOffer,
  UserPrivateInfo,
  UserProfile,
} from '../types/unilife';

export type ProfileSubTab = 'habitos' | 'notas' | 'actividad' | 'reputacion' | 'calendario';

interface PerfilSectionProps {
  user: User | null;
  userProfile: UserProfile | null;
  userPrivate: UserPrivateInfo | null;
  viewedProfileUserId?: string;
  displayCredits: number;
  rankPosition?: number | null;
  penaltiesCount?: number;
  favorites: string[];
  onToggleFavorite: (itemKey: string) => void;
  isModerator: boolean;
  isBusinessUser?: boolean;
  myHousingSubmissions?: HousingListing[];
  mySpotSubmissions?: LocalSpot[];
  housing: HousingListing[];
  subjects: Subject[];
  notes: StudyNote[];
  reviews: SubjectReview[];
  tutors: TutorOffer[];
  meetups: Meetup[];
  meetupAttendeesMap?: Record<string, MeetupAttendee[]>;
  spots: LocalSpot[];
  carpools: CarpoolRide[];
  carpoolPassengersMap?: Record<string, CarpoolPassenger[]>;
  noClassNotices?: NoClassNotice[];
  onOpenAuth: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenLegal?: (route: '/privacidad' | '/seguridad-infantil' | '/eliminar-cuenta') => void;
  onOpenTarget?: (target: Omit<DeepLinkFocusTarget, 'nonce'>) => void;
  onProfileSaved: () => void;
  userAvatarConfig?: AvatarConfig;
  unlockedGestures?: GestoDesbloqueado[];
  onAvatarPointsUpdated?: (newBalance: number, unlockedId: AvatarGestureId) => void;
  onLockBiometric?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PerfilSection({
  user,
  userProfile,
  userPrivate,
  viewedProfileUserId,
  displayCredits,
  rankPosition = null,
  penaltiesCount = 0,
  favorites,
  onToggleFavorite,
  isModerator,
  isBusinessUser = false,
  myHousingSubmissions = [],
  mySpotSubmissions = [],
  housing,
  subjects,
  notes,
  reviews,
  tutors,
  meetups,
  meetupAttendeesMap = {},
  spots,
  carpools,
  carpoolPassengersMap = {},
  noClassNotices = [],
  onOpenAuth,
  onNavigate,
  onOpenLegal,
  onOpenTarget,
  onProfileSaved,
  userAvatarConfig,
  unlockedGestures = [],
  onAvatarPointsUpdated,
  onLockBiometric,
  onNotify,
}: PerfilSectionProps) {
  const avatarCtx = useOptionalAvatar();
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>('habitos');
  const [joinedMeetupIds, setJoinedMeetupIds] = useState<string[]>([]);
  const [avatarStudioOpen, setAvatarStudioOpen] = useState(false);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(() =>
    normalizeAvatarConfig(
      avatarCtx?.avatarConfig || userAvatarConfig || userProfile?.avatarConfig || DEFAULT_AVATAR_CONFIG
    )
  );
  const effectiveAvatar = avatarCtx?.avatarConfig || avatarConfig;
  const [inlinePreviewCharId, setInlinePreviewCharId] = useState(
    () => effectiveAvatar.characterId || DEFAULT_AVATAR_CHARACTER_ID
  );
  const [savingInlineAvatar, setSavingInlineAvatar] = useState(false);
  const [inlineReactionNonce, setInlineReactionNonce] = useState(0);

  const [name, setName] = useState('');
  const [age, setAge] = useState(20);
  const [degree, setDegree] = useState<string>('');
  const [faculty, setFaculty] = useState<string>(FACULTY_OPTIONS[0]);
  const [careerYear, setCareerYear] = useState(1);
  const [barrio, setBarrio] = useState<string>(BARRIOS[0]);
  const [photo, setPhoto] = useState('');
  const [miiConfig, setMiiConfig] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [instagram, setInstagram] = useState('');
  const [ritmo, setRitmo] = useState(HABITS_OPTIONS.ritmo[2]);
  const [ambiente, setAmbiente] = useState(HABITS_OPTIONS.ambiente[2]);
  const [orden, setOrden] = useState(HABITS_OPTIONS.orden[1]);
  const [otros, setOtros] = useState<string[]>(['No fumador']);
  const [saving, setSaving] = useState(false);
  const [bizName, setBizName] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizCategory, setBizCategory] = useState<BusinessCategory>('guia');
  const [savingBiz, setSavingBiz] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [unsubscribeModalOpen, setUnsubscribeModalOpen] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);
  const [enrolledSubjectIds, setEnrolledSubjectIds] = useState<string[]>(() =>
    user?.uid
      ? userProfile?.enrolledSubjectIds ?? loadLocalEnrolledSubjects(user.uid)
      : []
  );
  const [customExamDates, setCustomExamDates] = useState<CustomExamDatesMap>(() =>
    user?.uid
      ? userProfile?.customExamDates ?? loadLocalCustomExamDates(user.uid)
      : {}
  );

  // Strict privacy guard: academic grades & personal calendar are strictly owner-only
  const isOwnProfile = Boolean(user && (!viewedProfileUserId || viewedProfileUserId === user.uid));

  useEffect(() => {
    if (!isOwnProfile && (activeSubTab === 'notas' || activeSubTab === 'calendario')) {
      setActiveSubTab('habitos');
    }
  }, [isOwnProfile, activeSubTab]);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || '');
      setAge(userProfile.age || 20);
      setDegree(userProfile.degree || '');
      setFaculty(resolveFacultyMeta(userProfile.faculty).label);
      setCareerYear(getCareerYearFromStart(userProfile.careerStartAcademicYear));
      setBarrio(userProfile.barrio || BARRIOS[0]);
      setPhoto(userProfile.photo || '');
      setMiiConfig(userProfile.miiConfig || '');
      setRitmo(userProfile.habits?.ritmo || HABITS_OPTIONS.ritmo[2]);
      setAmbiente(userProfile.habits?.ambiente || HABITS_OPTIONS.ambiente[2]);
      setOrden(userProfile.habits?.orden || HABITS_OPTIONS.orden[1]);
      setOtros(userProfile.habits?.otros || ['No fumador']);
      setBizName(userProfile.businessName || userProfile.name || '');
      setBizEmail(userProfile.businessEmail || user?.email || '');
      setBizPhone(userProfile.businessPhone || userPrivate?.whatsapp || '');
      setBizCategory(userProfile.businessCategory || 'guia');
      if (Array.isArray(userProfile.enrolledSubjectIds)) {
        setEnrolledSubjectIds(userProfile.enrolledSubjectIds);
      } else if (user?.uid) {
        setEnrolledSubjectIds(loadLocalEnrolledSubjects(user.uid));
      }
      if (userProfile.customExamDates && typeof userProfile.customExamDates === 'object') {
        setCustomExamDates(userProfile.customExamDates);
      } else if (user?.uid) {
        setCustomExamDates(loadLocalCustomExamDates(user.uid));
      }
    }
    if (userPrivate) {
      setWhatsapp(userPrivate.whatsapp || '');
      setInstagram(userPrivate.instagram || '');
      if (!userProfile?.businessPhone && userPrivate.whatsapp) {
        setBizPhone(userPrivate.whatsapp);
      }
    }
  }, [userProfile, userPrivate, user?.uid, user?.email]);

  useEffect(() => {
    if (avatarCtx?.avatarConfig) {
      setAvatarConfig(avatarCtx.avatarConfig);
      setInlinePreviewCharId(avatarCtx.avatarConfig.characterId || DEFAULT_AVATAR_CHARACTER_ID);
      return;
    }
    if (userAvatarConfig || userProfile?.avatarConfig) {
      const clean = normalizeAvatarConfig(
        userAvatarConfig || userProfile?.avatarConfig || DEFAULT_AVATAR_CONFIG
      );
      setAvatarConfig(clean);
      setInlinePreviewCharId(clean.characterId || DEFAULT_AVATAR_CHARACTER_ID);
    }
  }, [avatarCtx?.avatarConfig, userAvatarConfig, userProfile?.avatarConfig]);

  useEffect(() => {
    if (!user) {
      setJoinedMeetupIds([]);
      return;
    }
    let cancelled = false;
    void getUserJoinedMeetupIds(user.uid, meetups).then((ids) => {
      if (!cancelled) setJoinedMeetupIds(ids);
    });
    return () => {
      cancelled = true;
    };
  }, [user, meetups]);

  const joinedMeetups = useMemo(() => {
    if (!user) return [];
    const fallbackIdSet = new Set(joinedMeetupIds);
    return meetups.filter((m) => {
      if (m.isSeedPreview || m.status !== 'active') return false;
      const hasLiveAttendees = Object.prototype.hasOwnProperty.call(
        meetupAttendeesMap,
        m.id
      );
      if (hasLiveAttendees) {
        return meetupAttendeesMap[m.id].some((a) => a.userId === user.uid);
      }
      return m.userId === user.uid || fallbackIdSet.has(m.id);
    });
  }, [user, meetups, meetupAttendeesMap, joinedMeetupIds]);

  if (!user) {
    return (
      <section className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center mt-6">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto mb-4">
          <UserCheck className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900 mb-2">
          Tu espacio universitario en Algeciras
        </h1>
        <p className="text-sm text-slate-500 mb-6 leading-relaxed">
          Inicia sesión con tu cuenta de Google para configurar tu tarjeta de hábitos, calcular tus
          notas, consultar tu reputación y gestionar tu calendario académico.
        </p>
        <Button variant="primary" size="lg" onClick={onOpenAuth}>
          Entrar o registrarse
        </Button>
      </section>
    );
  }

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bizName.trim() || !bizEmail.trim() || !bizPhone.trim()) {
      onNotify('Completa todos los campos de contacto comercial', 'error');
      return;
    }
    setSavingBiz(true);
    try {
      await saveBusinessProfile(user.uid, user.email || '', {
        businessName: bizName.trim(),
        businessEmail: bizEmail.trim(),
        businessPhone: bizPhone.trim(),
        businessCategory: bizCategory,
      });
      onProfileSaved();
      onNotify('Datos de Cuenta Empresario guardados en Firestore');
    } catch {
      onNotify('No se pudieron guardar los datos profesionales', 'error');
    } finally {
      setSavingBiz(false);
    }
  };

  if (isBusinessUser && !isModerator) {
    const combinedSubmissions = [
      ...myHousingSubmissions
        .filter((h) => !h.isSeedPreview)
        .map((h) => ({
          id: h.id,
          col: 'housing' as const,
          kindLabel: 'Piso',
          title: h.title || `${h.barrio} · ${h.budget}€/mes`,
          subtitle: `${h.barrio} · ${h.budget}€/mes`,
          status: h.status,
          rejectionReason: h.rejectionReason,
        })),
      ...mySpotSubmissions
        .filter((s) => !s.isSeedPreview)
        .map((s) => ({
          id: s.id,
          col: 'spots' as const,
          kindLabel: 'Guía Estudiantil',
          title: s.name,
          subtitle: `${s.category} · ${s.barrio}`,
          status: s.status,
          rejectionReason: s.rejectionReason,
        })),
    ];

    return (
      <section aria-label="Cuenta Empresario" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300/60 text-xs font-bold">
                <Building2 className="w-3.5 h-3.5" />
                Empresario
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {bizCategory === 'housing'
                  ? 'Propietario / Inmobiliaria de Pisos'
                  : 'Local / Ocio / Servicios · Guía Estudiantil'}
              </span>
              {userProfile?.isBanned && (
                <span className="text-xs font-semibold text-rose-600">· Cuenta suspendida</span>
              )}
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900">
              Cuenta Empresario
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">{user.email}</p>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOut(auth);
              onNotify('Has cerrado sesión', 'info');
            }}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>

        {!user.emailVerified && user.email && (
          <div className="px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-amber-800">
              <Mail className="w-4 h-4 shrink-0" />
              <span>
                Verifica tu correo <strong>{user.email}</strong> para mayor confianza de moderación.
              </span>
            </div>
            <button
              type="button"
              disabled={resendingEmail}
              onClick={async () => {
                setResendingEmail(true);
                try {
                  await sendEmailVerification(user);
                  onNotify('Correo de verificación reenviado', 'info');
                } catch {
                  onNotify('No se pudo reenviar en este momento', 'error');
                } finally {
                  setResendingEmail(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-semibold shrink-0 self-start sm:self-auto cursor-pointer disabled:opacity-60"
            >
              {resendingEmail ? 'Enviando...' : 'Reenviar verificación'}
            </button>
          </div>
        )}

        {/* Quick access to allowed sections */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('pisos')}
            className="text-left bg-white rounded-2xl border border-slate-200 hover:border-[#2563EB]/50 p-4 sm:p-5 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
                <Home className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-[#2563EB] group-hover:underline">
                Ir a Pisos →
              </span>
            </div>
            <h2 className="font-display font-bold text-base text-slate-900">
              Publicar piso o habitación
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Envía solicitudes de pisos en alquiler para revisión de moderación y publicación visible.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('guia')}
            className="text-left bg-white rounded-2xl border border-slate-200 hover:border-amber-500/50 p-4 sm:p-5 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-amber-700 group-hover:underline">
                Ir a Guía Estudiantil →
              </span>
            </div>
            <h2 className="font-display font-bold text-base text-slate-900">
              Publicar local, ocio o servicio
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Envía tu negocio o descuento universitario con horarios y condiciones para validación.
            </p>
          </button>
        </div>

        {/* Business Details Form */}
        <form
          onSubmit={handleSaveBusiness}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-600" />
              <span>Datos de contacto profesional</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Estos datos acompañan tus solicitudes para que moderación y los estudiantes puedan contactarte.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nombre del negocio o propietario
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Correo electrónico de contacto
              </label>
              <input
                type="email"
                required
                maxLength={120}
                value={bizEmail}
                onChange={(e) => setBizEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Teléfono / WhatsApp de contacto
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  minLength={6}
                  maxLength={32}
                  value={bizPhone}
                  onChange={(e) => setBizPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Categoría principal
              </label>
              <select
                value={bizCategory}
                onChange={(e) => setBizCategory(e.target.value as BusinessCategory)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="housing">Propietario / Inmobiliaria de Pisos</option>
                <option value="guia">Local / Ocio / Servicios para Guía Estudiantil</option>
              </select>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={savingBiz}
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              {savingBiz ? 'Guardando...' : 'Guardar datos de empresario'}
            </button>
          </div>
        </form>

        {/* Submitted Requests Tracker */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Mis solicitudes enviadas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seguimiento en tiempo real de tus publicaciones pendientes, aprobadas o rechazadas.
              </p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
              {combinedSubmissions.length}{' '}
              {combinedSubmissions.length === 1 ? 'solicitud' : 'solicitudes'}
            </span>
          </div>

          {combinedSubmissions.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-slate-500">
                Todavía no has enviado ninguna solicitud de piso o local.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('pisos')}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Enviar solicitud en Pisos
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('guia')}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Enviar solicitud en Guía Estudiantil
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {combinedSubmissions.map((item) => {
                const isAwaitingPayment = item.status === 'pendiente_pago';
                const isPending = item.status === 'pending';
                const isApproved = item.status === 'approved' || item.status === 'active';
                const isRejected = item.status === 'rejected';
                return (
                  <div
                    key={`${item.col}-${item.id}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-blue-500/12 text-[#2563EB] font-semibold">
                          {item.kindLabel}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-bold ${
                            isAwaitingPayment || isPending
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : isApproved
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : isRejected
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {(isAwaitingPayment || isPending) && <Clock className="w-3 h-3" />}
                          {isApproved && <CheckCircle2 className="w-3 h-3" />}
                          {isRejected && <XCircle className="w-3 h-3" />}
                          <span>
                            {isAwaitingPayment
                              ? 'Pendiente de pago'
                              : isPending
                              ? 'Pendiente de revisión'
                              : isApproved
                              ? 'Publicado'
                              : isRejected
                              ? 'Rechazado'
                              : 'Ocultado'}
                          </span>
                        </span>
                      </div>
                      <p className="font-bold text-sm text-slate-900 truncate">{item.title}</p>
                      <p className="text-xs text-slate-500">{item.subtitle}</p>
                      {isRejected && item.rejectionReason && (
                        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 mt-1">
                          <strong>Motivo del rechazo:</strong> {item.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigate(item.col === 'housing' ? 'pisos' : 'guia')}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Ver sección
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteContentItem(item.col, item.id);
                          onNotify('Solicitud eliminada', 'info');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <PushNotificationsCard userId={user.uid} onNotify={onNotify} />

        <AccountSecurityCard
          user={user}
          onLockNow={onLockBiometric}
          onNotify={onNotify}
        />
      </section>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resolvedFaculty = degree ? resolveFacultyFromDegree(degree) : faculty;
      await saveUserProfile(user.uid, user.email || '', {
        name,
        age,
        faculty: resolvedFaculty,
        degree,
        barrio,
        photo,
        miiConfig,
        careerStartAcademicYear: careerStartYearFromCurrentYear(careerYear),
        whatsapp,
        instagram,
        habits: { ritmo, ambiente, orden, otros },
      });
      onProfileSaved();
      onNotify('Perfil, rango y hábitos guardados en Firestore');
    } catch {
      onNotify('No se pudo guardar el perfil', 'error');
    } finally {
      setSaving(false);
    }
  };

  const myHousing = housing.filter((h) => !h.isSeedPreview && h.userId === user.uid);
  const myNotes = notes.filter(
    (n) =>
      !n.isSeedPreview &&
      n.userId === user.uid &&
      n.status === 'active' &&
      isNoteLinkedToActiveSubject(n, subjects)
  );
  const myReviews = reviews.filter(
    (r) =>
      !r.isSeedPreview &&
      r.userId === user.uid &&
      r.status === 'active' &&
      isReviewLinkedToActiveSubject(r, subjects)
  );
  const myTutors = tutors.filter((t) => !t.isSeedPreview && t.userId === user.uid);
  const myMeetups = meetups.filter((m) => !m.isSeedPreview && m.userId === user.uid);
  const mySpots = spots.filter((s) => !s.isSeedPreview && s.userId === user.uid);
  const myCarpools = carpools.filter((c) => !c.isSeedPreview && c.userId === user.uid);

  const findSubjectName = (subjectId: string) =>
    findSubjectByIdOrLegacy(subjects, subjectId)?.name || 'Asignatura UCA';

  type FavoriteEntry = {
    key: string;
    label: string;
    target: Omit<DeepLinkFocusTarget, 'nonce'>;
  };

  const favoriteItems = favorites
    .map((key): FavoriteEntry | null => {
      const [col, id] = key.split(':');
      if (col === 'housing') {
        const item = housing.find((x) => x.id === id);
        if (item) {
          return {
            key,
            label: item.title || `${item.name} · ${item.barrio}`,
            target: { tab: 'pisos', kind: 'housing', id: item.id },
          };
        }
      } else if (col === 'notes') {
        const item = notes.find(
          (x) =>
            x.id === id &&
            x.status === 'active' &&
            isNoteLinkedToActiveSubject(x, subjects)
        );
        if (item) {
          return {
            key,
            label: item.title,
            target: {
              tab: 'academia',
              kind: 'note',
              id: item.id,
              subjectId: item.subjectId,
            },
          };
        }
      } else if (col === 'meetups') {
        const item = meetups.find((x) => x.id === id);
        if (item) {
          return {
            key,
            label: item.title,
            target: { tab: 'quedadas', kind: 'meetup', id: item.id },
          };
        }
      } else if (col === 'carpools') {
        const item = carpools.find((x) => x.id === id);
        if (item) {
          return {
            key,
            label: `${item.origin} → ${item.destination}`,
            target: { tab: 'trayectos', kind: 'carpool', id: item.id },
          };
        }
      }
      return null;
    })
    .filter((x): x is FavoriteEntry => x !== null);

  const handleLogout = async () => {
    await signOut(auth);
    onNotify('Has cerrado sesión', 'info');
  };

  const handleConfirmGraduatedUnsubscribe = async () => {
    setUnsubscribing(true);
    try {
      await unsubscribeGraduatedAccount(user);
      setUnsubscribeModalOpen(false);
      onNotify(
        '¡Enhorabuena por graduarte! Tu cuenta y contador de rango se han dado de baja.',
        'info'
      );
      onNavigate('inicio');
    } catch {
      onNotify(
        'No se pudo completar la baja en este momento. Vuelve a iniciar sesión e inténtalo.',
        'error'
      );
    } finally {
      setUnsubscribing(false);
    }
  };

  const currentAcademicYear = getCurrentAcademicYear();
  const effectiveCareerYear = userProfile?.careerStartAcademicYear
    ? getCareerYearFromStart(userProfile.careerStartAcademicYear)
    : careerYear;
  const rankInfo = getCareerRankInfo(effectiveCareerYear);
  const activityRank = getActivityRankInfo(displayCredits);
  const activityProgressPct = activityRank.progressPct;
  const hasGoldenCrown = isGoldenCrownUnlocked(displayCredits);
  const effectiveGoldenActive =
    hasGoldenCrown && (effectiveAvatar.coronaDorada !== false || effectiveAvatar.peanaDorada !== false);
  const inlinePreviewMeta = getAvatarCharacterById(inlinePreviewCharId);
  const inlinePreviewUnlocked = isAvatarCharacterUnlocked(inlinePreviewCharId, displayCredits);
  const equippedCharId = effectiveAvatar.characterId || DEFAULT_AVATAR_CHARACTER_ID;
  const hasUnsavedInlineChar = inlinePreviewUnlocked && inlinePreviewCharId !== equippedCharId;

  const handleSaveAvatarSelection = async (nextCfg: AvatarConfig) => {
    const safeCfg = sanitizeAvatarConfigForCredits(nextCfg, displayCredits);
    setSavingInlineAvatar(true);
    try {
      const saved = avatarCtx
        ? await avatarCtx.saveAvatar(safeCfg)
        : await saveUserAvatarConfig(user.uid, safeCfg, displayCredits);
      setAvatarConfig(saved);
      setInlinePreviewCharId(saved.characterId || DEFAULT_AVATAR_CHARACTER_ID);
      onProfileSaved();
      onNotify('Avatar 3D guardado y sincronizado en tu perfil y ranking', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo guardar el Avatar 3D',
        'error'
      );
      throw err;
    } finally {
      setSavingInlineAvatar(false);
    }
  };

  const careerProgressPct = Math.min(100, Math.round((rankInfo.tier / 5) * 100));
  const totalNoteLikes = myNotes.reduce((sum, n) => sum + (Number(n.likesCount) || 0), 0);
  const totalContributions =
    myNotes.length +
    myReviews.length +
    myMeetups.length +
    myHousing.length +
    myCarpools.length +
    myTutors.length +
    mySpots.length;
  const reliabilityPct = Math.max(40, 100 - penaltiesCount * 12);

  const subTabs: Array<{
    id: ProfileSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'habitos', label: 'Hábitos y contacto', icon: Sliders },
    ...(isOwnProfile
      ? [
          {
            id: 'notas' as const,
            label: 'Mis notas y progreso académico',
            icon: Mail,
          },
        ]
      : []),
    { id: 'actividad', label: 'Mi actividad en UniLife', icon: Activity },
    { id: 'reputacion', label: 'Reputación', icon: Award },
    ...(isOwnProfile
      ? [
          {
            id: 'calendario' as const,
            label: 'Mi calendario',
            icon: Calendar,
          },
        ]
      : []),
  ];

  // Use GraduationCap icon for "Mis notas y progreso académico" tab
  const resolvedTabs = subTabs.map((t) =>
    t.id === 'notas' ? { ...t, icon: GraduationCap } : t
  );

  return (
    <section aria-label="Mi Perfil Universitario" className="space-y-5">
      {/* Protagonist Profile Hero Card: Avatar + Points + Ranking Position */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {photo ? (
              <div className="relative shrink-0">
                <img
                  src={photo}
                  alt={name || 'Avatar'}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-[999px] object-cover border-2 border-[var(--accent-border)]"
                />
                <button
                  type="button"
                  onClick={() => isOwnProfile && setAvatarStudioOpen(true)}
                  title={`Avatar 3D: ${getAvatarCharacterById(equippedCharId).name}`}
                  className={`absolute -bottom-1 -right-1 w-8 h-8 rounded-full overflow-hidden border-2 shadow cursor-pointer ${
                    effectiveGoldenActive ? 'border-amber-400' : 'border-pink-500'
                  }`}
                >
                  <AvatarPortraitSvg
                    config={effectiveAvatar}
                    reputationPoints={displayCredits}
                    goldenEdition={effectiveGoldenActive}
                  />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => isOwnProfile && setAvatarStudioOpen(true)}
                title={`Avatar 3D: ${getAvatarCharacterById(equippedCharId).name}`}
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-[999px] overflow-hidden border-2 shrink-0 shadow cursor-pointer ${
                  effectiveGoldenActive
                    ? 'border-amber-400 ring-2 ring-amber-400/35'
                    : 'border-pink-500/70'
                }`}
              >
                <AvatarPortraitSvg
                  config={effectiveAvatar}
                  reputationPoints={displayCredits}
                  goldenEdition={effectiveGoldenActive}
                />
              </button>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <RankBadge careerYearOverride={effectiveCareerYear} size="sm" />
                <FacultyBadge faculty={userProfile?.faculty || faculty} compact />
                {userProfile?.isBanned && (
                  <span className="px-2 py-0.5 rounded-[999px] bg-[var(--color-error-soft)] text-[var(--color-error)] text-xs font-bold">
                    Suspendida
                  </span>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] truncate">
                {name || user.displayName || 'Mi Perfil'}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isModerator && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ShieldCheck className="w-4 h-4" aria-hidden="true" />}
                onClick={() => onNavigate('moderacion')}
              >
                Moderar
              </Button>
            )}
            <Button
              variant="danger"
              size="sm"
              leftIcon={<LogOut className="w-4 h-4" aria-hidden="true" />}
              onClick={handleLogout}
            >
              Cerrar sesión
            </Button>
          </div>
        </div>

        {/* Protagonist Impact Figures: Puntos & Posición en Ranking */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-border)] p-3.5 sm:p-4">
            <p className="text-xs font-bold text-[var(--accent)] inline-flex items-center gap-1.5">
              <Award className="w-4 h-4" aria-hidden="true" />
              <span>Puntos UniLife</span>
            </p>
            <p className="ds-stat text-2xl sm:text-3xl text-[var(--text-primary)] tabular-nums mt-1">
              {displayCredits}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
              {activityRank.title}
            </p>
          </div>

          <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3.5 sm:p-4">
            <p className="text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Ranking campus</span>
            </p>
            <p className="ds-stat text-2xl sm:text-3xl text-[var(--text-primary)] tabular-nums mt-1">
              {rankPosition ? `#${rankPosition}` : '—'}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
              {totalContributions} aportaciones
            </p>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3.5 sm:p-4 flex sm:block items-center justify-between">
            <p className="text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Actividad</span>
            </p>
            <p className="ds-stat text-xl sm:text-3xl text-[var(--text-primary)] tabular-nums sm:mt-1">
              {joinedMeetups.length}{' '}
              <span className="text-xs font-sans font-semibold text-[var(--text-secondary)]">
                quedadas
              </span>
            </p>
            <p className="hidden sm:block text-xs text-[var(--text-secondary)] mt-0.5 truncate">
              {myHousing.length} pisos · {favorites.length} favoritos
            </p>
          </div>
        </div>

        {/* Grouped Quick-Access Shortcuts with Icons */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          {[
            {
              label: 'Mis quedadas',
              count: joinedMeetups.length,
              icon: Users,
              onClick: () => setActiveSubTab('actividad'),
            },
            {
              label: 'Mis pisos',
              count: myHousing.length,
              icon: Home,
              onClick: () => setActiveSubTab('actividad'),
            },
            {
              label: 'Ajustes',
              icon: Sliders,
              onClick: () => setActiveSubTab('habitos'),
            },
            {
              label: 'Seguridad',
              icon: Lock,
              onClick: () => {
                setActiveSubTab('habitos');
                window.setTimeout(() => {
                  document
                    .getElementById('account-security-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              },
            },
            {
              label: 'Políticas',
              icon: FileText,
              onClick: () =>
                onOpenLegal ? onOpenLegal('/privacidad') : (window.location.href = '/privacidad'),
            },
          ].map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <button
                key={shortcut.label}
                type="button"
                onClick={shortcut.onClick}
                className="min-h-[44px] px-3 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-primary)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{shortcut.label}</span>
                </span>
                {typeof shortcut.count === 'number' && shortcut.count > 0 && (
                  <span className="px-1.5 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-extrabold tabular-nums">
                    {shortcut.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {!user.emailVerified && user.email && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-800">
            <Mail className="w-4 h-4 shrink-0" />
            <span>
              Tu correo aún no aparece verificado. Verifica el enlace enviado a{' '}
              <strong>{user.email}</strong>.
            </span>
          </div>
          <button
            type="button"
            disabled={resendingEmail}
            onClick={async () => {
              setResendingEmail(true);
              try {
                await sendEmailVerification(user);
                onNotify('Correo de verificación reenviado', 'info');
              } catch {
                onNotify('No se pudo reenviar en este momento', 'error');
              } finally {
                setResendingEmail(false);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-semibold shrink-0 self-start sm:self-auto cursor-pointer disabled:opacity-60"
          >
            {resendingEmail ? 'Enviando...' : 'Reenviar verificación'}
          </button>
        </div>
      )}

      {/* 5-Tab Horizontal Sub-Menu (smooth scroll on mobile, zero overflow) */}
      <nav
        aria-label="Subsecciones de Mi Perfil"
        className="mb-5 sm:mb-6 bg-slate-100 rounded-2xl border border-slate-200/80 p-1.5 overflow-x-auto no-scrollbar scroll-smooth"
      >
        <div className="flex items-center gap-1.5 min-w-max">
          {resolvedTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSubTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSubTab(item.id)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#2563EB] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* SUBSECTION 1: HÁBITOS Y CONTACTO */}
      {activeSubTab === 'habitos' && (
        <div className="space-y-5 sm:space-y-6 animate-fade-in">
          {/* Interactive 3D Avatar Showcase — Kenney Mini Characters */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 w-full h-[290px] sm:h-[325px] min-h-[260px] overflow-hidden rounded-2xl border border-purple-500/20">
                {avatarStudioOpen ? (
                  <div className="w-full h-full rounded-2xl overflow-hidden bg-[#120E24] flex items-center justify-center p-4">
                    <AvatarPortraitSvg
                      config={effectiveAvatar}
                      characterId={inlinePreviewCharId}
                      reputationPoints={displayCredits}
                      goldenEdition={effectiveGoldenActive && inlinePreviewUnlocked}
                      className="w-44 h-44 rounded-2xl"
                    />
                  </div>
                ) : (
                  <Avatar3DCanvas
                    config={effectiveAvatar}
                    characterId={inlinePreviewCharId}
                    goldenEdition={effectiveGoldenActive && inlinePreviewUnlocked}
                    lockedPreview={!inlinePreviewUnlocked}
                    lockedLabel={`Se desbloquea en el nivel ${inlinePreviewMeta.requiredLevelName}`}
                    reactionNonce={inlineReactionNonce}
                    heightClass="w-full h-full min-h-[260px]"
                    compact
                  />
                )}
              </div>

              <div className="md:col-span-7 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-pink-500" />
                    <h2 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
                      Mi Avatar 3D Interactivo
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-xs font-extrabold inline-flex items-center gap-1 ${activityRank.badgeBgClass}`}
                    >
                      {hasGoldenCrown ? (
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                      ) : (
                        <Award className="w-3.5 h-3.5" />
                      )}
                      <span>{activityRank.title}</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-pink-500/15 border border-pink-400/35 text-pink-700 dark:text-pink-300 text-xs font-extrabold tabular-nums">
                      {displayCredits.toLocaleString('es-ES')} pts
                    </span>
                  </div>
                </div>

                {/* Level & Progress Bar to Next Unlock */}
                <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/60 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {activityRank.nextTitle ? (
                        <>
                          Próximo nivel:{' '}
                          <span className="text-pink-600 dark:text-pink-400">
                            {activityRank.nextTitle}
                          </span>{' '}
                          ({activityRank.nextThreshold?.toLocaleString('es-ES')} pts)
                        </>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          ¡Mito de Algeciras! Corona dorada y peana dorada desbloqueadas.
                        </span>
                      )}
                    </span>
                    <span className="font-extrabold text-purple-600 dark:text-purple-300 tabular-nums">
                      {activityRank.nextThreshold
                        ? `${activityProgressPct}%`
                        : 'Máximo'}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-pink-500 via-purple-500 to-amber-400 transition-all duration-500"
                      style={{ width: `${Math.max(4, activityProgressPct)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {activityRank.nextUnlockSummary
                      ? `Desbloquea: ${activityRank.nextUnlockSummary}. Te faltan ${activityRank.pointsToNext.toLocaleString(
                          'es-ES'
                        )} pts · Los puntos son reputación y nunca se gastan.`
                      : 'Todos los personajes especiales y la corona + peana dorada están desbloqueados permanentemente.'}
                  </p>
                </div>

                {/* Selected Character Info */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">
                      {inlinePreviewMeta.name}
                    </span>
                    {!inlinePreviewUnlocked ? (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>Se desbloquea en el nivel {inlinePreviewMeta.requiredLevelName}</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                        Toca el avatar para saludar · Gira 360°
                      </span>
                    )}
                  </div>
                </div>

                {isOwnProfile && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {hasUnsavedInlineChar && (
                      <button
                        type="button"
                        disabled={savingInlineAvatar}
                        onClick={() =>
                          void handleSaveAvatarSelection(
                            syncAvatarConfigFields({
                              ...effectiveAvatar,
                              characterId: inlinePreviewCharId,
                              coronaDorada: hasGoldenCrown ? effectiveGoldenActive : false,
                              peanaDorada: hasGoldenCrown ? effectiveGoldenActive : false,
                            })
                          )
                        }
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {savingInlineAvatar
                            ? 'Guardando...'
                            : `Guardar ${inlinePreviewMeta.shortLabel}`}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setAvatarStudioOpen(true)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#6366F1] via-purple-600 to-pink-600 hover:brightness-105 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Elegir Personaje 3D</span>
                    </button>

                    {hasGoldenCrown ? (
                      <button
                        type="button"
                        disabled={savingInlineAvatar}
                        onClick={() =>
                          void handleSaveAvatarSelection(
                            syncAvatarConfigFields({
                              ...effectiveAvatar,
                              coronaDorada: !effectiveGoldenActive,
                              peanaDorada: !effectiveGoldenActive,
                            })
                          )
                        }
                        className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          effectiveGoldenActive
                            ? 'bg-amber-400/20 border-amber-400 text-amber-800 dark:text-amber-300'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        <span>{effectiveGoldenActive ? 'Corona dorada ON' : 'Activar corona dorada'}</span>
                      </button>
                    ) : (
                      <span
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[11px] font-semibold inline-flex items-center gap-1.5"
                        title={`Corona dorada y peana dorada · ${GOLDEN_CROWN_REQUIRED_POINTS.toLocaleString('es-ES')} pts`}
                      >
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>Corona dorada: Se desbloquea en el nivel {GOLDEN_CROWN_LEVEL_NAME}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Inline Quick Character Strip (lazy 2 KB PNG previews — never loads 17 GLBs at once) */}
            {isOwnProfile && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Selector rápido de personajes (13 base + 4 especiales)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Desliza para previsualizar en 3D
                  </span>
                </div>
                <div className="flex items-stretch gap-2 overflow-x-auto pb-1.5 scroll-smooth">
                  {KENNEY_AVATAR_CHARACTERS.map((char) => {
                    const unlocked = isAvatarCharacterUnlocked(char.id, displayCredits);
                    const isPreviewing = inlinePreviewCharId === char.id;
                    const isEquipped = equippedCharId === char.id;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => {
                          setInlinePreviewCharId(char.id);
                          if (unlocked) {
                            setInlineReactionNonce((n) => n + 1);
                          } else {
                            onNotify(
                              `${char.name}: Se desbloquea en el nivel ${char.requiredLevelName} (${char.requiredPoints.toLocaleString(
                                'es-ES'
                              )} pts).`,
                              'info'
                            );
                          }
                        }}
                        className={`relative w-[88px] shrink-0 rounded-xl p-1.5 border flex flex-col items-center justify-between gap-1 text-center transition-all cursor-pointer ${
                          !unlocked
                            ? isPreviewing
                              ? 'bg-slate-200/80 dark:bg-slate-800 border-slate-400 opacity-90'
                              : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-70'
                            : isPreviewing
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-2 border-pink-500 shadow-sm'
                            : isEquipped
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-purple-400'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-purple-400'
                        }`}
                      >
                        {!unlocked ? (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-slate-700 text-white flex items-center justify-center">
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        ) : isEquipped ? (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-pink-500 text-white flex items-center justify-center">
                            <CheckCircle2 className="w-3 h-3" />
                          </span>
                        ) : null}

                        <img
                          src={char.previewUrl}
                          alt={char.name}
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                          className={`w-11 h-11 object-contain ${
                            unlocked ? '' : 'grayscale opacity-55'
                          }`}
                        />
                        <span className="text-[10px] font-bold text-slate-800 dark:text-slate-100 truncate w-full">
                          {char.shortLabel}
                        </span>
                        {!unlocked && (
                          <span className="text-[8.5px] leading-tight text-slate-500 dark:text-slate-400 line-clamp-2">
                            Se desbloquea en el nivel {char.requiredLevelName}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 sm:space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#2563EB]" />
                <span>Perfil, Hábitos de Convivencia y Contacto</span>
              </h2>
              <span className="text-xs font-medium text-emerald-600">
                Calcula tu % match en Pisos
              </span>
            </div>

            <PhotoPicker
              value={photo}
              onChange={setPhoto}
              facingMode="user"
              shape="square"
              allowMii
              initialMiiConfig={miiConfig}
              onMiiConfigChange={setMiiConfig}
              label="Foto de perfil o Avatar Mii"
              onNotify={onNotify}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Edad</label>
                <input
                  type="number"
                  required
                  min={16}
                  max={99}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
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
                  <option value="">Sin especificar (elige tu grado)</option>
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
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Facultad en Algeciras
                </label>
                <select
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value={1}>1er año — Novato</option>
                  <option value={2}>2º año — Veterano</option>
                  <option value={3}>3er año — Curtido</option>
                  <option value={4}>4º año — Profesional</option>
                  <option value={5}>5º año — Rango Dios</option>
                  <option value={6}>6º año — Rango Dios</option>
                  <option value={7}>7º año — Rango Dios</option>
                  <option value={8}>8º año o más — Rango Dios</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Barrio favorito
                </label>
                <select
                  value={barrio}
                  onChange={(e) => setBarrio(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {BARRIOS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  WhatsApp (privado hasta publicar anuncio)
                </label>
                <input
                  maxLength={24}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="34600000000"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Instagram (sin @)
                </label>
                <input
                  maxLength={60}
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="tu_usuario_uca"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            <div className="pt-2 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ritmo de estudio
                  </label>
                  <select
                    value={ritmo}
                    onChange={(e) => setRitmo(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    {HABITS_OPTIONS.ritmo.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ambiente en casa
                  </label>
                  <select
                    value={ambiente}
                    onChange={(e) => setAmbiente(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    {HABITS_OPTIONS.ambiente.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nivel de orden
                  </label>
                  <select
                    value={orden}
                    onChange={(e) => setOrden(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    {HABITS_OPTIONS.orden.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Otros hábitos de convivencia
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {HABITS_OPTIONS.otros.map((o) => (
                    <label
                      key={o}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={otros.includes(o)}
                        onChange={(e) =>
                          setOtros((prev) =>
                            e.target.checked ? [...prev, o] : prev.filter((x) => x !== o)
                          )
                        }
                        className="accent-[#2563EB]"
                      />
                      <span>{o}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-[44px] px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar perfil y hábitos'}
            </button>
          </form>

          {isOwnProfile && (
            <>
              <PushNotificationsCard userId={user.uid} onNotify={onNotify} />
              <AccountSecurityCard
                user={user}
                onLockNow={onLockBiometric}
                onNotify={onNotify}
              />
            </>
          )}

          {/* Graduation / Unsubscribe Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                <span>¿Has terminado la carrera?</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                Tu contador de años y rango seguirá subiendo cada septiembre mientras sigas en la app. Cuando finalices tus estudios puedes darte de baja aquí.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUnsubscribeModalOpen(true)}
              className="shrink-0 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>He terminado la carrera · Darme de baja</span>
            </button>
          </div>
        </div>
      )}

      {/* SUBSECTION 2: MIS NOTAS Y PROGRESO ACADÉMICO (STRICTLY OWNER-ONLY) */}
      {activeSubTab === 'notas' && isOwnProfile && (
        <div className="animate-fade-in">
          <AcademicGradesCard
            userId={user.uid}
            userDegree={userProfile?.degree || degree}
            enrolledSubjectIds={enrolledSubjectIds}
            customExamDates={customExamDates}
            onEnrolledUpdated={(nextIds, nextCustomDates) => {
              setEnrolledSubjectIds(nextIds);
              setCustomExamDates(nextCustomDates);
              onProfileSaved();
            }}
            onOpenCalendar={() => setActiveSubTab('calendario')}
            onOpenHabits={() => setActiveSubTab('habitos')}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* SUBSECTION 3: MI ACTIVIDAD EN UNILIFE */}
      {activeSubTab === 'actividad' && (
        <div className="space-y-6 animate-fade-in">
          {/* Activity Summary Counters */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Apuntes subidos',
                value: myNotes.length,
                sub: `${totalNoteLikes} votos útiles`,
                icon: BookOpen,
                color: 'text-[#2563EB]',
              },
              {
                label: 'Quedadas y planes',
                value: joinedMeetups.length,
                sub: `${myMeetups.length} creadas por ti`,
                icon: PartyPopper,
                color: 'text-pink-600 dark:text-amber-300',
              },
              {
                label: 'Reseñas de profes',
                value: myReviews.length,
                sub: 'Termómetro UCA',
                icon: MessageSquareText,
                color: 'text-amber-600',
              },
              {
                label: 'Pisos, coche, clases y guía',
                value:
                  myHousing.length + myCarpools.length + myTutors.length + mySpots.length,
                sub: `${favoriteItems.length} favoritos guardados`,
                icon: Star,
                color: 'text-emerald-600',
              },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">{stat.label}</span>
                    <Icon className={`w-4 h-4 ${stat.color}`} />
                  </div>
                  <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                    {stat.value}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">{stat.sub}</p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Uploaded Study Notes */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-slate-900 inline-flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#2563EB]" />
                  <span>Apuntes subidos ({myNotes.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('academia')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Ir a Academia
                </button>
              </div>
              {myNotes.length === 0 ? (
                <p className="text-xs text-slate-500">Aún no has subido apuntes al campus.</p>
              ) : (
                <div className="space-y-2">
                  {myNotes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTarget
                            ? onOpenTarget({
                                tab: 'academia',
                                kind: 'note',
                                id: n.id,
                                subjectId: n.subjectId,
                              })
                            : onNavigate('academia')
                        }
                        className="min-w-0 text-left cursor-pointer group"
                      >
                        <p className="font-bold text-slate-900 group-hover:text-[#2563EB] truncate">
                          {n.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {findSubjectName(n.subjectId)} · {n.type} · {n.likesCount || 0} votos
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteContentItem('notes', n.id);
                          onNotify('Apunte eliminado', 'info');
                        }}
                        aria-label="Eliminar apunte"
                        className="p-1.5 text-rose-600 hover:text-rose-700 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Created & Joined Meetups */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-slate-900 inline-flex items-center gap-2">
                  <PartyPopper className="w-4 h-4 text-pink-500" />
                  <span>Quedadas creadas o apuntadas ({joinedMeetups.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('quedadas')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Ir a Quedadas
                </button>
              </div>
              {joinedMeetups.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aún no has creado ni te has apuntado a ninguna quedada.
                </p>
              ) : (
                <div className="space-y-2">
                  {joinedMeetups.map((m) => {
                    const isCreator = m.userId === user.uid;
                    const { takenSpots, maxSpots } = getMeetupSpotsMeta(
                      m,
                      meetupAttendeesMap,
                      user.uid
                    );
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTarget
                              ? onOpenTarget({ tab: 'quedadas', kind: 'meetup', id: m.id })
                              : onNavigate('quedadas')
                          }
                          className="min-w-0 text-left cursor-pointer group"
                        >
                          <p className="font-bold text-slate-900 group-hover:text-[#2563EB] truncate">
                            {m.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate tabular-nums">
                            {isCreator ? 'Organizada por ti' : 'Apuntado'} · {takenSpots}/{maxSpots}{' '}
                            plazas · {m.datetime} · {m.location}
                          </p>
                        </button>
                        {isCreator ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteContentItem('meetups', m.id);
                              onNotify('Quedada eliminada', 'info');
                            }}
                            aria-label="Eliminar quedada"
                            className="p-1.5 text-rose-600 hover:text-rose-700 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Professor Reviews */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="font-display font-bold text-base text-slate-900 inline-flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-amber-500" />
                <span>Reseñas de profesores ({myReviews.length})</span>
              </h2>
              {myReviews.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aún no has publicado valoraciones en el termómetro de asignaturas.
                </p>
              ) : (
                <div className="space-y-2">
                  {myReviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTarget
                            ? onOpenTarget({
                                tab: 'academia',
                                kind: 'review',
                                id: r.id,
                                subjectId: r.subjectId,
                              })
                            : onNavigate('academia')
                        }
                        className="min-w-0 text-left cursor-pointer group"
                      >
                        <p className="font-bold text-slate-900 group-hover:text-[#2563EB] truncate">
                          {r.professor} · Dificultad {r.difficulty}/5
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {findSubjectName(r.subjectId)} — {r.comment}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteContentItem('reviews', r.id);
                          onNotify('Reseña eliminada', 'info');
                        }}
                        aria-label="Eliminar reseña"
                        className="p-1.5 text-rose-600 hover:text-rose-700 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Favorites & Other Publications */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2 inline-flex items-center gap-1.5 tabular-nums">
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  <span>Mis favoritos ({favoriteItems.length})</span>
                </p>
                {favoriteItems.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Pulsa el corazón en cualquier tarjeta para guardarla.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {favoriteItems.map((fav) => (
                      <div key={fav.key} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTarget ? onOpenTarget(fav.target) : onNavigate(fav.target.tab)
                          }
                          className="truncate text-slate-700 hover:text-[#2563EB] font-medium text-left cursor-pointer"
                        >
                          {fav.label}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(fav.key)}
                          className="text-rose-500 hover:text-rose-600 shrink-0 cursor-pointer"
                          aria-label="Quitar favorito"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {[
                {
                  label: 'Mis anuncios de piso',
                  col: 'housing',
                  items: myHousing.map((h) => ({
                    id: h.id,
                    title: h.title || `${h.barrio} · ${h.budget}€`,
                  })),
                },
                {
                  label: 'Mis trayectos',
                  col: 'carpools',
                  items: myCarpools.map((c) => {
                    const cMeta = getCarpoolSpotsMeta(c, carpoolPassengersMap, user.uid);
                    return {
                      id: c.id,
                      title: `${c.origin} → ${c.destination} (${cMeta.takenSeats}/${cMeta.totalSeats} plazas)`,
                    };
                  }),
                },
                {
                  label: 'Mis clases particulares',
                  col: 'tutors',
                  items: myTutors.map((t) => ({
                    id: t.id,
                    title: `${t.subjectName} (Nota: ${Number(t.grade).toFixed(1)}/10)`,
                  })),
                },
                {
                  label: 'Mis sitios recomendados',
                  col: 'spots',
                  items: mySpots.map((s) => ({ id: s.id, title: s.name })),
                },
              ].map((group) => (
                <div key={group.col} className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500 mb-1.5 tabular-nums">
                    {group.label} ({group.items.length})
                  </p>
                  {group.items.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin publicaciones aún.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {group.items.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate text-slate-700 font-medium">{it.title}</span>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteContentItem(group.col, it.id);
                              onNotify('Elemento eliminado', 'info');
                            }}
                            className="text-rose-600 hover:text-rose-700 font-semibold shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBSECTION 4: REPUTACIÓN */}
      {activeSubTab === 'reputacion' && (
        <div className="space-y-6 animate-fade-in">
          {/* Credits + Activity Rank Progress */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/12 border border-blue-500/25 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Nivel de Actividad · pts UniLife
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <h2 className="font-display font-extrabold text-xl text-slate-900">
                      {activityRank.title}
                    </h2>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-blue-500/12 text-[#2563EB] tabular-nums">
                      {activityRank.credits} pts UniLife
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    {activityRank.nextTitle && activityRank.nextThreshold
                      ? `Te faltan ${
                          activityRank.nextThreshold - activityRank.credits
                        } pts para alcanzar "${activityRank.nextTitle}".`
                      : 'Has alcanzado el rango máximo de actividad en UniLife Algeciras.'}
                  </p>
                </div>
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 shrink-0">
                +25 apuntes · +20 quedadas/trayectos · +15 reseñas/pisos · +10 guía
              </div>
            </div>

            {/* Progress bar toward next UniLife rank */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                <span className="text-slate-600">
                  Progreso de rango en comunidad
                </span>
                <span className="text-[#2563EB]">
                  {activityRank.nextThreshold
                    ? `${activityRank.credits} / ${activityRank.nextThreshold} pts (${activityProgressPct}%)`
                    : `${activityRank.credits} pts · Nivel máximo`}
                </span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 border border-slate-200/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-sky-500 to-emerald-500 transition-all duration-500"
                  style={{ width: `${activityProgressPct}%` }}
                />
              </div>
            </div>

            {/* Reputation / Reliability Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Fiabilidad comunitaria</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="font-display text-2xl font-extrabold text-emerald-600 tabular-nums">
                  {reliabilityPct}%
                </p>
                <p className="text-[11px] text-slate-500">
                  {penaltiesCount === 0
                    ? 'Historial ejemplar sin penalizaciones'
                    : `${penaltiesCount} incidencia(s) registrada(s)`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Valoraciones útiles</span>
                  <ThumbsUp className="w-4 h-4 text-[#2563EB]" />
                </div>
                <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                  {totalNoteLikes}
                </p>
                <p className="text-[11px] text-slate-500">
                  Votos positivos en tus apuntes UCA
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Aportaciones totales</span>
                  <TrendingUp className="w-4 h-4 text-amber-500" />
                </div>
                <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                  {totalContributions}
                </p>
                <p className="text-[11px] text-slate-500">
                  Publicaciones activas compartidas
                </p>
              </div>
            </div>
          </div>

          {/* Reputation Avatar Unlocks Ladder (points are NEVER spent) */}
          {isOwnProfile && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 shrink-0">
                    <AvatarPortraitSvg
                      config={effectiveAvatar}
                      reputationPoints={displayCredits}
                      goldenEdition={effectiveGoldenActive}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="font-display font-bold text-base text-slate-900">
                      Desbloqueos de Avatar 3D por Reputación
                    </h2>
                    <p className="text-xs text-slate-600">
                      Reputación actual:{' '}
                      <strong className="tabular-nums text-slate-900">
                        {displayCredits.toLocaleString('es-ES')} pts UniLife
                      </strong>{' '}
                      · Tus puntos nunca se gastan: desbloquean personajes especiales de forma permanente.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAvatarStudioOpen(true)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:brightness-105 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                  <span>Abrir Mi Avatar 3D</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                {REPUTATION_LEVELS.map((lvl) => {
                  const reached = displayCredits >= lvl.minCredits;
                  const isCurrent = activityRank.id === lvl.id;
                  return (
                    <div
                      key={lvl.id}
                      className={`rounded-xl border p-2.5 space-y-1 transition-all ${
                        isCurrent
                          ? 'border-pink-500 bg-pink-50/60 ring-2 ring-pink-500/20'
                          : reached
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-100/80 opacity-75 grayscale'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {lvl.title}
                        </span>
                        {reached ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-slate-700 tabular-nums">
                        {lvl.minCredits.toLocaleString('es-ES')} pts
                      </p>
                      <p className="text-[10px] text-slate-600 leading-snug">
                        {reached
                          ? lvl.unlockSummary
                          : `Se desbloquea en el nivel ${lvl.title}: ${lvl.unlockSummary}`}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Career Rank Progress Card */}
          <div className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${rankInfo.cardBorderClass}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 bg-white shadow-xs ${rankInfo.badgeClass}`}
                >
                  <RankIcon tier={rankInfo.tier} className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display font-extrabold text-lg text-slate-900">
                      Rango Académico: {rankInfo.name}
                    </h2>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                      {rankInfo.yearLabel} · Curso {formatAcademicCourse(currentAcademicYear)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">{rankInfo.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 bg-white/90 border border-slate-200 rounded-xl px-3 py-2 shrink-0">
                <CalendarClock className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span>
                  {userProfile?.careerStartAcademicYear
                    ? `Inicio en ${formatAcademicCourse(userProfile.careerStartAcademicYear)} · Sube cada septiembre`
                    : 'Guarda tu perfil para activar el contador automático'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                <span className="text-slate-600">Escalafón universitario</span>
                <span className="text-slate-800">
                  {rankInfo.nextRankName
                    ? `Siguiente rango: ${rankInfo.nextRankName} (${rankInfo.tier}/5)`
                    : 'Máximo escalafón alcanzado (5/5)'}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-white/80 border border-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563EB] transition-all duration-500"
                  style={{ width: `${careerProgressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              {RANK_LADDER.map((step) => {
                const reached = rankInfo.tier >= step.tier;
                const current = rankInfo.tier === step.tier;
                return (
                  <div
                    key={step.tier}
                    className={`rounded-xl border px-3 py-2 transition-all ${
                      current
                        ? 'border-[#2563EB] bg-white ring-2 ring-[#2563EB]/20'
                        : reached
                        ? 'border-emerald-200 bg-white/80'
                        : 'border-slate-200/80 bg-white/40 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900">
                        <RankIcon tier={step.tier} className="w-3.5 h-3.5" />
                        {step.name}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">{step.yearTag}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUBSECTION 5: MI CALENDARIO (OWNER-ONLY) */}
      {activeSubTab === 'calendario' && isOwnProfile && (
        <div className="animate-fade-in">
          <PersonalCalendarCard
            userId={user.uid}
            userDegree={userProfile?.degree || degree}
            enrolledSubjectIds={enrolledSubjectIds}
            customExamDates={customExamDates}
            noClassNotices={noClassNotices}
            joinedMeetups={joinedMeetups}
            meetupAttendeesMap={meetupAttendeesMap}
            onOpenTarget={onOpenTarget}
            onOpenSubjectsTab={() => setActiveSubTab('notas')}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* Privacy Fallback Notice if someone inspects a non-owner profile */}
      {!isOwnProfile && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500 inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5" />
          <span>Las pestañas privadas de notas y calendario están ocultas en perfiles ajenos.</span>
        </div>
      )}

      <Modal
        isOpen={unsubscribeModalOpen}
        onClose={() => !unsubscribing && setUnsubscribeModalOpen(false)}
        title={
          <span className="inline-flex items-center gap-2 text-rose-700">
            <AlertTriangle className="w-5 h-5" />
            <span>Darse de baja por fin de carrera</span>
          </span>
        }
        maxWidthClass="max-w-md"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            ¡Enhorabuena por completar tus estudios! Al confirmar la baja, se eliminará tu perfil
            universitario, tus datos privados de contacto y se detendrá definitivamente el contador
            de tu rango (<strong className="text-slate-900">{rankInfo.badgeText}</strong>).
          </p>
          <p className="text-xs text-slate-500">
            Esta acción es permanente y cerrará tu sesión en UniLife Algeciras.
          </p>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={unsubscribing}
              onClick={() => setUnsubscribeModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={unsubscribing}
              onClick={handleConfirmGraduatedUnsubscribe}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {unsubscribing ? 'Dando de baja...' : 'Confirmar baja definitiva'}
            </button>
          </div>
        </div>
      </Modal>

      {isOwnProfile && (
        <AvatarStudioModal
          isOpen={avatarStudioOpen}
          onClose={() => setAvatarStudioOpen(false)}
          initialConfig={effectiveAvatar}
          puntosUnilife={displayCredits}
          unlockedGestures={unlockedGestures}
          userId={user.uid}
          onSave={handleSaveAvatarSelection}
          onPointsUpdated={onAvatarPointsUpdated}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}
