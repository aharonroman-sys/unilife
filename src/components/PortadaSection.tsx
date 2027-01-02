import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CalendarOff,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Flame,
  GraduationCap,
  Handshake,
  Heart,
  Home,
  Instagram,
  Lock,
  Mail,
  MapPin,
  Medal,
  MessageSquare,
  PartyPopper,
  Pencil,
  Send,
  Sparkles,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import {
  doesAcademicItemMatchDegree,
  formatDegreeShortLabel,
  resolveItemDegrees,
} from '../lib/faculty';
import {
  addDaysToISODate,
  formatShortSpanishDayMonth,
  getNonTeachingDayForDate,
  getUpcomingNonTeachingDay,
  resolveAcademicCalendarGroup,
} from '../lib/academicCalendar2627';
import { CREDIT_REWARDS, getActivityRankInfo, SEEDED_ITEM_IDS } from '../lib/ranks';
import { getCarpoolSpotsMeta, getMeetupSpotsMeta } from '../lib/meetupUtils';
import {
  findSubjectByIdOrLegacy,
  isNoteLinkedToActiveSubject,
  isReviewLinkedToActiveSubject,
} from '../lib/officialSubjectsCatalog';
import {
  createAnonymousSuggestion,
  createCollaborationProposal,
  getLocalTodayISODate,
  getSafeExternalHref,
  setUserCreditsDirect,
  trackFiestaTicketClick,
} from '../services/firestoreService';
import type {
  AcademicAlert,
  AppFocusMode,
  AvatarCharacterId,
  AvatarConfig,
  AvatarUsuario,
  CarpoolPassenger,
  CarpoolRide,
  DeepLinkFocusTarget,
  FiestaUniversitaria,
  HousingListing,
  LeaderboardEntry,
  LocalSpot,
  Meetup,
  MeetupAttendee,
  NavTab,
  NightlifeEvent,
  NoClassNotice,
  StudyNote,
  Subject,
  SubjectReview,
  TutorOffer,
  UserProfile,
} from '../types/unilife';
import {
  isGoldenCrownUnlocked,
  resolveFallbackCharacterForUid,
} from '../data/avatarCatalog';
import { useOptionalAvatar } from '../context/AvatarContext';
import { Avatar3DViewerModal } from './avatar3d/Avatar3DViewerModal';
import { AvatarPortraitSvg } from './avatar3d/AvatarPortraitSvg';
import { FacultyBadge } from './FacultyBadge';
import { FiestaCommentsPanel } from './FiestaCommentsPanel';
import { LivePollsFeed } from './LivePollsFeed';
import { Modal } from './Modal';
import { PartyConfettiOverlay } from './PartyConfettiOverlay';
import {
  getStudyFacultyLabel,
  getStudyFacultyThemeKey,
  StudyMotifsOverlay,
} from './StudyMotifsOverlay';
import { Button, Card, EmptyState, InputField, SelectField, TextareaField } from './ui';

interface PortadaSectionProps {
  focusMode: AppFocusMode;
  onChangeFocusMode: (mode: AppFocusMode) => void;
  user: User | null;
  userProfile: UserProfile | null;
  isModerator?: boolean;
  displayCredits: number;
  leaderboard: LeaderboardEntry[];
  noClassNotices?: NoClassNotice[];
  academicAlerts?: AcademicAlert[];
  housing: HousingListing[];
  subjects: Subject[];
  reviews: SubjectReview[];
  notes: StudyNote[];
  meetups: Meetup[];
  meetupAttendeesMap?: Record<string, MeetupAttendee[]>;
  spots: LocalSpot[];
  carpools: CarpoolRide[];
  carpoolPassengersMap?: Record<string, CarpoolPassenger[]>;
  tutors: TutorOffer[];
  fiestas?: FiestaUniversitaria[];
  nightlifeEvents?: NightlifeEvent[];
  avatarsByUid?: Record<string, AvatarUsuario>;
  userAvatarConfig?: AvatarConfig;
  favorites: string[];
  onToggleFavorite: (itemKey: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenTarget?: (target: Omit<DeepLinkFocusTarget, 'nonce'>) => void;
  onOpenAuth: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

function formatShortAlertDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function SectionHeader({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--text-primary)] inline-flex items-center gap-2 leading-tight">
          <span className="text-[var(--accent)] shrink-0" aria-hidden="true">
            {icon}
          </span>
          <span className="truncate">{title}</span>
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{subtitle}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[40px] px-2.5 rounded-[10px] text-xs sm:text-sm font-bold text-[var(--accent)] hover:bg-[var(--accent-soft)] inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function StudentRankingAvatar({
  name,
  characterId,
  reputationPoints,
  goldenEdition,
  size = 'md',
  onClick,
}: {
  name: string;
  characterId: AvatarCharacterId;
  reputationPoints: number;
  goldenEdition?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}) {
  const dims =
    size === 'lg'
      ? 'w-14 h-14'
      : size === 'md'
      ? 'w-12 h-12'
      : 'w-9 h-9';
  const hasGold = Boolean(goldenEdition && isGoldenCrownUnlocked(reputationPoints));
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Ver Avatar 3D de ${name}`}
      className={`${dims} rounded-[999px] overflow-hidden shrink-0 border-2 transition-transform hover:scale-105 cursor-pointer ${
        hasGold
          ? 'border-amber-400 ring-2 ring-amber-400/35 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
          : 'border-purple-400/60 shadow-sm'
      }`}
    >
      <AvatarPortraitSvg
        characterId={characterId}
        reputationPoints={reputationPoints}
        goldenEdition={hasGold}
      />
    </button>
  );
}

export function PortadaSection({
  focusMode,
  onChangeFocusMode,
  user,
  userProfile,
  isModerator = false,
  displayCredits,
  leaderboard,
  noClassNotices = [],
  academicAlerts = [],
  housing,
  subjects,
  reviews,
  notes,
  meetups,
  meetupAttendeesMap = {},
  spots,
  carpools,
  carpoolPassengersMap = {},
  tutors,
  fiestas = [],
  nightlifeEvents = [],
  avatarsByUid = {},
  userAvatarConfig,
  favorites,
  onToggleFavorite,
  onNavigate,
  onOpenTarget,
  onOpenAuth,
  onNotify,
}: PortadaSectionProps) {
  const [showAllRanking, setShowAllRanking] = useState(false);

  // Moderator ranking points editor state
  const [editingStudentKey, setEditingStudentKey] = useState<string | null>(null);
  const [editPointsMode, setEditPointsMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [editPointsValue, setEditPointsValue] = useState<number>(15);
  const [savingPoints, setSavingPoints] = useState(false);

  // Anonymous Suggestion Box state
  const [suggestionText, setSuggestionText] = useState('');
  const [sendingSuggestion, setSendingSuggestion] = useState(false);
  const [suggestionSent, setSuggestionSent] = useState(false);

  // Collaboration Modal state
  const [collabModalOpen, setCollabModalOpen] = useState(false);
  const [collabMessage, setCollabMessage] = useState('');
  const [collabContact, setCollabContact] = useState('');
  const [sendingCollab, setSendingCollab] = useState(false);
  const [collabSent, setCollabSent] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const userDegree = (userProfile?.degree || '').trim();
  const hasSelectedDegree = Boolean(userDegree);
  const studyFacultyKey = getStudyFacultyThemeKey(userDegree || userProfile?.faculty);
  const studyFacultyLabel = getStudyFacultyLabel(studyFacultyKey);
  const isParty = focusMode === 'party';
  const [decorationKey, setDecorationKey] = useState(1);

  useEffect(() => {
    setDecorationKey((k) => k + 1);
  }, [focusMode, studyFacultyKey]);

  const activeAcademicAlerts = academicAlerts
    .filter((a) => a.status === 'active')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const filteredAlerts = user
    ? hasSelectedDegree
      ? activeAcademicAlerts.filter((a) =>
          doesAcademicItemMatchDegree(userDegree, a.degrees, subjects, a.subjectId)
        )
      : []
    : activeAcademicAlerts.slice(0, 4);

  const activeHousing = housing
    .filter((h) => h.status === 'active' || h.status === 'approved')
    .slice(0, 4);

  const activeNotes = (
    user
      ? hasSelectedDegree
        ? notes.filter(
            (n) =>
              n.status === 'active' &&
              isNoteLinkedToActiveSubject(n, subjects) &&
              doesAcademicItemMatchDegree(userDegree, n.degrees, subjects, n.subjectId)
          )
        : []
      : notes.filter((n) => n.status === 'active' && isNoteLinkedToActiveSubject(n, subjects))
  ).slice(0, 4);

  const activeReviews = (
    user
      ? hasSelectedDegree
        ? reviews.filter(
            (r) =>
              r.status === 'active' &&
              isReviewLinkedToActiveSubject(r, subjects) &&
              doesAcademicItemMatchDegree(userDegree, r.degrees, subjects, r.subjectId)
          )
        : []
      : reviews.filter((r) => r.status === 'active' && isReviewLinkedToActiveSubject(r, subjects))
  ).slice(0, 3);

  const activeMeetups = meetups.filter((m) => m.status === 'active');
  const studyMeetups = activeMeetups
    .filter((m) => m.category === 'Grupo de estudio')
    .slice(0, 3);
  const partyMeetups = activeMeetups
    .filter((m) => m.category !== 'Grupo de estudio')
    .slice(0, 4);
  const partySpots = spots
    .filter(
      (s) =>
        (s.status === 'active' || s.status === 'approved') &&
        (s.category === 'Ocio nocturno' || s.category === 'Bares y tapas baratas')
    )
    .slice(0, 4);
  const activeCarpools = carpools.filter((c) => c.status === 'active').slice(0, 4);
  const publishedFiestas = fiestas.filter((f) => f.estado === 'publicada');
  const visibleNightlifeEvents = nightlifeEvents.filter((ev) => ev.isActive);

  const formatFiestaDate = (raw: string) => {
    if (!raw) return 'Próximamente';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const findSubjectName = (subjectId: string) =>
    findSubjectByIdOrLegacy(subjects, subjectId)?.name || 'Asignatura UCA';

  const avatarCtx = useOptionalAvatar();
  const mergedAvatarsByUid = avatarCtx?.avatarsByUid || avatarsByUid;
  const effectiveSelfAvatar = avatarCtx?.avatarConfig || userAvatarConfig;
  const [inspectedRankAvatar, setInspectedRankAvatar] = useState<{
    studentName: string;
    faculty?: string;
    reputationPoints: number;
    characterId: AvatarCharacterId;
    avatarConfig?: Partial<AvatarConfig>;
  } | null>(null);

  // === RANKING DATA (unchanged business logic — renders existing data cleanly) ===
  type RankedStudent = {
    key: string;
    uid?: string;
    name: string;
    faculty: string;
    credits: number;
    isRealAccount: boolean;
    avatarCharacterId?: AvatarCharacterId;
    coronaDorada?: boolean;
  };

  const resolveStudentAvatar = (student: RankedStudent) => {
    const isSelf = Boolean(user && student.uid === user.uid);
    const liveAvatar = student.uid ? mergedAvatarsByUid[student.uid]?.avatarConfig : undefined;
    const configSource = isSelf ? effectiveSelfAvatar || liveAvatar : liveAvatar;
    const charId: AvatarCharacterId =
      configSource?.characterId ||
      student.avatarCharacterId ||
      resolveFallbackCharacterForUid(student.uid || student.key);
    const hasGold =
      isGoldenCrownUnlocked(student.credits) &&
      (configSource
        ? Boolean(configSource.coronaDorada || configSource.peanaDorada)
        : student.coronaDorada !== false);
    return { charId, hasGold, configSource };
  };

  const rankingMap = new Map<string, RankedStudent>();
  const computedByUid = new Map<string, number>();
  const authoritativeUids = new Set<string>();

  for (const entry of leaderboard) {
    if (entry.status !== 'active') continue;
    authoritativeUids.add(entry.uid);
    rankingMap.set(entry.uid, {
      key: entry.uid,
      uid: entry.uid,
      name: entry.name || 'Estudiante UCA',
      faculty: entry.faculty || 'ETSIA (Ingeniería)',
      credits: Math.max(0, Math.round(Number(entry.credits) || 0)),
      isRealAccount: true,
      avatarCharacterId: entry.avatarCharacterId,
      coronaDorada: entry.coronaDorada,
    });
  }

  if (user && userProfile && !userProfile.isBanned && userProfile.role !== 'business') {
    const existingSelf = rankingMap.get(user.uid);
    authoritativeUids.add(user.uid);
    rankingMap.set(user.uid, {
      key: user.uid,
      uid: user.uid,
      name: userProfile.name || existingSelf?.name || user.displayName || 'Estudiante UCA',
      faculty: userProfile.faculty || existingSelf?.faculty || 'ETSIA (Ingeniería)',
      credits: Math.max(0, Math.round(displayCredits)),
      isRealAccount: true,
      avatarCharacterId:
        effectiveSelfAvatar?.characterId || existingSelf?.avatarCharacterId,
      coronaDorada:
        Boolean(effectiveSelfAvatar?.coronaDorada || effectiveSelfAvatar?.peanaDorada),
    });
  }

  const addContribution = (
    itemId: string,
    isSeedPreview: boolean | undefined,
    userId: string,
    authorName: string,
    authorFaculty: string | undefined,
    reward: number
  ) => {
    const cleanName = (authorName || '').trim();
    if (!cleanName || cleanName.toLowerCase() === 'equipo unilife') return;
    const isSampleItem = Boolean(isSeedPreview || SEEDED_ITEM_IDS.has(itemId));
    if (isSampleItem || !userId) return;
    computedByUid.set(userId, (computedByUid.get(userId) || 0) + reward);
    if (!rankingMap.has(userId)) {
      rankingMap.set(userId, {
        key: userId,
        uid: userId,
        name: cleanName,
        faculty: authorFaculty || 'ETSIA (Ingeniería)',
        credits: 0,
        isRealAccount: true,
      });
    }
  };

  for (const n of notes) {
    if (n.status === 'active') {
      addContribution(n.id, n.isSeedPreview, n.userId, n.author, n.authorFaculty, CREDIT_REWARDS.note);
    }
  }
  for (const m of meetups) {
    if (m.status === 'active') {
      addContribution(m.id, m.isSeedPreview, m.userId, m.creatorName, m.authorFaculty, CREDIT_REWARDS.meetup);
    }
  }
  for (const c of carpools) {
    if (c.status === 'active') {
      addContribution(c.id, c.isSeedPreview, c.userId, c.driverName, c.authorFaculty, CREDIT_REWARDS.carpool);
    }
  }
  for (const t of tutors) {
    if (t.status === 'active') {
      addContribution(t.id, t.isSeedPreview, t.userId, t.tutorName, t.authorFaculty, CREDIT_REWARDS.tutor);
    }
  }
  for (const r of reviews) {
    if (r.status === 'active') {
      addContribution(r.id, r.isSeedPreview, r.userId, r.author, r.authorFaculty, CREDIT_REWARDS.review);
    }
  }
  for (const h of housing) {
    if ((h.status === 'active' || h.status === 'approved') && h.authorRole !== 'business') {
      addContribution(h.id, h.isSeedPreview, h.userId, h.name, h.authorFaculty || h.faculty, CREDIT_REWARDS.housing);
    }
  }
  for (const s of spots) {
    if ((s.status === 'active' || s.status === 'approved') && s.authorRole !== 'business') {
      addContribution(s.id, s.isSeedPreview, s.userId, s.author, s.authorFaculty, CREDIT_REWARDS.spot);
    }
  }

  for (const student of rankingMap.values()) {
    if (student.isRealAccount && student.uid && !authoritativeUids.has(student.uid)) {
      student.credits = computedByUid.get(student.uid) || 0;
    }
  }

  const rankedStudents = Array.from(rankingMap.values()).sort((a, b) => {
    if (b.credits !== a.credits) return b.credits - a.credits;
    if (a.isRealAccount !== b.isRealAccount) return a.isRealAccount ? -1 : 1;
    return a.name.localeCompare(b.name, 'es');
  });

  const top3 = rankedStudents.slice(0, 3);
  const restCount = showAllRanking ? 10 : 6;
  const restRanking = rankedStudents.slice(3, restCount);
  const selfRankIndex = user ? rankedStudents.findIndex((s) => s.uid === user.uid) : -1;
  const selfRankEntry = selfRankIndex >= 0 ? rankedStudents[selfRankIndex] : null;
  const showPinnedSelfRow = selfRankEntry !== null && selfRankIndex >= restCount;

  const editingStudent = editingStudentKey
    ? rankedStudents.find((s) => s.key === editingStudentKey) || null
    : null;

  const computedPreviewCredits = (() => {
    if (!editingStudent) return 0;
    const base = editingStudent.credits;
    const amt = Math.max(0, Math.round(Number(editPointsValue) || 0));
    if (editPointsMode === 'add') return Math.min(100000, base + amt);
    if (editPointsMode === 'subtract') return Math.max(0, base - amt);
    return Math.min(100000, amt);
  })();

  const openPointsEditor = (studentKey: string) => {
    setEditingStudentKey(studentKey);
    setEditPointsMode('add');
    setEditPointsValue(15);
  };

  const handleSaveStudentPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || !isModerator) return;
    setSavingPoints(true);
    try {
      if (editingStudent.isRealAccount && editingStudent.uid) {
        const updated = await setUserCreditsDirect({
          targetUid: editingStudent.uid,
          nextCredits: computedPreviewCredits,
          fallbackProfile: {
            name: editingStudent.name,
            faculty: editingStudent.faculty,
          },
        });
        onNotify?.(
          `Puntos de ${editingStudent.name} actualizados a ${updated} pts`,
          'success'
        );
      }
      setEditingStudentKey(null);
    } catch {
      onNotify?.('No se pudieron actualizar los puntos del estudiante', 'error');
    } finally {
      setSavingPoints(false);
    }
  };

  const handleOpenDeepLink = (target: Omit<DeepLinkFocusTarget, 'nonce'>) => {
    if (onOpenTarget) onOpenTarget(target);
    else onNavigate(target.tab);
  };

  const makeCardKeyHandler =
    (target: Omit<DeepLinkFocusTarget, 'nonce'>) => (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleOpenDeepLink(target);
      }
    };

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (suggestionText.trim().length < 5) {
      onNotify?.('Escribe al menos 5 caracteres en tu sugerencia', 'error');
      return;
    }
    setSendingSuggestion(true);
    try {
      await createAnonymousSuggestion(suggestionText, Boolean(user));
      setSuggestionText('');
      setSuggestionSent(true);
      onNotify?.('Sugerencia anónima enviada correctamente', 'success');
      window.setTimeout(() => setSuggestionSent(false), 6000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar tu sugerencia';
      onNotify?.(msg, 'error');
    } finally {
      setSendingSuggestion(false);
    }
  };

  const handleOpenCollabModal = () => {
    setCollabSent(false);
    setCopiedEmail(false);
    setCollabModalOpen(true);
  };

  const handleSubmitCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (collabMessage.trim().length < 5) {
      onNotify?.('Cuéntanos un poco más sobre tu propuesta (mínimo 5 caracteres)', 'error');
      return;
    }
    setSendingCollab(true);
    try {
      await createCollaborationProposal({
        message: collabMessage,
        contact: collabContact,
        isAuthenticated: Boolean(user),
      });
      setCollabMessage('');
      setCollabContact('');
      setCollabSent(true);
      onNotify?.('¡Propuesta de colaboración enviada! Gracias por aportar', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar tu propuesta';
      onNotify?.(msg, 'error');
    } finally {
      setSendingCollab(false);
    }
  };

  const handleCopyCollabEmail = async () => {
    try {
      await navigator.clipboard.writeText('unilifealgeciras@gmail.com');
      setCopiedEmail(true);
      onNotify?.('Correo copiado al portapapeles', 'success');
      window.setTimeout(() => setCopiedEmail(false), 3000);
    } catch {
      onNotify?.('Copia manualmente: unilifealgeciras@gmail.com', 'info');
    }
  };

  // No-class notice banner logic (unchanged)
  const todayISO = getLocalTodayISODate();
  const manualTodayNotice =
    noClassNotices.find((n) => n.isActive && n.date === todayISO) || null;
  const autoTodayNotice = getNonTeachingDayForDate(todayISO, userProfile?.degree);
  const userCalendarGroup = resolveAcademicCalendarGroup(userProfile?.degree);

  const next3DaysSet = new Set([
    addDaysToISODate(todayISO, 1),
    addDaysToISODate(todayISO, 2),
    addDaysToISODate(todayISO, 3),
  ]);
  const upcomingManualNotice =
    noClassNotices
      .filter((n) => n.isActive && next3DaysSet.has(n.date))
      .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const upcomingAutoNotice = getUpcomingNonTeachingDay(todayISO, userProfile?.degree, 3);

  const upcomingNotice = (() => {
    if (manualTodayNotice || autoTodayNotice) return null;
    if (upcomingManualNotice && upcomingAutoNotice) {
      return upcomingManualNotice.date <= upcomingAutoNotice.date
        ? {
            date: upcomingManualNotice.date,
            reason: upcomingManualNotice.reason,
            scopeLabel: 'Aviso de moderación UCA',
          }
        : {
            date: upcomingAutoNotice.date,
            reason: upcomingAutoNotice.reason,
            scopeLabel: upcomingAutoNotice.scopeLabel,
          };
    }
    if (upcomingManualNotice) {
      return {
        date: upcomingManualNotice.date,
        reason: upcomingManualNotice.reason,
        scopeLabel: 'Aviso de moderación UCA',
      };
    }
    if (upcomingAutoNotice) {
      return {
        date: upcomingAutoNotice.date,
        reason: upcomingAutoNotice.reason,
        scopeLabel: upcomingAutoNotice.scopeLabel,
      };
    }
    return null;
  })();

  const hasTodayNoClass = Boolean(manualTodayNotice || autoTodayNotice);
  const primaryTodayReason = manualTodayNotice?.reason || autoTodayNotice?.reason || '';
  const formattedTodayNoticeDate = hasTodayNoClass
    ? new Date().toLocaleDateString('es-ES', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : '';

  return (
    <section aria-label="Inicio UniLife Algeciras" className="space-y-6 sm:space-y-8">
      {/* Discrete No-Class Banner */}
      {hasTodayNoClass ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarOff className="w-5 h-5 text-[var(--color-error)] shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
              Hoy no hay clases ·{' '}
              <span className="font-semibold text-[var(--color-error)]">{primaryTodayReason}</span>
            </p>
          </div>
          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-[999px] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-secondary)] capitalize shrink-0">
            {formattedTodayNoticeDate}
          </span>
        </div>
      ) : (
        upcomingNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-[12px] border px-4 py-2.5 flex items-center justify-between gap-3 ${
              isParty
                ? 'party-card-box'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarOff className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] truncate">
                <strong className="text-[var(--text-primary)]">
                  Próximo día sin clases ({formatShortSpanishDayMonth(upcomingNotice.date)}):
                </strong>{' '}
                {upcomingNotice.reason}
              </p>
            </div>
            <span className="hidden sm:inline-flex text-xs font-semibold text-[var(--text-secondary)] shrink-0">
              {userCalendarGroup ? userCalendarGroup.shortLabel : 'Calendario UCA'}
            </span>
          </div>
        )
      )}

      {/* Short, Crisp Hero — Same Layout in Study & Party, Party Uses Warm Party Gradient + Confetti */}
      <Card
        padding="lg"
        className={`relative overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
          isParty ? 'party-hero-box' : 'border-[var(--accent-border)]'
        }`}
      >
        {isParty ? (
          <PartyConfettiOverlay variant="hero" burstKey={decorationKey} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} isHero />
        )}

        <div className="relative z-10 space-y-2.5 max-w-2xl pt-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold">
            {isParty ? (
              <>
                <PartyPopper className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Modo Party · Quedadas, bares y entradas</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Modo Study · {studyFacultyLabel}</span>
              </>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
            {isParty
              ? 'Planes, fiestas y bares universitarios en Algeciras'
              : 'Tu vida universitaria en el Campus de Algeciras'}
          </h1>

          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            {isParty
              ? 'Quedadas de esta semana, previas, bares con descuentos UCA y entradas anticipadas en un solo lugar.'
              : 'Apuntes, pisos compartidos, trayectos diarios desde la comarca y avisos académicos del Campus Bahía de Algeciras.'}
          </p>

          {!user && (
            <p className="text-xs text-[var(--text-secondary)] pt-0.5">
              Acceso abierto de lectura.{' '}
              <button
                type="button"
                onClick={onOpenAuth}
                className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Entra con tu correo @alum.uca.es
              </button>{' '}
              para publicar, guardar favoritos y sumar puntos.
            </p>
          )}
        </div>

        {/* Single Primary CTA + Discrete Mode Switch */}
        <div className="relative z-10 flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
          <Button
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="w-5 h-5" aria-hidden="true" />}
            onClick={() => onNavigate(isParty ? 'quedadas' : 'academia')}
            className="w-full sm:w-auto"
          >
            {isParty ? 'Ver quedadas' : 'Explorar apuntes'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            leftIcon={
              isParty ? (
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Flame className="w-4 h-4" aria-hidden="true" />
              )
            }
            onClick={() => onChangeFocusMode(isParty ? 'study' : 'party')}
          >
            {isParty ? 'Cambiar a Modo Study' : 'Cambiar a Modo Party'}
          </Button>
        </div>
      </Card>

      {/* Live Polls */}
      <LivePollsFeed
        user={user}
        focusMode={focusMode}
        studyCardClass=""
        studyAccentText="text-[var(--accent)]"
        studyAccentBar="ds-btn-primary"
        studyAccentPill="bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]"
        onOpenAuth={onOpenAuth}
        onNotify={onNotify}
      />

      {/* Ranking UniLife with Top-3 Podium + Clean Aligned List */}
      <Card
        padding="lg"
        className={`relative overflow-hidden space-y-5 ${isParty ? 'party-card-box' : ''}`}
      >
        {isParty ? (
          <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={3} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={3} />
        )}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--text-primary)] inline-flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
                <span>Ranking UniLife</span>
              </h2>
              <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold">
                {isParty ? 'Fiesta & Campus' : 'Campus Algeciras'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Suma puntos aportando al campus: +25 apuntes · +20 quedadas, clases o coche · +15 reseñas o pisos · +10 guía.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selfRankEntry && (
              <span className="px-3 py-1.5 rounded-[999px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs font-extrabold text-[var(--text-primary)] tabular-nums">
                Tu puesto: #{selfRankIndex + 1} · {selfRankEntry.credits} pts
              </span>
            )}
            {isModerator && rankedStudents.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Pencil className="w-4 h-4" aria-hidden="true" />}
                onClick={() => openPointsEditor(rankedStudents[0].key)}
              >
                Gestionar puntos
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              onClick={() => (user ? onNavigate('perfil') : onOpenAuth())}
            >
              {user ? 'Mis puntos' : 'Sumar puntos'}
            </Button>
          </div>
        </div>

        {rankedStudents.length === 0 ? (
          <EmptyState
            compact
            icon={<Trophy className="w-6 h-6" />}
            title="El podio del campus te espera"
            description="Todavía no hay puntuaciones registradas. Publica el primer apunte o crea una quedada para inaugurar el ranking."
            actionLabel={user ? 'Crear una quedada' : 'Entrar y participar'}
            onAction={() => (user ? onNavigate('quedadas') : onOpenAuth())}
          />
        ) : (
          <div className="relative z-10 space-y-4">
            {/* Top 3 Visual Podium (2nd | 1st elevated | 3rd) */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 items-end pt-2">
              {[
                { entry: top3[1], place: 2 },
                { entry: top3[0], place: 1 },
                { entry: top3[2], place: 3 },
              ].map(({ entry, place }) => {
                if (!entry) {
                  return (
                    <div
                      key={`empty-podium-${place}`}
                      className="rounded-[12px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 text-center text-xs text-[var(--text-secondary)]"
                    >
                      #{place} libre
                    </div>
                  );
                }

                const isSelf = Boolean(user && entry.uid === user.uid);
                const isFirst = place === 1;
                const badgeStyle =
                  place === 1
                    ? 'bg-amber-500 text-white'
                    : place === 2
                    ? 'bg-slate-400 text-white'
                    : 'bg-amber-700 text-white';

                return (
                  <div
                    key={entry.key}
                    className={`relative rounded-[12px] border text-center flex flex-col items-center gap-2 transition-colors ${
                      isFirst
                        ? 'p-3.5 sm:p-5 border-[var(--accent)] bg-[var(--accent-soft)]'
                        : isParty
                        ? 'p-3 sm:p-4 border-amber-300/50 dark:border-amber-400/30 bg-[var(--bg-card)]/80'
                        : 'p-3 sm:p-4 border-[var(--border-subtle)] bg-[var(--bg-subtle)]'
                    } ${isSelf ? 'ring-2 ring-[var(--accent)]' : ''}`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[999px] text-xs font-extrabold ${badgeStyle}`}
                    >
                      {isFirst ? (
                        <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Medal className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>#{place}</span>
                    </span>

                    {(() => {
                      const av = resolveStudentAvatar(entry);
                      return (
                        <StudentRankingAvatar
                          name={entry.name}
                          characterId={av.charId}
                          reputationPoints={entry.credits}
                          goldenEdition={av.hasGold}
                          size={isFirst ? 'lg' : 'md'}
                          onClick={() =>
                            setInspectedRankAvatar({
                              studentName: entry.name,
                              faculty: entry.faculty,
                              reputationPoints: entry.credits,
                              characterId: av.charId,
                              avatarConfig: av.configSource,
                            })
                          }
                        />
                      );
                    })()}

                    <div className="w-full min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                        {entry.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate hidden sm:block">
                        {entry.faculty}
                      </p>
                    </div>

                    <p className="ds-stat text-lg sm:text-2xl text-[var(--accent)] tabular-nums leading-none">
                      {entry.credits}
                      <span className="text-xs font-sans font-bold text-[var(--text-secondary)] ml-1">
                        pts
                      </span>
                    </p>

                    {isModerator && (
                      <button
                        type="button"
                        onClick={() => openPointsEditor(entry.key)}
                        aria-label={`Editar puntos de ${entry.name}`}
                        className="absolute top-2 right-2 w-8 h-8 rounded-[999px] bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Clean Aligned List for Positions 4+ */}
            {restRanking.length > 0 && (
              <div
                className={`divide-y divide-[var(--border-subtle)] rounded-[12px] border overflow-hidden ${
                  isParty
                    ? 'border-amber-300/45 dark:border-amber-400/25 bg-[var(--bg-card)]/85'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                }`}
              >
                {restRanking.map((student, idx) => {
                  const rankPos = idx + 4;
                  const isSelf = Boolean(user && student.uid === user.uid);
                  const activityRank = getActivityRankInfo(student.credits);

                  return (
                    <div
                      key={student.key}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                        isSelf ? 'bg-[var(--accent-soft)]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-center text-xs font-extrabold text-[var(--text-secondary)] tabular-nums shrink-0">
                          #{rankPos}
                        </span>
                        {(() => {
                          const av = resolveStudentAvatar(student);
                          return (
                            <StudentRankingAvatar
                              name={student.name}
                              characterId={av.charId}
                              reputationPoints={student.credits}
                              goldenEdition={av.hasGold}
                              size="sm"
                              onClick={() =>
                                setInspectedRankAvatar({
                                  studentName: student.name,
                                  faculty: student.faculty,
                                  reputationPoints: student.credits,
                                  characterId: av.charId,
                                  avatarConfig: av.configSource,
                                })
                              }
                            />
                          );
                        })()}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {student.name}
                            </span>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold">
                                Tú
                              </span>
                            )}
                            <FacultyBadge faculty={student.faculty} compact />
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            {activityRank.title}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="ds-stat text-base text-[var(--text-primary)] tabular-nums">
                          {student.credits}{' '}
                          <span className="text-xs font-sans font-semibold text-[var(--text-secondary)]">
                            pts
                          </span>
                        </span>
                        {isModerator && (
                          <button
                            type="button"
                            onClick={() => openPointsEditor(student.key)}
                            aria-label={`Editar puntos de ${student.name}`}
                            className="min-w-[36px] min-h-[36px] rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pinned Self Row if outside visible range */}
            {showPinnedSelfRow && selfRankEntry && (
              <div className="rounded-[12px] border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 text-center text-xs font-extrabold text-[var(--accent)] tabular-nums">
                    #{selfRankIndex + 1}
                  </span>
                  {(() => {
                    const av = resolveStudentAvatar(selfRankEntry);
                    return (
                      <StudentRankingAvatar
                        name={selfRankEntry.name}
                        characterId={av.charId}
                        reputationPoints={selfRankEntry.credits}
                        goldenEdition={av.hasGold}
                        size="sm"
                        onClick={() =>
                          setInspectedRankAvatar({
                            studentName: selfRankEntry.name,
                            faculty: selfRankEntry.faculty,
                            reputationPoints: selfRankEntry.credits,
                            characterId: av.charId,
                            avatarConfig: av.configSource,
                          })
                        }
                      />
                    );
                  })()}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {selfRankEntry.name} · Tu posición
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {getActivityRankInfo(selfRankEntry.credits).title}
                    </p>
                  </div>
                </div>
                <span className="ds-stat text-base text-[var(--accent)] tabular-nums shrink-0">
                  {selfRankEntry.credits} pts
                </span>
              </div>
            )}

            {rankedStudents.length > 6 && (
              <div className="flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllRanking((prev) => !prev)}
                >
                  {showAllRanking
                    ? 'Ver menos'
                    : `Ver Top ${Math.min(10, rankedStudents.length)} completo`}
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {inspectedRankAvatar && (
        <Avatar3DViewerModal
          isOpen={Boolean(inspectedRankAvatar)}
          onClose={() => setInspectedRankAvatar(null)}
          studentName={inspectedRankAvatar.studentName}
          faculty={inspectedRankAvatar.faculty}
          reputationPoints={inspectedRankAvatar.reputationPoints}
          characterId={inspectedRankAvatar.characterId}
          avatarConfig={inspectedRankAvatar.avatarConfig}
        />
      )}

      {/* Degree Personalization Hint */}
      {user && !hasSelectedDegree && (
        <Card
          padding="md"
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isParty ? 'party-card-box' : 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--bg-card)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Personaliza tus apuntes y exámenes por carrera
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Indica tu grado en Mi Perfil para ver solo los avisos y apuntes de tus asignaturas.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            onClick={() => onNavigate('perfil')}
            className="self-start sm:self-auto shrink-0"
          >
            Elegir carrera
          </Button>
        </Card>
      )}

      {/* Academic Notifications & Exam Dates */}
      <div className="space-y-3">
        <SectionHeader
          icon={<Bell className="w-5 h-5" />}
          title="Avisos académicos y exámenes"
          subtitle={
            hasSelectedDegree
              ? `Convocatorias y entregas de ${userDegree}.`
              : 'Fechas clave y avisos compartidos por estudiantes del campus.'
          }
          actionLabel={user && !hasSelectedDegree ? 'Elegir carrera' : 'Ver todo'}
          onAction={() => onNavigate(user && !hasSelectedDegree ? 'perfil' : 'academia')}
        />

        {user && !hasSelectedDegree ? (
          <EmptyState
            compact
            className={isParty ? 'party-card-box' : ''}
            background={
              isParty ? <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={1} /> : undefined
            }
            icon={<Bell className="w-5 h-5" />}
            title="Activa tus avisos por titulación"
            description="Selecciona tu carrera en Mi Perfil para filtrar automáticamente los exámenes y entregas de tu grado."
            actionLabel="Configurar en Mi Perfil"
            onAction={() => onNavigate('perfil')}
          />
        ) : filteredAlerts.length === 0 ? (
          <EmptyState
            compact
            className={isParty ? 'party-card-box' : ''}
            background={
              isParty ? <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={1} /> : undefined
            }
            icon={<Calendar className="w-5 h-5" />}
            title="Sin avisos pendientes ahora mismo"
            description="Aquí aparecerán las fechas de exámenes y avisos académicos de tu carrera."
            actionLabel="Ir a Academia"
            onAction={() => onNavigate('academia')}
          />
        ) : (
          <div className="ds-snap-row md:grid md:grid-cols-2 md:gap-4 md:overflow-visible">
            {filteredAlerts.map((alert, idx) => {
              const resolvedDegrees = resolveItemDegrees(alert.degrees, subjects, alert.subjectId);
              const degreeChip = hasSelectedDegree
                ? formatDegreeShortLabel(userDegree)
                : resolvedDegrees[0]
                ? formatDegreeShortLabel(resolvedDegrees[0])
                : '';
              const subjectLabel =
                alert.subjectName ||
                (alert.subjectId ? findSubjectName(alert.subjectId) : 'Asignatura UCA');
              const handleAlertClick = () => {
                if (alert.subjectId) {
                  handleOpenDeepLink({
                    tab: 'academia',
                    kind: 'subject',
                    id: alert.subjectId,
                    subjectId: alert.subjectId,
                  });
                } else {
                  onNavigate('academia');
                }
              };

              return (
                <Card
                  as="article"
                  key={alert.id}
                  interactive
                  role="button"
                  tabIndex={0}
                  onClick={handleAlertClick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleAlertClick();
                    }
                  }}
                  className={`relative overflow-hidden w-[82vw] max-w-[320px] md:w-auto md:max-w-none space-y-2 ${
                    isParty ? 'party-card-box' : ''
                  }`}
                >
                  {isParty ? (
                    <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={idx + 1} />
                  ) : (
                    <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={idx + 1} />
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-[999px] text-xs font-bold ${
                          alert.type === 'examen'
                            ? 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                            : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        }`}
                      >
                        {alert.type === 'examen' ? 'Examen' : 'Aviso'}
                      </span>
                      {degreeChip && (
                        <span className="px-2 py-0.5 rounded-[999px] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                          {degreeChip}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1 tabular-nums shrink-0">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatShortAlertDate(alert.date)}
                    </span>
                  </div>

                  <h3 className="relative z-10 font-bold text-sm sm:text-base text-[var(--text-primary)] leading-snug">
                    {alert.title}
                  </h3>
                  <p className="relative z-10 text-xs font-semibold text-[var(--text-secondary)]">
                    {subjectLabel} · {alert.authorName}
                  </p>
                  <p className="relative z-10 text-xs text-[var(--text-secondary)] line-clamp-2">
                    {alert.description}
                  </p>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* MODE-SPECIFIC SECTIONS (Same clean card + snap carousel structure) */}
      {focusMode === 'study' ? (
        <div className="space-y-8">
          {/* Apuntes recientes */}
          <div className="space-y-3">
            <SectionHeader
              icon={<BookOpen className="w-5 h-5" />}
              title="Apuntes recientes"
              subtitle="Resúmenes y exámenes resueltos subidos por estudiantes."
              actionLabel="Ver todo"
              onAction={() => onNavigate('academia')}
            />

            {user && !hasSelectedDegree ? (
              <EmptyState
                compact
                icon={<BookOpen className="w-5 h-5" />}
                title="Filtra los apuntes de tu carrera"
                description="Selecciona tu grado en Mi Perfil para ver aquí los apuntes recientes de tus asignaturas."
                actionLabel="Elegir carrera"
                onAction={() => onNavigate('perfil')}
              />
            ) : activeNotes.length === 0 ? (
              <EmptyState
                compact
                icon={<BookOpen className="w-5 h-5" />}
                title="Aún no hay apuntes publicados"
                description="Sube el primer resumen o examen resuelto de tu grado y gana +25 pts UniLife."
                actionLabel="Subir apuntes"
                onAction={() => onNavigate('academia')}
              />
            ) : (
              <div className="ds-snap-row md:grid md:grid-cols-2 md:gap-4 md:overflow-visible">
                {activeNotes.map((note, idx) => {
                  const favKey = `notes:${note.id}`;
                  const isFav = favorites.includes(favKey);
                  const noteDegrees = resolveItemDegrees(note.degrees, subjects, note.subjectId);
                  const noteDegreeChip = hasSelectedDegree
                    ? formatDegreeShortLabel(userDegree)
                    : noteDegrees[0]
                    ? formatDegreeShortLabel(noteDegrees[0])
                    : '';
                  const target = {
                    tab: 'academia' as const,
                    kind: 'note' as const,
                    id: note.id,
                    subjectId: note.subjectId,
                  };
                  return (
                    <Card
                      as="article"
                      key={note.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className="relative overflow-hidden w-[82vw] max-w-[320px] md:w-auto md:max-w-none flex items-start justify-between gap-3"
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={idx + 4} />
                      <div className="relative z-10 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold">
                            {note.type}
                          </span>
                          {noteDegreeChip && (
                            <span className="px-2 py-0.5 rounded-[999px] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                              {noteDegreeChip}
                            </span>
                          )}
                          <FacultyBadge faculty={note.authorFaculty} compact />
                        </div>
                        <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
                          {note.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {findSubjectName(note.subjectId)} · Por {note.author}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(favKey);
                        }}
                        aria-label="Guardar apunte en favoritos"
                        className={`relative z-10 min-w-[40px] min-h-[40px] -mr-2 rounded-[999px] flex items-center justify-center shrink-0 cursor-pointer ${
                          isFav ? 'text-[#BE123C]' : 'text-[var(--text-secondary)] hover:text-[#BE123C]'
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Termómetro y grupos de estudio */}
          <div className="space-y-3">
            <SectionHeader
              icon={<GraduationCap className="w-5 h-5" />}
              title="Termómetro y grupos de estudio"
              subtitle="Opiniones reales sobre asignaturas y planes de biblioteca."
              actionLabel="Ver todo"
              onAction={() => onNavigate('academia')}
            />

            {activeReviews.length === 0 && studyMeetups.length === 0 ? (
              <EmptyState
                compact
                icon={<GraduationCap className="w-5 h-5" />}
                title="Todavía no hay reseñas ni grupos de estudio"
                description="Comparte cómo fue un examen o crea un grupo de estudio para preparar la próxima convocatoria."
                actionLabel="Explorar Academia"
                onAction={() => onNavigate('academia')}
              />
            ) : (
              <div className="ds-snap-row md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
                {activeReviews.map((rev, idx) => {
                  const att = rev.attendanceImportance ?? 3;
                  const req = rev.notesRequired ?? 4;
                  const target = {
                    tab: 'academia' as const,
                    kind: 'review' as const,
                    id: rev.id,
                    subjectId: rev.subjectId,
                  };
                  return (
                    <Card
                      as="article"
                      key={rev.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className="relative overflow-hidden w-[82vw] max-w-[320px] md:w-auto md:max-w-none space-y-3"
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={idx + 6} />
                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[var(--accent)] truncate block">
                            {findSubjectName(rev.subjectId)}
                          </span>
                          <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
                            {rev.professor}
                          </h3>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] text-xs font-extrabold tabular-nums shrink-0">
                          {rev.passRate}%
                        </span>
                      </div>

                      <div className="relative z-10 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <span className="text-[var(--text-secondary)] block mb-1">
                            Dific. {rev.difficulty}/5
                          </span>
                          <div className="h-1.5 rounded-[999px] bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full bg-[#BE123C] rounded-[999px]"
                              style={{ width: `${(rev.difficulty / 5) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <span className="text-[var(--text-secondary)] block mb-1">
                            Asist. {att}/5
                          </span>
                          <div className="h-1.5 rounded-[999px] bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full bg-amber-500 rounded-[999px]"
                              style={{ width: `${(att / 5) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <span className="text-[var(--text-secondary)] block mb-1">
                            Apunt. {req}/5
                          </span>
                          <div className="h-1.5 rounded-[999px] bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full ds-btn-primary rounded-[999px]"
                              style={{ width: `${(req / 5) * 100}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}

                {studyMeetups.map((m, idx) => {
                  const target = {
                    tab: 'quedadas' as const,
                    kind: 'meetup' as const,
                    id: m.id,
                  };
                  const { takenSpots, maxSpots, remainingSpots, isFull } = getMeetupSpotsMeta(
                    m,
                    meetupAttendeesMap,
                    user?.uid
                  );
                  return (
                    <Card
                      as="article"
                      key={m.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className="relative overflow-hidden w-[82vw] max-w-[320px] md:w-auto md:max-w-none flex flex-col justify-between gap-2.5"
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={idx + 7} />
                      <div className="relative z-10 space-y-1">
                        <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold inline-block">
                          Grupo de estudio
                        </span>
                        <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
                          {m.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {m.datetime} · {m.location}
                        </p>
                      </div>
                      <div className="relative z-10 flex items-center justify-between text-xs font-bold pt-2 border-t border-[var(--border-subtle)]">
                        <span
                          className={`tabular-nums ${
                            isFull ? 'text-[var(--color-error)]' : 'text-[var(--color-success)]'
                          }`}
                        >
                          {isFull ? 'Completo' : `${remainingSpots} plazas libres`} ({takenSpots}/{maxSpots})
                        </span>
                        <span className="text-[var(--accent)]">Ver plan →</span>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pisos destacados */}
          <div className="space-y-3">
            <SectionHeader
              icon={<Home className="w-5 h-5" />}
              title="Pisos y compañeros en Algeciras"
              subtitle="Habitaciones disponibles y estudiantes buscando piso por zona."
              actionLabel="Ver todo"
              onAction={() => onNavigate('pisos')}
            />

            {activeHousing.length === 0 ? (
              <EmptyState
                compact
                icon={<Home className="w-5 h-5" />}
                title="Aún no hay anuncios de pisos"
                description="Publica tu perfil buscando piso o anuncia una habitación disponible cerca del campus."
                actionLabel="Ir a Pisos"
                onAction={() => onNavigate('pisos')}
              />
            ) : (
              <div className="ds-snap-row md:grid md:grid-cols-3 lg:grid-cols-4 md:gap-4 md:overflow-visible">
                {activeHousing.map((item, idx) => {
                  const favKey = `housing:${item.id}`;
                  const isFav = favorites.includes(favKey);
                  const target = {
                    tab: 'pisos' as const,
                    kind: 'housing' as const,
                    id: item.id,
                  };
                  return (
                    <Card
                      as="article"
                      key={item.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className="relative overflow-hidden w-[82vw] max-w-[300px] md:w-auto md:max-w-none space-y-2.5"
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={idx + 10} />
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] text-xs font-bold">
                          {item.type === 'seeking' ? 'Busca piso' : 'Habitación libre'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(favKey);
                          }}
                          aria-label="Guardar piso en favoritos"
                          className={`min-w-[36px] min-h-[36px] -mr-2 rounded-[999px] flex items-center justify-center cursor-pointer ${
                            isFav ? 'text-[#BE123C]' : 'text-[var(--text-secondary)] hover:text-[#BE123C]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                      </div>
                      <h3 className="relative z-10 font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
                        {item.title || `${item.name}, ${item.age} años`}
                      </h3>
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                          {item.barrio}
                        </span>
                        <span className="ds-stat text-base text-[var(--accent)] tabular-nums shrink-0">
                          {item.budget}€/mes
                        </span>
                      </div>
                      <p className="relative z-10 text-xs text-[var(--text-secondary)] line-clamp-2">{item.bio}</p>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Fiestas preview in Study Mode if any */}
          {publishedFiestas.length > 0 && (
            <div className="space-y-3">
              <SectionHeader
                icon={<Ticket className="w-5 h-5" />}
                title="Próximas fiestas universitarias"
                subtitle="Cartelera oficial del campus y entradas directas."
                actionLabel="Modo Party"
                onAction={() => onChangeFocusMode('party')}
              />
              <div className="ds-snap-row md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4 md:overflow-visible">
                {publishedFiestas.map((fiesta) => {
                  const safeHref = getSafeExternalHref(fiesta.ticketUrl);
                  const rawPts = fiesta.puntosEntrada;
                  const pts =
                    typeof rawPts === 'number' && Number.isFinite(rawPts)
                      ? Math.max(0, Math.round(rawPts))
                      : 50;
                  return (
                    <Card
                      as="article"
                      key={`study-${fiesta.id}`}
                      padding="none"
                      className="w-[84vw] max-w-[330px] md:w-auto md:max-w-none overflow-hidden flex flex-col justify-between"
                    >
                      <div className="aspect-[4/3] w-full bg-slate-900 overflow-hidden">
                        {fiesta.imagenUrl ? (
                          <img
                            src={fiesta.imagenUrl}
                            alt={fiesta.titulo}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent)]">
                            <PartyPopper className="w-10 h-10" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[var(--accent)] inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{fiesta.discoteca}</span>
                            </span>
                            <span className="text-[var(--text-secondary)] tabular-nums shrink-0">
                              {formatFiestaDate(fiesta.fecha)}
                            </span>
                          </div>
                          <h3 className="font-display font-extrabold text-base text-[var(--text-primary)] leading-snug">
                            {fiesta.titulo}
                          </h3>
                          {pts > 0 && (
                            <p className="text-xs font-bold text-[var(--color-success)] tabular-nums">
                              +{pts} pts UniLife al confirmar compra de entrada
                            </p>
                          )}
                        </div>

                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => void trackFiestaTicketClick(fiesta.id)}
                            className="min-h-[44px] w-full px-4 rounded-[12px] ds-btn-primary text-white text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150"
                          >
                            <Ticket className="w-4 h-4" aria-hidden="true" />
                            <span>Comprar entradas</span>
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          </a>
                        )}

                        <FiestaCommentsPanel
                          fiestaId={fiesta.id}
                          fiestaTitle={fiesta.titulo}
                          user={user}
                          userProfile={userProfile}
                          userAvatarConfig={userAvatarConfig}
                          avatarsByUid={avatarsByUid}
                          isModerator={isModerator}
                          onOpenAuth={onOpenAuth}
                          onNotify={onNotify}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* MODE: PARTY (Same layout & components, Party accent via [data-mode="party"]) */
        <div className="space-y-8">
          {/* Fiestas Universitarias & Nightlife Events */}
          <div className="space-y-3">
            <SectionHeader
              icon={<Ticket className="w-5 h-5" />}
              title="Fiestas universitarias y entradas"
              subtitle="Eventos oficiales y discotecas de Algeciras y el Campo de Gibraltar."
            />

            {publishedFiestas.length === 0 && visibleNightlifeEvents.length === 0 ? (
              <EmptyState
                compact
                className="party-card-box"
                background={<PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={2} />}
                icon={<PartyPopper className="w-6 h-6" />}
                title="Sin fiestas publicadas ahora mismo"
                description="Cuando se anuncien nuevas fiestas o eventos con entradas aparecerán aquí al instante."
                actionLabel="Ver quedadas y previas"
                onAction={() => onNavigate('quedadas')}
              />
            ) : (
              <div className="ds-snap-row md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4 md:overflow-visible">
                {publishedFiestas.map((fiesta) => {
                  const safeHref = getSafeExternalHref(fiesta.ticketUrl);
                  const rawPts = fiesta.puntosEntrada;
                  const pts =
                    typeof rawPts === 'number' && Number.isFinite(rawPts)
                      ? Math.max(0, Math.round(rawPts))
                      : 50;
                  return (
                    <Card
                      as="article"
                      key={fiesta.id}
                      padding="none"
                      className="party-card-box w-[84vw] max-w-[330px] md:w-auto md:max-w-none overflow-hidden flex flex-col justify-between"
                    >
                      <div className="relative aspect-[4/3] w-full bg-slate-900 overflow-hidden">
                        {fiesta.imagenUrl ? (
                          <img
                            src={fiesta.imagenUrl}
                            alt={fiesta.titulo}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent)]">
                            <PartyPopper className="w-10 h-10" aria-hidden="true" />
                          </div>
                        )}
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[999px] bg-slate-950/80 text-white text-xs font-bold">
                          Fiesta Oficial
                        </span>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                            <span className="text-[var(--accent)] inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{fiesta.discoteca}</span>
                            </span>
                            <span className="text-[var(--text-secondary)] tabular-nums shrink-0">
                              {formatFiestaDate(fiesta.fecha)}
                            </span>
                          </div>
                          <h3 className="font-display font-extrabold text-lg text-[var(--text-primary)] leading-snug">
                            {fiesta.titulo}
                          </h3>
                          {pts > 0 && (
                            <p className="text-xs font-bold text-[var(--color-success)] tabular-nums">
                              +{pts} pts UniLife al confirmar compra de entrada
                            </p>
                          )}
                        </div>

                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => void trackFiestaTicketClick(fiesta.id)}
                            className="min-h-[44px] w-full px-4 rounded-[12px] ds-btn-primary text-white text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150"
                          >
                            <Ticket className="w-4 h-4" aria-hidden="true" />
                            <span>Comprar entradas</span>
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          </a>
                        )}

                        <FiestaCommentsPanel
                          fiestaId={fiesta.id}
                          fiestaTitle={fiesta.titulo}
                          user={user}
                          userProfile={userProfile}
                          userAvatarConfig={userAvatarConfig}
                          avatarsByUid={avatarsByUid}
                          isModerator={isModerator}
                          isPartyStyle
                          onOpenAuth={onOpenAuth}
                          onNotify={onNotify}
                        />
                      </div>
                    </Card>
                  );
                })}

                {visibleNightlifeEvents.map((ev) => {
                  const safeHref = getSafeExternalHref(ev.ticketUrl || '');
                  return (
                    <Card
                      as="article"
                      key={ev.id}
                      padding="none"
                      className="party-card-box w-[84vw] max-w-[330px] md:w-auto md:max-w-none overflow-hidden flex flex-col justify-between"
                    >
                      {ev.imageUrl && (
                        <div className="relative aspect-[4/3] w-full bg-slate-900 overflow-hidden">
                          <img
                            src={ev.imageUrl}
                            alt={ev.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          {ev.statusTag && (
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[999px] bg-slate-950/80 text-white text-xs font-bold">
                              {ev.statusTag}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                            <span className="text-[var(--accent)] inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{ev.venue}</span>
                            </span>
                            <span className="text-[var(--text-secondary)] tabular-nums shrink-0">
                              {ev.dateLabel}
                            </span>
                          </div>
                          <h3 className="font-display font-extrabold text-lg text-[var(--text-primary)] leading-snug">
                            {ev.title}
                          </h3>
                          {ev.description && (
                            <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                              {ev.description}
                            </p>
                          )}
                        </div>

                        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-[var(--text-secondary)] truncate">
                              {ev.zone || 'Algeciras'}
                            </span>
                            <span className="ds-stat text-base text-[var(--text-primary)] shrink-0">
                              {ev.priceLabel}
                            </span>
                          </div>
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] w-full px-4 rounded-[12px] ds-btn-primary text-white text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150"
                            >
                              <Ticket className="w-4 h-4" aria-hidden="true" />
                              <span>Comprar entradas</span>
                              <ExternalLink className="w-4 h-4" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quedadas y previas */}
          <div className="space-y-3">
            <SectionHeader
              icon={<Users className="w-5 h-5" />}
              title="Quedadas y previas"
              subtitle="Planes abiertos para conocer gente del campus esta semana."
              actionLabel="Ver todo"
              onAction={() => onNavigate('quedadas')}
            />
            {partyMeetups.length === 0 ? (
              <EmptyState
                compact
                className="party-card-box"
                background={<PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={4} />}
                icon={<Users className="w-5 h-5" />}
                title="Todavía no hay quedadas activas"
                description="Propón un plan de tardeo, deporte o escapada y apúntate con otros estudiantes."
                actionLabel="Crear plan"
                onAction={() => onNavigate('quedadas')}
              />
            ) : (
              <div className="ds-snap-row md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4 md:overflow-visible">
                {partyMeetups.map((m, idx) => {
                  const target = {
                    tab: 'quedadas' as const,
                    kind: 'meetup' as const,
                    id: m.id,
                  };
                  const { takenSpots, maxSpots, remainingSpots, isFull } = getMeetupSpotsMeta(
                    m,
                    meetupAttendeesMap,
                    user?.uid
                  );
                  return (
                    <Card
                      as="article"
                      key={m.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className="relative overflow-hidden party-card-box w-[82vw] max-w-[320px] md:w-auto md:max-w-none space-y-2"
                    >
                      <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={idx + 2} />
                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)]">
                          {m.category}
                        </span>
                        <span
                          className={`tabular-nums ${
                            isFull ? 'text-[var(--color-error)]' : 'text-[var(--color-success)]'
                          }`}
                        >
                          {isFull ? 'Completo' : `${remainingSpots} libres`} ({takenSpots}/{maxSpots})
                        </span>
                      </div>
                      <h3 className="relative z-10 font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] leading-snug">
                        {m.title}
                      </h3>
                      <p className="relative z-10 text-xs font-semibold text-[var(--text-secondary)]">
                        {m.datetime} · {m.location}
                      </p>
                      <div className="relative z-10">
                        <FacultyBadge faculty={m.authorFaculty} compact />
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bares y zona de copas */}
          <div className="space-y-3">
            <SectionHeader
              icon={<MapPin className="w-5 h-5" />}
              title="Bares y zona de copas"
              subtitle="Sitios recomendados con tapas baratas y ofertas UCA."
              actionLabel="Ver todo"
              onAction={() => onNavigate('guia')}
            />
            {partySpots.length === 0 ? (
              <EmptyState
                compact
                className="party-card-box"
                background={<PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={5} />}
                icon={<MapPin className="w-5 h-5" />}
                title="Aún no hay bares destacados"
                description="Recomienda tu bar o terraza favorita cerca del campus."
                actionLabel="Abrir guía"
                onAction={() => onNavigate('guia')}
              />
            ) : (
              <div className="ds-snap-row md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4 md:overflow-visible">
                {partySpots.map((spot, idx) => {
                  const target = {
                    tab: 'guia' as const,
                    kind: 'spot' as const,
                    id: spot.id,
                  };
                  return (
                    <Card
                      as="article"
                      key={spot.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className="relative overflow-hidden party-card-box w-[82vw] max-w-[320px] md:w-auto md:max-w-none space-y-2"
                    >
                      <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={idx + 5} />
                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="px-2.5 py-0.5 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] truncate">
                          {spot.badge}
                        </span>
                        <span className="font-mono text-[var(--text-primary)] shrink-0">
                          {spot.price}
                        </span>
                      </div>
                      <h3 className="relative z-10 font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] truncate">
                        {spot.name}
                      </h3>
                      <p className="relative z-10 text-xs text-[var(--text-secondary)] line-clamp-2">
                        {spot.barrio} · {spot.description}
                      </p>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily Comarca Carpools */}
      <div className="space-y-3">
        <SectionHeader
          icon={<Car className="w-5 h-5" />}
          title="Coche compartido desde la Comarca"
          subtitle="Trayectos diarios desde La Línea, Los Barrios, San Roque y Tarifa."
          actionLabel="Ver todo"
          onAction={() => onNavigate('trayectos')}
        />

        {activeCarpools.length === 0 ? (
          <EmptyState
            compact
            className={isParty ? 'party-card-box' : ''}
            background={
              isParty ? <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={12} /> : undefined
            }
            icon={<Car className="w-5 h-5" />}
            title="Aún no hay trayectos publicados"
            description="¿Vienes en coche al campus? Publica tus plazas libres y comparte gasolina."
            actionLabel="Publicar trayecto"
            onAction={() => onNavigate('trayectos')}
          />
        ) : (
          <div className="ds-snap-row md:grid md:grid-cols-2 md:gap-4 md:overflow-visible">
            {activeCarpools.map((ride, idx) => {
              const target = {
                tab: 'trayectos' as const,
                kind: 'carpool' as const,
                id: ride.id,
              };
              const { availableSeats, totalSeats, takenSeats, isFull } = getCarpoolSpotsMeta(
                ride,
                carpoolPassengersMap,
                user?.uid
              );
              return (
                <Card
                  as="article"
                  key={ride.id}
                  interactive
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenDeepLink(target)}
                  onKeyDown={makeCardKeyHandler(target)}
                  className={`relative overflow-hidden w-[84vw] max-w-[330px] md:w-auto md:max-w-none flex items-center justify-between gap-3 ${
                    isParty ? 'party-card-box' : ''
                  }`}
                >
                  {isParty ? (
                    <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={idx + 12} />
                  ) : (
                    <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={idx + 12} />
                  )}
                  <div className="relative z-10 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {ride.origin} → {ride.destination}
                      </span>
                      <FacultyBadge faculty={ride.authorFaculty} compact />
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Ida {ride.departureTime} · Vuelta {ride.returnTime} · {ride.daysSummary}
                    </p>
                  </div>
                  <div className="relative z-10 text-right shrink-0">
                    <span
                      className={`block text-xs font-extrabold tabular-nums ${
                        isFull ? 'text-[var(--color-error)]' : 'text-[var(--color-success)]'
                      }`}
                    >
                      {isFull ? 'Completo' : `${availableSeats} libres`}
                    </span>
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                      {takenSeats}/{totalSeats} · {ride.fuelContribution}€
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Anonymous Suggestion Box */}
      <Card
        padding="lg"
        className={`relative overflow-hidden space-y-4 ${isParty ? 'party-card-box' : ''}`}
      >
        {isParty ? (
          <PartyConfettiOverlay variant="card" burstKey={decorationKey} seed={15} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={decorationKey} seed={15} />
        )}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="font-display font-extrabold text-lg sm:text-xl text-[var(--text-primary)] inline-flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
              <span>Buzón de sugerencias anónimo</span>
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Ayúdanos a mejorar UniLife Algeciras con ideas o mejoras para el campus.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] text-xs font-bold shrink-0 self-start sm:self-auto">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>100% anónimo</span>
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmitSuggestion(e)} className="relative z-10 space-y-3">
          <TextareaField
            label="Tu sugerencia"
            rows={3}
            minLength={5}
            maxLength={800}
            value={suggestionText}
            onChange={(e) => {
              setSuggestionText(e.target.value);
              if (suggestionSent) setSuggestionSent(false);
            }}
            placeholder="¿Qué mejorarías de UniLife Algeciras o qué te gustaría ver en el campus?"
            helperText={`No guardamos tu nombre, correo ni identificador (${suggestionText.length}/800).`}
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              loading={sendingSuggestion}
              loadingLabel="Enviando..."
              disabled={suggestionText.trim().length < 5}
              leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Enviar sugerencia
            </Button>
          </div>
        </form>

        {suggestionSent && (
          <div
            role="status"
            className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-success)] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              ¡Gracias por tu aporte! Tu sugerencia anónima se ha enviado al equipo de moderación.
            </span>
          </div>
        )}
      </Card>

      {/* Collaboration CTA & Social Strip */}
      <div className="flex flex-col items-center gap-4 pt-1">
        <Button
          variant="secondary"
          leftIcon={<Handshake className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />}
          rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          onClick={handleOpenCollabModal}
          className="w-full sm:w-auto"
        >
          ¿Tienes algo que aportar? Colabora con nosotros
        </Button>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <a
            href="https://www.instagram.com/unilife.algeciras?bqrl=NHc3dXliYjZxcDdm"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram de UniLife Algeciras"
            className="min-h-[44px] px-4 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors"
          >
            <Instagram className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <span>Instagram</span>
          </a>
          <a
            href="https://www.tiktok.com/@unilife.algeciras"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="TikTok de UniLife Algeciras"
            className="min-h-[44px] px-4 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="w-4 h-4">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 3.14 15.7a6.34 6.34 0 0 0 10.82 4.48 6.27 6.27 0 0 0 1.86-4.48V8.69a8.26 8.26 0 0 0 4.84 1.56V6.81a4.85 4.85 0 0 1-1.07-.12Z" />
            </svg>
            <span>TikTok</span>
          </a>
        </div>
      </div>

      {/* Collaboration Modal */}
      <Modal
        isOpen={collabModalOpen}
        onClose={() => !sendingCollab && setCollabModalOpen(false)}
        title="Colabora con UniLife Algeciras"
        maxWidthClass="max-w-lg"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            ¿Eres estudiante, delegado de curso, organizador de eventos o gestionas un local en
            Algeciras? Cuéntanos tu propuesta para hacer crecer la comunidad juntos.
          </p>

          {collabSent && (
            <div
              role="status"
              className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-soft)] px-3.5 py-3 text-xs font-semibold text-[var(--color-success)] flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>¡Propuesta recibida! El equipo de UniLife la revisará cuanto antes.</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitCollab(e)} className="space-y-3">
            <TextareaField
              label="Tu propuesta de colaboración"
              required
              rows={4}
              minLength={5}
              maxLength={1000}
              value={collabMessage}
              onChange={(e) => {
                setCollabMessage(e.target.value);
                if (collabSent) setCollabSent(false);
              }}
              placeholder="Cuéntanos brevemente qué ofreces o cómo te gustaría colaborar..."
              helperText={`${collabMessage.length}/1000 caracteres`}
            />

            <InputField
              label="Contacto opcional (Instagram o correo)"
              maxLength={120}
              value={collabContact}
              onChange={(e) => setCollabContact(e.target.value)}
              placeholder="Ej. @tu_instagram o correo@alum.uca.es"
            />

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                disabled={sendingCollab}
                onClick={() => setCollabModalOpen(false)}
              >
                Cerrar
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={sendingCollab}
                loadingLabel="Enviando..."
                disabled={collabMessage.trim().length < 5}
                leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
              >
                Enviar propuesta
              </Button>
            </div>
          </form>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              También puedes escribirnos directamente:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 flex items-center justify-between gap-2 min-w-0">
                <a
                  href="mailto:unilifealgeciras@gmail.com"
                  className="flex items-center gap-2 min-w-0"
                >
                  <Mail className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    unilifealgeciras@gmail.com
                  </span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyCollabEmail()}
                  aria-label="Copiar correo electrónico"
                  className="min-h-[36px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedEmail ? (
                    <Check className="w-3.5 h-3.5 text-[var(--color-success)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <a
                href="https://www.instagram.com/unilife.algeciras/"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card)] p-3 flex items-center justify-between gap-2 min-w-0 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Instagram className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    @unilife.algeciras
                  </span>
                </span>
                <ExternalLink className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </Modal>

      {/* Moderator Ranking Points Editor Modal */}
      {isModerator && (
        <Modal
          isOpen={Boolean(editingStudent)}
          onClose={() => !savingPoints && setEditingStudentKey(null)}
          title="Gestionar Puntos UniLife"
          maxWidthClass="max-w-md"
        >
          {editingStudent && (
            <form onSubmit={(e) => void handleSaveStudentPoints(e)} className="p-4 sm:p-5 space-y-4">
              <SelectField
                label="Estudiante en el ranking"
                value={editingStudent.key}
                onChange={(e) => setEditingStudentKey(e.target.value)}
              >
                {rankedStudents.map((s, idx) => (
                  <option key={s.key} value={s.key}>
                    #{idx + 1} · {s.name} ({s.credits} pts)
                  </option>
                ))}
              </SelectField>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'add', label: 'Sumar (+)' },
                    { id: 'subtract', label: 'Restar (-)' },
                    { id: 'set', label: 'Fijar (=)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEditPointsMode(m.id)}
                    className={`min-h-[40px] px-3 rounded-[12px] text-xs font-bold border transition-colors cursor-pointer ${
                      editPointsMode === m.id
                        ? 'ds-btn-primary text-white border-transparent'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <InputField
                label={editPointsMode === 'set' ? 'Nueva cantidad total de pts' : 'Cantidad de pts'}
                type="number"
                min={0}
                max={100000}
                required
                value={editPointsValue}
                onChange={(e) => setEditPointsValue(Math.max(0, Number(e.target.value) || 0))}
              />

              <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">
                  Actual: <strong className="tabular-nums text-[var(--text-primary)]">{editingStudent.credits} pts</strong>
                </span>
                <span className="font-extrabold text-[var(--accent)] tabular-nums">
                  Nuevo saldo: {computedPreviewCredits} pts
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={savingPoints}
                  onClick={() => setEditingStudentKey(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={savingPoints}
                  loadingLabel="Guardando..."
                >
                  Guardar puntos
                </Button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </section>
  );
}
