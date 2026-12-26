import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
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
import { findSubjectByIdOrLegacy } from '../lib/officialSubjectsCatalog';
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
import { FacultyBadge } from './FacultyBadge';
import { FiestaCommentsPanel } from './FiestaCommentsPanel';
import { LivePollsFeed } from './LivePollsFeed';
import { Modal } from './Modal';
import {
  getStudyFacultyLabel,
  getStudyFacultyThemeKey,
  StudyMotifsOverlay,
} from './StudyMotifsOverlay';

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

type ModeTitleAnimPhase = 'idle' | 'erasing' | 'writing' | 'done';

const CONFETTI_BURST_PIECES = [
  { left: '8%', top: '18%', color: '#F59E0B', w: 9, h: 5, txMid: '-26px', tyMid: '-34px', txEnd: '-42px', tyEnd: '130px', dur: '1.75s', delay: '0s', shape: 'rect' },
  { left: '14%', top: '24%', color: '#EC4899', w: 7, h: 7, txMid: '18px', tyMid: '-42px', txEnd: '28px', tyEnd: '145px', dur: '1.9s', delay: '0.06s', shape: 'circle' },
  { left: '22%', top: '16%', color: '#8B5CF6', w: 10, h: 4, txMid: '-14px', tyMid: '-38px', txEnd: '-22px', tyEnd: '138px', dur: '2.05s', delay: '0.04s', shape: 'rect' },
  { left: '29%', top: '22%', color: '#10B981', w: 8, h: 5, txMid: '24px', tyMid: '-30px', txEnd: '36px', tyEnd: '125px', dur: '1.8s', delay: '0.1s', shape: 'rect' },
  { left: '36%', top: '14%', color: '#3B82F6', w: 7, h: 7, txMid: '-18px', tyMid: '-44px', txEnd: '-28px', tyEnd: '150px', dur: '2.1s', delay: '0.02s', shape: 'diamond' },
  { left: '43%', top: '20%', color: '#F43F5E', w: 10, h: 4, txMid: '16px', tyMid: '-35px', txEnd: '22px', tyEnd: '135px', dur: '1.85s', delay: '0.12s', shape: 'rect' },
  { left: '51%', top: '15%', color: '#FBBF24', w: 8, h: 8, txMid: '-20px', tyMid: '-40px', txEnd: '-12px', tyEnd: '140px', dur: '1.95s', delay: '0.05s', shape: 'circle' },
  { left: '58%', top: '22%', color: '#EC4899', w: 9, h: 4, txMid: '22px', tyMid: '-36px', txEnd: '38px', tyEnd: '128px', dur: '1.75s', delay: '0.09s', shape: 'rect' },
  { left: '66%', top: '17%', color: '#06B6D4', w: 7, h: 7, txMid: '-15px', tyMid: '-45px', txEnd: '-24px', tyEnd: '148px', dur: '2.15s', delay: '0.03s', shape: 'diamond' },
  { left: '74%', top: '21%', color: '#8B5CF6', w: 10, h: 4, txMid: '26px', tyMid: '-32px', txEnd: '40px', tyEnd: '132px', dur: '1.9s', delay: '0.14s', shape: 'rect' },
  { left: '82%', top: '16%', color: '#10B981', w: 7, h: 7, txMid: '-22px', tyMid: '-38px', txEnd: '-32px', tyEnd: '142px', dur: '2.0s', delay: '0.07s', shape: 'circle' },
  { left: '90%', top: '23%', color: '#F59E0B', w: 9, h: 5, txMid: '14px', tyMid: '-34px', txEnd: '24px', tyEnd: '126px', dur: '1.8s', delay: '0.11s', shape: 'rect' },
  { left: '18%', top: '34%', color: '#F43F5E', w: 8, h: 4, txMid: '-28px', tyMid: '-24px', txEnd: '-46px', tyEnd: '112px', dur: '1.7s', delay: '0.18s', shape: 'rect' },
  { left: '47%', top: '32%', color: '#3B82F6', w: 8, h: 5, txMid: '20px', tyMid: '-28px', txEnd: '30px', tyEnd: '118px', dur: '1.88s', delay: '0.16s', shape: 'rect' },
  { left: '71%', top: '34%', color: '#FBBF24', w: 7, h: 7, txMid: '-16px', tyMid: '-26px', txEnd: '-20px', tyEnd: '115px', dur: '1.78s', delay: '0.2s', shape: 'diamond' },
  { left: '86%', top: '30%', color: '#EC4899', w: 9, h: 4, txMid: '-24px', tyMid: '-30px', txEnd: '-36px', tyEnd: '120px', dur: '1.92s', delay: '0.15s', shape: 'rect' },
] as const;

const CONFETTI_AMBIENT_PIECES = [
  { left: '6%', color: '#F59E0B', w: 7, h: 4, driftX: '14px', dur: '4.2s', delay: '0.2s' },
  { left: '19%', color: '#EC4899', w: 6, h: 6, driftX: '-16px', dur: '4.8s', delay: '1.1s' },
  { left: '33%', color: '#8B5CF6', w: 8, h: 4, driftX: '18px', dur: '4.5s', delay: '0.6s' },
  { left: '48%', color: '#10B981', w: 6, h: 6, driftX: '-12px', dur: '5.1s', delay: '1.8s' },
  { left: '63%', color: '#3B82F6', w: 7, h: 4, driftX: '15px', dur: '4.4s', delay: '0.9s' },
  { left: '77%', color: '#F43F5E', w: 6, h: 6, driftX: '-18px', dur: '4.9s', delay: '1.4s' },
  { left: '91%', color: '#FBBF24', w: 8, h: 4, driftX: '-10px', dur: '4.3s', delay: '0.4s' },
] as const;

const CARD_CONFETTI_PIECES = [
  { left: '10%', top: '16%', color: '#F59E0B', w: 7, h: 4, txMid: '-16px', tyMid: '-20px', txEnd: '-22px', tyEnd: '95px', dur: '1.65s', delay: '0.05s', driftX: '10px', ambDur: '4.5s' },
  { left: '28%', top: '12%', color: '#EC4899', w: 6, h: 6, txMid: '12px', tyMid: '-24px', txEnd: '18px', tyEnd: '105px', dur: '1.8s', delay: '0.1s', driftX: '-12px', ambDur: '5.0s' },
  { left: '52%', top: '14%', color: '#8B5CF6', w: 7, h: 4, txMid: '-10px', tyMid: '-22px', txEnd: '-14px', tyEnd: '100px', dur: '1.75s', delay: '0.08s', driftX: '12px', ambDur: '4.7s' },
  { left: '74%', top: '18%', color: '#10B981', w: 6, h: 6, txMid: '15px', tyMid: '-18px', txEnd: '20px', tyEnd: '92px', dur: '1.7s', delay: '0.14s', driftX: '-10px', ambDur: '4.9s' },
  { left: '89%', top: '15%', color: '#3B82F6', w: 7, h: 4, txMid: '-14px', tyMid: '-22px', txEnd: '-18px', tyEnd: '98px', dur: '1.85s', delay: '0.12s', driftX: '8px', ambDur: '4.3s' },
] as const;

function PartyCardConfetti({ burstKey, seed = 0 }: { burstKey: number; seed?: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    >
      {CARD_CONFETTI_PIECES.map((piece, idx) => {
        const burstStyle = {
          left: piece.left,
          top: piece.top,
          width: `${piece.w}px`,
          height: `${piece.h}px`,
          backgroundColor: piece.color,
          borderRadius: piece.w === piece.h ? '9999px' : '1.5px',
          '--tx-mid': piece.txMid,
          '--ty-mid': piece.tyMid,
          '--tx-end': piece.txEnd,
          '--ty-end': piece.tyEnd,
          '--dur': piece.dur,
          '--delay': `${(Number.parseFloat(piece.delay) + seed * 0.04).toFixed(2)}s`,
        } as CSSProperties;

        const ambientStyle = {
          left: piece.left,
          top: '0px',
          width: `${piece.w - 1}px`,
          height: `${piece.h}px`,
          backgroundColor: piece.color,
          borderRadius: piece.w === piece.h ? '9999px' : '1.5px',
          '--drift-x': piece.driftX,
          '--dur': piece.ambDur,
          '--delay': `${(idx * 0.55 + seed * 0.25).toFixed(2)}s`,
        } as CSSProperties;

        return (
          <span key={`card-confetti-${seed}-${idx}`}>
            <span
              key={`b-${burstKey}-${seed}-${idx}`}
              className="absolute animate-confetti-burst opacity-0"
              style={burstStyle}
            />
            <span
              className="absolute animate-confetti-ambient opacity-0"
              style={ambientStyle}
            />
          </span>
        );
      })}
    </div>
  );
}

function ClassicEraserSvg() {
  return (
    <svg
      width="28"
      height="22"
      viewBox="0 0 28 22"
      fill="none"
      aria-hidden="true"
      className="drop-shadow-md"
    >
      <rect x="2" y="4" width="16" height="12" rx="2" fill="#FB7185" stroke="#0F172A" strokeWidth="1.8" />
      <rect x="16" y="4" width="10" height="12" rx="2" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.8" />
      <line x1="16" y1="4" x2="16" y2="16" stroke="#0F172A" strokeWidth="1.6" />
      <rect x="4.5" y="6.5" width="7" height="2" rx="1" fill="#FFE4E6" opacity="0.85" />
      <circle cx="5" cy="19.5" r="1" fill="#F43F5E" opacity="0.7" />
      <circle cx="9.5" cy="20" r="0.9" fill="#94A3B8" opacity="0.8" />
    </svg>
  );
}

function PartyPenSvg() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="drop-shadow-md"
    >
      {/* Pen body angled down-left towards writing baseline */}
      <path
        d="M19.5 3.2L24.8 8.5L10.4 22.9L4.2 24.1L5.4 17.9L19.5 3.2Z"
        fill="#EC4899"
        stroke="#0F172A"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M16.8 5.9L22.1 11.2" stroke="#FDE047" strokeWidth="2.4" />
      <path d="M5.4 17.9L10.4 22.9" stroke="#0F172A" strokeWidth="1.5" />
      <circle cx="4.1" cy="24.2" r="1.4" fill="#F59E0B" />
    </svg>
  );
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
  const prevFocusModeRef = useRef<AppFocusMode>(focusMode);
  const [animPhase, setAnimPhase] = useState<ModeTitleAnimPhase>(
    focusMode === 'party' ? 'done' : 'idle'
  );
  const [burstKey, setBurstKey] = useState(0);
  const [studyKey, setStudyKey] = useState(0);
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

  useEffect(() => {
    const prev = prevFocusModeRef.current;
    prevFocusModeRef.current = focusMode;

    if (prev === 'study' && focusMode === 'party') {
      setAnimPhase('erasing');
      setBurstKey((k) => k + 1);

      const writeTimer = window.setTimeout(() => {
        setAnimPhase('writing');
      }, 740);

      const doneTimer = window.setTimeout(() => {
        setAnimPhase('done');
      }, 1620);

      return () => {
        window.clearTimeout(writeTimer);
        window.clearTimeout(doneTimer);
      };
    }

    if (focusMode === 'study') {
      setAnimPhase('idle');
      if (prev === 'party') {
        setStudyKey((k) => k + 1);
      }
    }
  }, [focusMode]);

  useEffect(() => {
    if (focusMode === 'study') {
      setStudyKey((k) => k + 1);
    }
  }, [studyFacultyKey, focusMode]);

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
    .slice(0, 3);
  const activeNotes = (
    user
      ? hasSelectedDegree
        ? notes.filter(
            (n) =>
              n.status === 'active' &&
              doesAcademicItemMatchDegree(userDegree, n.degrees, subjects, n.subjectId)
          )
        : []
      : notes.filter((n) => n.status === 'active')
  ).slice(0, 4);

  const activeReviews = (
    user
      ? hasSelectedDegree
        ? reviews.filter(
            (r) =>
              r.status === 'active' &&
              doesAcademicItemMatchDegree(userDegree, r.degrees, subjects, r.subjectId)
          )
        : []
      : reviews.filter((r) => r.status === 'active')
  ).slice(0, 3);
  const activeMeetups = meetups.filter((m) => m.status === 'active');
  const studyMeetups = activeMeetups
    .filter((m) => m.category === 'Grupo de estudio')
    .slice(0, 2);
  const partyMeetups = activeMeetups
    .filter((m) => m.category !== 'Grupo de estudio')
    .slice(0, 3);
  const partySpots = spots
    .filter(
      (s) =>
        (s.status === 'active' || s.status === 'approved') &&
        (s.category === 'Ocio nocturno' || s.category === 'Bares y tapas baratas')
    )
    .slice(0, 3);
  const activeCarpools = carpools.filter((c) => c.status === 'active').slice(0, 2);
  const publishedFiestas = fiestas.filter((f) => f.estado === 'publicada');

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

  const isParty = focusMode === 'party';
  const studyHeroClass =
    studyFacultyKey === 'enfermeria'
      ? 'study-hero-enfermeria'
      : studyFacultyKey === 'derecho'
      ? 'study-hero-derecho'
      : 'study-hero-etsia';
  const studyCardClass =
    studyFacultyKey === 'enfermeria'
      ? 'study-card-enfermeria'
      : studyFacultyKey === 'derecho'
      ? 'study-card-derecho'
      : 'study-card-etsia';
  const studyAccentText =
    studyFacultyKey === 'enfermeria'
      ? 'text-emerald-600 dark:text-emerald-400'
      : studyFacultyKey === 'derecho'
      ? 'text-amber-700 dark:text-amber-300'
      : 'text-[#2563EB] dark:text-blue-400';
  const studyAccentBg =
    studyFacultyKey === 'enfermeria'
      ? 'bg-emerald-600 hover:bg-emerald-700'
      : studyFacultyKey === 'derecho'
      ? 'bg-amber-600 hover:bg-amber-700'
      : 'bg-[#2563EB] hover:bg-blue-700';
  const studyAccentBar =
    studyFacultyKey === 'enfermeria'
      ? 'bg-emerald-600'
      : studyFacultyKey === 'derecho'
      ? 'bg-amber-600'
      : 'bg-[#2563EB]';
  const studyAccentPill =
    studyFacultyKey === 'enfermeria'
      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      : studyFacultyKey === 'derecho'
      ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30'
      : 'bg-blue-500/12 text-[#2563EB] dark:text-blue-300 border-blue-500/30';

  type RankedStudent = {
    key: string;
    uid?: string;
    name: string;
    faculty: string;
    credits: number;
    isRealAccount: boolean;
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
    if (isSampleItem) {
      return;
    }

    if (!userId) return;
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

  const maxRankingCredits = Math.max(25, rankedStudents[0]?.credits || 100);
  const visibleCount = showAllRanking ? 10 : 5;
  const visibleRanking = rankedStudents.slice(0, visibleCount);
  const selfRankIndex = user
    ? rankedStudents.findIndex((s) => s.uid === user.uid)
    : -1;
  const selfRankEntry = selfRankIndex >= 0 ? rankedStudents[selfRankIndex] : null;
  const showPinnedSelfRow = selfRankEntry !== null && selfRankIndex >= visibleCount;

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
          `Puntos de ${editingStudent.name} actualizados a ${updated} pts en tiempo real`,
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
    if (onOpenTarget) {
      onOpenTarget(target);
    } else {
      onNavigate(target.tab);
    }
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
    <section aria-label="Portada UniLife Algeciras" className="space-y-5 sm:space-y-8">
      {hasTodayNoClass ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/55 px-4 sm:px-5 py-3.5 sm:py-4 flex items-start gap-3 shadow-sm animate-fade-in"
        >
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/35 flex items-center justify-center shrink-0">
            <CalendarOff className="w-5 h-5 text-rose-600 dark:text-rose-300" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-bold text-sm sm:text-base text-rose-900 dark:text-rose-100">
                Hoy no hay clases · {primaryTodayReason}
              </span>
              <span className="text-[11px] font-semibold capitalize px-2 py-0.5 rounded-lg bg-rose-100/90 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200">
                {formattedTodayNoticeDate}
              </span>
              {userCalendarGroup ? (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-rose-100/80 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200">
                  {userCalendarGroup.shortLabel}
                </span>
              ) : (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-rose-100/80 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200">
                  Calendario común UCA
                </span>
              )}
            </div>
            {manualTodayNotice &&
              autoTodayNotice &&
              manualTodayNotice.reason.trim() !== autoTodayNotice.reason.trim() && (
                <p className="text-xs sm:text-sm text-rose-800 dark:text-rose-200 leading-relaxed">
                  <strong className="font-semibold">Calendario académico:</strong>{' '}
                  {autoTodayNotice.reason}
                </p>
              )}
          </div>
        </div>
      ) : (
        upcomingNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-rose-200/85 dark:border-rose-500/35 bg-rose-50/70 dark:bg-rose-950/35 px-4 sm:px-5 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-fade-in"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                <CalendarOff className="w-4 h-4 text-rose-600 dark:text-rose-300" />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-rose-900 dark:text-rose-100 truncate">
                Próximo día sin clases: {formatShortSpanishDayMonth(upcomingNotice.date)} ·{' '}
                <span className="font-normal text-rose-800 dark:text-rose-200">
                  {upcomingNotice.reason}
                </span>
              </p>
            </div>
            <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 shrink-0 pl-10 sm:pl-0">
              {userCalendarGroup ? userCalendarGroup.shortLabel : 'Festivos comunes UCA'}
            </span>
          </div>
        )
      )}

      {/* Hero Banner */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-4 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6 ${
          isParty ? 'party-hero-box animate-party-hero' : `${studyHeroClass} animate-party-hero`
        }`}
      >
        {!isParty && (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} isHero />
        )}

        {/* Confetti Overlay confined strictly inside this Hero box in Party Mode */}
        {isParty && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
          >
            {/* Initial Confetti Celebration Burst */}
            {CONFETTI_BURST_PIECES.map((piece, idx) => {
              const style = {
                left: piece.left,
                top: piece.top,
                width: `${piece.w}px`,
                height: `${piece.h}px`,
                backgroundColor: piece.color,
                borderRadius:
                  piece.shape === 'circle'
                    ? '9999px'
                    : piece.shape === 'diamond'
                    ? '2px'
                    : '1.5px',
                '--tx-mid': piece.txMid,
                '--ty-mid': piece.tyMid,
                '--tx-end': piece.txEnd,
                '--ty-end': piece.tyEnd,
                '--dur': piece.dur,
                '--delay': piece.delay,
              } as CSSProperties;

              return (
                <span
                  key={`burst-${burstKey}-${idx}`}
                  className="absolute animate-confetti-burst opacity-0"
                  style={style}
                />
              );
            })}

            {/* Gentle Ambient Party Confetti Drift */}
            {CONFETTI_AMBIENT_PIECES.map((piece, idx) => {
              const style = {
                left: piece.left,
                top: '0px',
                width: `${piece.w}px`,
                height: `${piece.h}px`,
                backgroundColor: piece.color,
                borderRadius: piece.w === piece.h ? '9999px' : '2px',
                '--drift-x': piece.driftX,
                '--dur': piece.dur,
                '--delay': piece.delay,
              } as CSSProperties;

              return (
                <span
                  key={`ambient-${idx}`}
                  className="absolute animate-confetti-ambient opacity-0"
                  style={style}
                />
              );
            })}
          </div>
        )}

        <div className="relative z-10 space-y-2.5 max-w-2xl">
          {/* Animated Mode Title Strip: Eraser wipes "Modo Study", Pen rewrites "Modo Party" */}
          <div className="flex flex-wrap items-center gap-2 min-h-[32px]">
            <div className="relative inline-flex items-center min-w-0 max-w-full min-h-[32px]">
              {focusMode === 'study' && (
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${studyAccentText}`}>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Modo Study · {studyFacultyLabel}</span>
                </span>
              )}

              {isParty && animPhase === 'erasing' && (
                <div className="relative inline-flex items-center h-8 pr-2">
                  <span className="font-display font-extrabold text-lg sm:text-xl text-[#2563EB] inline-block whitespace-nowrap animate-study-erase">
                    Modo Study
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute top-0 -mt-1 z-20 pointer-events-none animate-eraser-tool"
                  >
                    <ClassicEraserSvg />
                  </span>
                </div>
              )}

              {isParty && animPhase === 'writing' && (
                <div className="relative inline-flex items-center h-8 pr-3">
                  <span className="font-party font-bold text-xl sm:text-2xl tracking-wide bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 bg-clip-text text-transparent inline-block whitespace-nowrap animate-party-write">
                    Modo Party
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute -top-2 z-20 pointer-events-none animate-pen-tool"
                  >
                    <PartyPenSvg />
                  </span>
                </div>
              )}

              {isParty && (animPhase === 'done' || animPhase === 'idle') && (
                <span className="inline-flex items-center gap-2">
                  <PartyPopper className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="font-party font-bold text-xl sm:text-2xl tracking-wide bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 bg-clip-text text-transparent">
                    Modo Party
                  </span>
                  <span className="text-xs font-semibold text-pink-600 dark:text-amber-300">
                    · Previas, tardeos y entradas
                  </span>
                </span>
              )}
            </div>
          </div>

          <h1
            className={
              isParty
                ? 'font-party text-xl sm:text-3xl font-bold tracking-wide text-slate-900 leading-tight'
                : 'font-display text-xl sm:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight'
            }
          >
            {isParty
              ? '¡Planazo universitario en Algeciras!'
              : 'Campus Bahía de Algeciras en un vistazo'}
          </h1>

          <p className="text-sm text-slate-600 leading-relaxed">
            {focusMode === 'study'
              ? 'Explora apuntes verificados, termómetro real de asignaturas, pisos por zonas de Algeciras y coches compartidos desde toda la comarca.'
              : 'Descubre las quedadas de esta semana, previas universitarias, bares locales y compra entradas anticipadas directamente en Fourvenues.'}
          </p>

          {!user && (
            <p className="text-xs text-slate-500 pt-1">
              Acceso abierto de lectura.{' '}
              <button
                type="button"
                onClick={onOpenAuth}
                className={`font-semibold hover:underline cursor-pointer ${
                  isParty ? 'text-pink-600' : 'text-[#2563EB]'
                }`}
              >
                Inicia sesión
              </button>{' '}
              cuando quieras publicar, guardar favoritos o ver contactos.
            </p>
          )}
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 shrink-0 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => onChangeFocusMode(focusMode === 'study' ? 'party' : 'study')}
            className={`w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              isParty
                ? 'border-amber-300 bg-white/80 hover:bg-white text-slate-900 font-party'
                : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
            }`}
          >
            {focusMode === 'study' ? (
              <>
                <Flame className="w-4 h-4 text-amber-500" />
                <span>Cambiar a Modo Party</span>
              </>
            ) : (
              <>
                <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                <span>Volver a Modo Study</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate(focusMode === 'study' ? 'academia' : 'quedadas')}
            className={`w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              isParty
                ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 shadow-md font-party tracking-wide'
                : 'bg-[#2563EB] hover:bg-blue-700'
            }`}
          >
            <span>{focusMode === 'study' ? 'Explorar Academia' : 'Ver Quedadas'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Encuestas en vivo en la parte superior del feed */}
      <LivePollsFeed
        user={user}
        focusMode={focusMode}
        studyCardClass={studyCardClass}
        studyAccentText={studyAccentText}
        studyAccentBar={studyAccentBar}
        studyAccentPill={studyAccentPill}
        onOpenAuth={onOpenAuth}
        onNotify={onNotify}
      />

      {/* Discreet CTA if logged-in user hasn't picked their degree yet */}
      {user && !hasSelectedDegree && (
        <div className="theme-card rounded-2xl border border-blue-200/80 dark:border-blue-500/35 bg-blue-50/70 dark:bg-blue-950/35 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/12 border border-blue-500/25 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                Personaliza tus notificaciones y apuntes por carrera
              </p>
              <p className="text-xs text-slate-600">
                Selecciona tu grado universitario en <strong className="font-semibold">Mi Perfil → Hábitos y contacto</strong> para mostrar aquí solo los exámenes, avisos y apuntes de tu carrera.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('perfil')}
            className={`px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer transition-all ${
              isParty
                ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 font-party tracking-wide shadow-sm'
                : studyAccentBg
            }`}
          >
            <span>Elegir carrera</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Academic Notifications & Exam Dates filtered strictly by user degree */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-4 sm:p-5 ${
          isParty ? 'party-card-box animate-party-hero' : studyCardClass
        }`}
      >
        {isParty ? (
          <PartyCardConfetti burstKey={burstKey} seed={3} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={3} />
        )}

        <div className="relative z-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className={
                    isParty
                      ? 'font-party font-bold text-lg sm:text-xl text-slate-900 inline-flex items-center gap-2'
                      : 'font-display font-bold text-base sm:text-lg text-slate-900 inline-flex items-center gap-2'
                  }
                >
                  <Bell className={`w-4 h-4 ${isParty ? 'text-pink-500' : studyAccentText}`} />
                  <span>Notificaciones académicas y exámenes</span>
                </h2>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${
                    isParty
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50'
                      : studyAccentPill
                  }`}
                >
                  {hasSelectedDegree
                    ? formatDegreeShortLabel(userDegree)
                    : user
                    ? 'Sin grado elegido'
                    : 'Vista campus'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {hasSelectedDegree
                  ? `Mostrando únicamente convocatorias, entregas y exámenes de ${userDegree}.`
                  : user
                  ? 'Elige tu titulación en Mi Perfil para filtrar automáticamente los avisos de tus asignaturas.'
                  : 'Inicia sesión y selecciona tu grado para ver solo las notificaciones de tu carrera.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(user && !hasSelectedDegree ? 'perfil' : 'academia')}
              className={`text-xs font-semibold hover:underline cursor-pointer shrink-0 self-start sm:self-auto ${
                isParty ? 'text-pink-600 dark:text-amber-300' : studyAccentText
              }`}
            >
              {user && !hasSelectedDegree ? 'Configurar carrera en Mi Perfil' : 'Ir a Academia'}
            </button>
          </div>

          {user && !hasSelectedDegree ? (
            <div className="rounded-xl border border-dashed border-slate-300/80 dark:border-slate-700 bg-white/70 dark:bg-slate-900/45 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600">
                No mostramos avisos de otras titulaciones para evitar ruido. Indica tu carrera en{' '}
                <strong className="font-semibold">Mi Perfil</strong> para activar tu tablón académico personalizado.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('perfil')}
                className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold shrink-0 self-start sm:self-auto cursor-pointer"
              >
                Ir a Mi Perfil
              </button>
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-white/75 dark:bg-slate-900/45 px-4 py-4 text-xs text-slate-500">
              No hay exámenes ni avisos académicos pendientes para <strong>{userDegree}</strong> en este momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredAlerts.map((alert) => {
                const resolvedDegrees = resolveItemDegrees(
                  alert.degrees,
                  subjects,
                  alert.subjectId
                );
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
                  <article
                    key={alert.id}
                    role="button"
                    tabIndex={0}
                    onClick={handleAlertClick}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleAlertClick();
                      }
                    }}
                    className={`rounded-xl border p-3.5 space-y-2 cursor-pointer hover:-translate-y-0.5 hover:shadow-sm transition-all ${
                      isParty
                        ? 'border-amber-200/80 bg-white/80 dark:bg-slate-900/55'
                        : 'border-slate-200/85 bg-white/85 dark:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            alert.type === 'examen'
                              ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                              : 'bg-blue-500/12 text-[#2563EB] dark:text-blue-300'
                          }`}
                        >
                          {alert.type === 'examen' ? 'Examen' : 'Aviso académico'}
                        </span>
                        {degreeChip && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            {degreeChip}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{formatShortAlertDate(alert.date)}</span>
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <h3 className="font-bold text-sm text-slate-900 leading-snug">
                        {alert.title}
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {subjectLabel} · {alert.authorName}
                      </p>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {alert.description}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODE: STUDY */}
      {focusMode === 'study' ? (
        <div className="space-y-8">
          {/* Recent Notes & Exam Thermometer */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#2563EB]" />
                  <span>Apuntes recientes</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('academia')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Ver todos
                </button>
              </div>
              <div className="space-y-3">
                {user && !hasSelectedDegree ? (
                  <div className={`theme-card ${studyCardClass} rounded-2xl border p-5 space-y-2.5`}>
                    <p className="text-xs font-semibold text-slate-700">
                      Selecciona tu carrera en Mi Perfil para ver aquí únicamente los apuntes recientes de tu grado.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('perfil')}
                      className="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                    >
                      Elegir carrera
                    </button>
                  </div>
                ) : activeNotes.length === 0 ? (
                  <div className={`theme-card ${studyCardClass} rounded-2xl border p-5 space-y-2.5`}>
                    <p className="text-xs text-slate-600">
                      Todavía no hay apuntes recientes para <strong>{userDegree}</strong>. ¡Sé el primero en compartir uno en Academia!
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('academia')}
                      className="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                    >
                      Subir apuntes
                    </button>
                  </div>
                ) : (
                  activeNotes.map((note, idx) => {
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
                      <article
                        key={`${note.id}-${studyKey}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenDeepLink(target)}
                        onKeyDown={makeCardKeyHandler(target)}
                        className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 flex items-start justify-between gap-3 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all`}
                      >
                        <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 1} />
                        <div className="relative z-10 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/12 text-[#2563EB]">
                              {note.type}
                            </span>
                            {noteDegreeChip && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                {noteDegreeChip}
                              </span>
                            )}
                            <FacultyBadge faculty={note.authorFaculty} compact />
                          </div>
                          <h3 className="font-bold text-sm text-slate-900 truncate">{note.title}</h3>
                          <p className="text-xs text-slate-500 truncate">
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
                          className={`relative z-10 p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                            isFav
                              ? 'bg-rose-500/12 border-rose-500/30 text-rose-500'
                              : 'border-slate-200 text-slate-400 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      </article>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                  <span>Termómetro y grupos de estudio</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('quedadas')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Biblioteca y dudas
                </button>
              </div>
              <div className="space-y-3">
                {user && !hasSelectedDegree ? (
                  <div className={`theme-card ${studyCardClass} rounded-2xl border p-4 text-xs text-slate-600`}>
                    Elige tu carrera en <strong className="font-semibold">Mi Perfil</strong> para mostrar reseñas de profesores de tus asignaturas.
                  </div>
                ) : activeReviews.length === 0 ? (
                  <div className={`theme-card ${studyCardClass} rounded-2xl border p-4 text-xs text-slate-600`}>
                    Aún no hay reseñas publicadas para <strong>{userDegree}</strong>.
                  </div>
                ) : (
                  activeReviews.map((rev, idx) => {
                    const att = rev.attendanceImportance ?? 3;
                    const req = rev.notesRequired ?? 4;
                    const revDegrees = resolveItemDegrees(rev.degrees, subjects, rev.subjectId);
                    const revDegreeChip = hasSelectedDegree
                      ? formatDegreeShortLabel(userDegree)
                      : revDegrees[0]
                      ? formatDegreeShortLabel(revDegrees[0])
                      : '';
                    const target = {
                      tab: 'academia' as const,
                      kind: 'review' as const,
                      id: rev.id,
                      subjectId: rev.subjectId,
                    };
                    return (
                      <article
                        key={`${rev.id}-${studyKey}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenDeepLink(target)}
                        onKeyDown={makeCardKeyHandler(target)}
                        className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 space-y-2.5 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all`}
                      >
                        <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 4} />
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-600">
                                Termómetro · {findSubjectName(rev.subjectId)}
                              </span>
                              {revDegreeChip && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                  {revDegreeChip}
                                </span>
                              )}
                              <FacultyBadge faculty={rev.authorFaculty} compact />
                            </div>
                            <h3 className="font-bold text-sm text-slate-900 truncate">
                              {rev.professor}
                            </h3>
                          </div>
                          <span className="text-xs font-bold text-emerald-600 tabular-nums shrink-0">
                            {rev.passRate}% aprobados
                          </span>
                        </div>

                        <div className="relative z-10 grid grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-500 block mb-1">Examen {rev.difficulty}/5</span>
                            <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                              <div
                                className="h-full bg-rose-500 rounded-full"
                                style={{ width: `${(rev.difficulty / 5) * 100}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-500 block mb-1">Asistencia {att}/5</span>
                            <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                              <div
                                className="h-full bg-amber-500 rounded-full"
                                style={{ width: `${(att / 5) * 100}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-500 block mb-1">Apuntes {req}/5</span>
                            <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                              <div
                                className="h-full bg-[#2563EB] rounded-full"
                                style={{ width: `${(req / 5) * 100}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}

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
                    <article
                      key={`${m.id}-${studyKey}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 flex items-center justify-between gap-3 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all`}
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 6} />
                      <div className="relative z-10 min-w-0">
                        <span className="text-[11px] font-semibold text-[#2563EB]">
                          Grupo de biblioteca · {m.datetime}
                        </span>
                        <h3 className="font-bold text-sm text-slate-900 truncate">{m.title}</h3>
                        <p className="text-xs text-slate-500 truncate">
                          {m.location} ·{' '}
                          <span
                            className={`font-semibold tabular-nums ${
                              isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                            }`}
                          >
                            {takenSpots}/{maxSpots} plazas ·{' '}
                            {isFull ? 'Completo' : `${remainingSpots} libres`}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDeepLink(target);
                        }}
                        className="relative z-10 px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Ver plan
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Housing + Carpool Preview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                <Home className="w-4 h-4 text-[#2563EB]" />
                <span>Búsqueda de piso destacada en Algeciras</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('pisos')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Ver pisos y filtros
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeHousing.map((item, idx) => {
                const favKey = `housing:${item.id}`;
                const isFav = favorites.includes(favKey);
                const target = {
                  tab: 'pisos' as const,
                  kind: 'housing' as const,
                  id: item.id,
                };
                return (
                  <article
                    key={`${item.id}-${studyKey}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenDeepLink(target)}
                    onKeyDown={makeCardKeyHandler(target)}
                    className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 space-y-2.5 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all`}
                  >
                    <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 7} />
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-600">
                        {item.type === 'seeking' ? 'Buscando piso' : 'Habitación libre'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(favKey);
                        }}
                        aria-label="Guardar piso en favoritos"
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          isFav ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                    <h3 className="relative z-10 font-bold text-sm text-slate-900 truncate">
                      {item.title || `${item.name}, ${item.age} años`}
                    </h3>
                    <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                      {item.authorRole === 'business' ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          Anunciante
                        </span>
                      ) : (
                        <FacultyBadge faculty={item.authorFaculty || item.faculty} compact />
                      )}
                      <span className="text-xs font-bold text-[#2563EB] tabular-nums">
                        {item.budget}€/mes
                      </span>
                    </div>
                    <p className="relative z-10 text-xs text-slate-500 line-clamp-2">{item.bio}</p>
                  </article>
                );
              })}
            </div>
          </div>

          {publishedFiestas.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-pink-500" />
                  <span>Fiestas Universitarias · Próximas fechas</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeFocusMode('party')}
                  className="text-xs font-semibold text-pink-600 hover:underline cursor-pointer"
                >
                  Abrir Modo Party
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {publishedFiestas.map((fiesta) => {
                  const safeHref = getSafeExternalHref(fiesta.ticketUrl);
                  return (
                    <article
                      key={`study-${fiesta.id}`}
                      className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border flex flex-col justify-between`}
                    >
                      <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
                        {fiesta.imagenUrl ? (
                          <img
                            src={fiesta.imagenUrl}
                            alt={fiesta.titulo}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-500 via-pink-500 to-violet-600">
                            <PartyPopper className="w-10 h-10 text-white" />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-pink-600 inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{fiesta.discoteca}</span>
                            </span>
                            <span className="text-slate-500 tabular-nums shrink-0">
                              {formatFiestaDate(fiesta.fecha)}
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-base text-slate-900 leading-snug">
                            {fiesta.titulo}
                          </h3>
                          {(() => {
                            const rawPts = fiesta.puntosEntrada;
                            const pts = typeof rawPts === 'number' && Number.isFinite(rawPts) ? Math.max(0, Math.round(rawPts)) : 50;
                            if (pts <= 0) return null;
                            return (
                              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                +{pts} pts UniLife al confirmar compra de entrada
                              </p>
                            );
                          })()}
                        </div>

                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void trackFiestaTicketClick(fiesta.id);
                            }}
                            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all"
                          >
                            <Ticket className="w-3.5 h-3.5" />
                            <span>Comprar Entradas</span>
                            <ExternalLink className="w-3.5 h-3.5" />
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
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* MODE: PARTY */
        <div className="space-y-8">
          {/* Published Fiestas Universitarias & Fourvenues Event Cards */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-party font-bold text-xl text-slate-900 inline-flex items-center gap-2">
                <Ticket className="w-5 h-5 text-pink-500" />
                <span>Fiestas universitarias y entradas</span>
              </h2>
              <span className="font-party text-xs font-semibold text-pink-600 dark:text-amber-300">
                Algeciras &amp; Campo de Gibraltar
              </span>
            </div>

            {publishedFiestas.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {publishedFiestas.map((fiesta, idx) => {
                  const safeHref = getSafeExternalHref(fiesta.ticketUrl);
                  return (
                    <article
                      key={`${fiesta.id}-${burstKey}`}
                      style={{ animationDelay: `${idx * 60}ms` }}
                      className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border flex flex-col justify-between"
                    >
                      <PartyCardConfetti burstKey={burstKey} seed={idx + 1} />

                      <div className="relative z-10 h-48 w-full bg-slate-900 overflow-hidden">
                        {fiesta.imagenUrl ? (
                          <img
                            src={fiesta.imagenUrl}
                            alt={fiesta.titulo}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-500 via-pink-500 to-violet-600">
                            <PartyPopper className="w-12 h-12 text-white" />
                          </div>
                        )}
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/75 text-amber-300 text-[11px] font-bold backdrop-blur-xs">
                          Fiesta Oficial Campus
                        </span>
                      </div>

                      <div className="relative z-10 p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                            <span className="text-pink-600 dark:text-amber-300 inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{fiesta.discoteca}</span>
                            </span>
                            <span className="text-slate-600 tabular-nums inline-flex items-center gap-1 shrink-0">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {formatFiestaDate(fiesta.fecha)}
                            </span>
                          </div>
                          <h3 className="font-party font-bold text-lg text-slate-900 leading-snug">
                            {fiesta.titulo}
                          </h3>
                          {(() => {
                            const rawPts = fiesta.puntosEntrada;
                            const pts = typeof rawPts === 'number' && Number.isFinite(rawPts) ? Math.max(0, Math.round(rawPts)) : 50;
                            if (pts <= 0) return null;
                            return (
                              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                +{pts} pts UniLife al confirmar compra de entrada
                              </p>
                            );
                          })()}
                        </div>

                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void trackFiestaTicketClick(fiesta.id);
                            }}
                            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white font-party text-xs font-bold tracking-wide flex items-center justify-center gap-2 shadow-sm transition-all"
                          >
                            <Ticket className="w-3.5 h-3.5" />
                            <span>Comprar Entradas</span>
                            <ExternalLink className="w-3.5 h-3.5" />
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
                    </article>
                  );
                })}
              </div>
            )}

            {(() => {
              const visibleNightlifeEvents = nightlifeEvents.filter((ev) => ev.isActive);
              if (visibleNightlifeEvents.length === 0) {
                if (publishedFiestas.length > 0) return null;
                return (
                  <div className="theme-card party-card-box rounded-2xl border p-8 text-center space-y-2">
                    <PartyPopper className="w-8 h-8 text-pink-500 mx-auto" />
                    <p className="font-party font-bold text-base text-slate-900">
                      No hay entradas ni eventos publicados ahora mismo
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Cuando se publiquen nuevas fiestas, bares o discotecas aparecerán aquí al
                      instante.
                    </p>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {visibleNightlifeEvents.map((ev, idx) => {
                    const safeHref = getSafeExternalHref(ev.ticketUrl || '');
                    return (
                      <article
                        key={`${ev.id}-${burstKey}`}
                        style={{ animationDelay: `${(idx + publishedFiestas.length) * 65}ms` }}
                        className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border flex flex-col justify-between"
                      >
                        <PartyCardConfetti burstKey={burstKey} seed={idx + 1} />

                        {ev.imageUrl && (
                          <div className="relative z-10 h-44 w-full bg-slate-900 overflow-hidden">
                            <img
                              src={ev.imageUrl}
                              alt={ev.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {ev.statusTag && (
                              <span className="absolute top-3 left-3 font-party px-2.5 py-0.5 rounded-md bg-slate-950/75 text-amber-300 text-[11px] font-bold backdrop-blur-xs">
                                {ev.statusTag}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="relative z-10 p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                              {!ev.imageUrl && ev.statusTag ? (
                                <span className="font-party px-2.5 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                  {ev.statusTag}
                                </span>
                              ) : (
                                <span />
                              )}
                              <span className="text-slate-600 tabular-nums">{ev.dateLabel}</span>
                            </div>
                            <h3 className="font-party font-bold text-lg text-slate-900 leading-snug">
                              {ev.title}
                            </h3>
                            <p className="text-xs font-semibold text-pink-600 dark:text-amber-300 inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span>{ev.venue}</span>
                            </p>
                            {ev.description && (
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {ev.description}
                              </p>
                            )}
                          </div>

                          <div className="relative z-10 pt-3 border-t border-amber-200/70 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-slate-600 truncate">{ev.zone || ''}</span>
                              <span className="font-party font-bold text-sm text-slate-900 shrink-0">
                                {ev.priceLabel}
                              </span>
                            </div>
                            {safeHref && (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white font-party text-xs font-bold tracking-wide flex items-center justify-center gap-2 shadow-sm transition-all"
                              >
                                <Ticket className="w-3.5 h-3.5" />
                                <span>Comprar Entradas</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Quedadas & Previas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-party font-bold text-xl text-slate-900 inline-flex items-center gap-2">
                  <Users className="w-5 h-5 text-pink-500" />
                  <span>Quedadas y previas</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('quedadas')}
                  className="font-party text-xs font-bold text-pink-600 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  Ver todas
                </button>
              </div>
              <div className="space-y-3">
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
                    <article
                      key={`${m.id}-${burstKey}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      style={{ animationDelay: `${(idx + 3) * 60}ms` }}
                      className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border p-4 space-y-2 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all"
                    >
                      <PartyCardConfetti burstKey={burstKey} seed={idx + 4} />
                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                        <span className="font-party font-semibold text-pink-600 dark:text-amber-300">
                          {m.category}
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                          }`}
                        >
                          {takenSpots}/{maxSpots} plazas ·{' '}
                          {isFull ? 'Completo' : `${remainingSpots} libres`}
                        </span>
                      </div>
                      <h3 className="relative z-10 font-party font-bold text-base text-slate-900">
                        {m.title}
                      </h3>
                      <div className="relative z-10 flex flex-wrap items-center gap-2">
                        <FacultyBadge faculty={m.authorFaculty} compact />
                        <span className="text-xs text-slate-600">{m.datetime} · {m.location}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-party font-bold text-xl text-slate-900 inline-flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-amber-500" />
                  <span>Bares y zona de copas</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('guia')}
                  className="font-party text-xs font-bold text-pink-600 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  Abrir guía local
                </button>
              </div>
              <div className="space-y-3">
                {partySpots.map((spot, idx) => {
                  const target = {
                    tab: 'guia' as const,
                    kind: 'spot' as const,
                    id: spot.id,
                  };
                  return (
                    <article
                      key={`${spot.id}-${burstKey}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDeepLink(target)}
                      onKeyDown={makeCardKeyHandler(target)}
                      style={{ animationDelay: `${(idx + 5) * 60}ms` }}
                      className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border p-4 space-y-1.5 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all"
                    >
                      <PartyCardConfetti burstKey={burstKey} seed={idx + 7} />
                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-semibold">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="font-party text-emerald-600">{spot.badge}</span>
                          {spot.authorRole === 'business' && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              Local verificado
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-slate-600 shrink-0">{spot.price}</span>
                      </div>
                      <h3 className="relative z-10 font-party font-bold text-base text-slate-900">
                        {spot.name}
                      </h3>
                      <p className="relative z-10 text-xs text-slate-600">
                        {spot.barrio} · {spot.description}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UniLife Credits Ranking (shown in both Study and Party modes, adapting to active mode aesthetic) */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-4 sm:p-6 ${
          isParty ? 'party-card-box animate-party-hero' : studyCardClass
        }`}
      >
        {isParty ? (
          <PartyCardConfetti burstKey={burstKey} seed={12} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={12} />
        )}

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2
                className={
                  isParty
                    ? 'font-party font-bold text-lg sm:text-xl text-slate-900 inline-flex items-center gap-2'
                    : 'font-display font-bold text-base sm:text-lg text-slate-900 inline-flex items-center gap-2'
                }
              >
                <Trophy className={`w-4 h-4 ${isParty ? 'text-amber-500' : studyAccentText}`} />
                <span>Ranking de Puntos UniLife</span>
              </h2>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${
                  isParty
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50'
                    : studyAccentPill
                }`}
              >
                {isParty ? 'Top Campus · Modo Party' : `Top Campus · ${studyFacultyLabel}`}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Gana pts UniLife ayudando al campus: +25 apuntes · +20 quedadas, clases o coche · +15 reseñas o pisos · +10 guía.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {selfRankEntry && (
              <span
                className={`text-xs font-bold px-3 py-1.5 rounded-xl border tabular-nums ${
                  isParty
                    ? 'bg-white/80 dark:bg-slate-900/60 border-amber-300/70 text-pink-600 dark:text-amber-300'
                    : `${studyAccentPill}`
                }`}
              >
                Tu puesto: #{selfRankIndex + 1} · {selfRankEntry.credits} pts
              </span>
            )}
            {isModerator && rankedStudents.length > 0 && (
              <button
                type="button"
                onClick={() => openPointsEditor(rankedStudents[0].key)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Gestionar Puntos</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (user ? onNavigate('perfil') : onOpenAuth())}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                isParty
                  ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 font-party tracking-wide shadow-sm'
                  : studyAccentBg
              }`}
            >
              <span>{user ? 'Ver mis puntos' : 'Entrar y sumar pts'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {visibleRanking.length === 0 ? (
          <div
            className={`relative z-10 rounded-xl border p-5 text-center text-xs text-slate-500 ${
              isParty
                ? 'border-amber-200/80 bg-white/75 dark:bg-slate-900/50'
                : 'border-slate-200/80 bg-white/75 dark:bg-slate-900/45'
            }`}
          >
            Todavía no hay puntuaciones registradas. ¡Publica el primer apunte o quedada para estrenar el podio!
          </div>
        ) : (
          <div className="relative z-10 space-y-2.5">
            {visibleRanking.map((student, idx) => {
              const rankPos = idx + 1;
              const isSelf = Boolean(user && student.uid === user.uid);
              const activityRank = getActivityRankInfo(student.credits);
              const pct = Math.max(6, Math.round((student.credits / maxRankingCredits) * 100));

              const medalBadge =
                rankPos === 1 ? (
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs ${
                      isParty
                        ? 'bg-gradient-to-br from-amber-400 to-pink-500 text-white shadow-sm'
                        : 'bg-amber-500 text-white shadow-sm'
                    }`}
                  >
                    <Crown className="w-4 h-4" />
                  </span>
                ) : rankPos === 2 ? (
                  <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs bg-slate-300 text-slate-800 dark:bg-slate-600 dark:text-white">
                    <Medal className="w-4 h-4" />
                  </span>
                ) : rankPos === 3 ? (
                  <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs bg-amber-700/85 text-white">
                    <Medal className="w-4 h-4" />
                  </span>
                ) : (
                  <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 tabular-nums">
                    #{rankPos}
                  </span>
                );

              const rowSurface = isParty
                ? rankPos === 1
                  ? 'border-amber-300/85 bg-gradient-to-r from-amber-500/15 via-pink-500/10 to-violet-500/10 dark:from-amber-500/20 dark:via-pink-500/15 dark:to-violet-500/15'
                  : 'border-amber-200/80 bg-white/75 dark:bg-slate-900/50'
                : rankPos === 1
                ? 'border-amber-300/75 bg-white/90 dark:bg-slate-900/65'
                : 'border-slate-200/80 bg-white/75 dark:bg-slate-900/45';

              const selfRing = isSelf
                ? isParty
                  ? 'ring-2 ring-pink-500/45'
                  : 'ring-2 ring-blue-500/35'
                : '';

              return (
                <div
                  key={student.key}
                  className={`rounded-xl border px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 sm:gap-3 ${rowSurface} ${selfRing}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {medalBadge}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {student.name}
                        </span>
                        {isSelf && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                              isParty
                                ? 'bg-pink-500/15 text-pink-600 border-pink-400/40 dark:text-pink-300'
                                : studyAccentPill
                            }`}
                          >
                            Tú
                          </span>
                        )}
                        <FacultyBadge faculty={student.faculty} compact />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {activityRank.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <div className="hidden sm:block w-24 h-2 rounded-full bg-slate-200/70 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isParty
                            ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-violet-500'
                            : studyAccentBar
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span
                      className={`text-xs sm:text-sm font-extrabold tabular-nums px-2.5 py-1 rounded-lg ${
                        isParty
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : `${studyAccentPill} border`
                      }`}
                    >
                      {student.credits} pts
                    </span>
                    {isModerator && (
                      <button
                        type="button"
                        onClick={() => openPointsEditor(student.key)}
                        aria-label={`Gestionar puntos de ${student.name}`}
                        title={`Editar puntos de ${student.name}`}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 bg-white/90 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {showPinnedSelfRow && selfRankEntry && (
              <div
                className={`rounded-xl border border-dashed px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                  isParty
                    ? 'border-pink-400/70 bg-pink-500/10'
                    : 'border-slate-300 bg-white/80 dark:bg-slate-900/55'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs tabular-nums ${
                      isParty
                        ? 'bg-pink-500 text-white'
                        : `${studyAccentBg} text-white`
                    }`}
                  >
                    #{selfRankIndex + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {selfRankEntry.name}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                          isParty
                            ? 'bg-pink-500/15 text-pink-600 border-pink-400/40 dark:text-pink-300'
                            : studyAccentPill
                        }`}
                      >
                        Tu posición
                      </span>
                      <FacultyBadge faculty={selfRankEntry.faculty} compact />
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {getActivityRankInfo(selfRankEntry.credits).title}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs sm:text-sm font-extrabold tabular-nums px-2.5 py-1 rounded-lg ${
                      isParty
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : `${studyAccentPill} border`
                    }`}
                  >
                    {selfRankEntry.credits} pts
                  </span>
                  {isModerator && (
                    <button
                      type="button"
                      onClick={() => openPointsEditor(selfRankEntry.key)}
                      aria-label={`Gestionar puntos de ${selfRankEntry.name}`}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white/90 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {rankedStudents.length > 5 && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRanking((prev) => !prev)}
                  className={`min-h-[40px] px-4 text-xs font-bold cursor-pointer hover:underline ${
                    isParty
                      ? 'text-pink-600 dark:text-amber-300'
                      : studyAccentText
                  }`}
                >
                  {showAllRanking
                    ? 'Ver solo Top 5'
                    : `Ver Top ${Math.min(10, rankedStudents.length)} completo`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Daily Comarca Carpools Bar */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-4 sm:p-5 ${
          isParty ? 'party-card-box animate-party-hero' : studyCardClass
        }`}
      >
        {isParty ? (
          <PartyCardConfetti burstKey={burstKey} seed={10} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={10} />
        )}

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2
              className={
                isParty
                  ? 'font-party font-bold text-lg sm:text-xl text-slate-900 inline-flex items-center gap-2'
                  : 'font-display font-bold text-base sm:text-lg text-slate-900 inline-flex items-center gap-2'
              }
            >
              <Car className={`w-4 h-4 ${isParty ? 'text-pink-500' : 'text-[#2563EB]'}`} />
              <span>Coche compartido diario desde la Comarca</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Trayectos diarios al campus desde La Línea, Los Barrios, San Roque y Tarifa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('trayectos')}
            className={`px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto ${
              isParty
                ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 font-party tracking-wide shadow-sm'
                : 'bg-[#2563EB] hover:bg-blue-700'
            }`}
          >
            <span>Ver todos los trayectos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeCarpools.map((ride) => {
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
              <div
                key={ride.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenDeepLink(target)}
                onKeyDown={makeCardKeyHandler(target)}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:-translate-y-0.5 hover:shadow-sm transition-all ${
                  isParty
                    ? 'border-amber-200/80 bg-white/75 dark:bg-slate-900/50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-bold text-slate-900 ${
                        isParty ? 'font-party text-sm' : ''
                      }`}
                    >
                      {ride.origin} → {ride.destination}
                    </span>
                    <FacultyBadge faculty={ride.authorFaculty} compact />
                  </div>
                  <p className="text-xs text-slate-500">
                    Ida {ride.departureTime} · Vuelta {ride.returnTime} · {ride.daysSummary}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`block text-xs font-bold tabular-nums ${
                      isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                    }`}
                  >
                    {isFull
                      ? 'Completo'
                      : `${availableSeats} ${
                          availableSeats === 1 ? 'plaza libre' : 'plazas libres'
                        }`}
                  </span>
                  <span className="block text-[11px] font-semibold text-slate-500 tabular-nums">
                    {takenSeats}/{totalSeats} ocupadas · {ride.fuelContribution}€
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Anonymous Suggestion Box at the Very Bottom of Inicio */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-4 sm:p-6 ${
          isParty ? 'party-card-box animate-party-hero' : studyCardClass
        }`}
      >
        {isParty ? (
          <PartyCardConfetti burstKey={burstKey} seed={15} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={15} />
        )}

        <div className="relative z-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2
                className={
                  isParty
                    ? 'font-party font-bold text-lg sm:text-xl text-slate-900 inline-flex items-center gap-2'
                    : 'font-display font-bold text-base sm:text-lg text-slate-900 inline-flex items-center gap-2'
                }
              >
                <MessageSquare className={`w-4 h-4 ${isParty ? 'text-pink-500' : studyAccentText}`} />
                <span>Buzón de Sugerencias Anónimo</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ayúdanos a mejorar UniLife Algeciras con ideas, cambios o nuevas funciones para el campus.
              </p>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0 self-start sm:self-auto">
              <Lock className="w-3.5 h-3.5" />
              <span>100% anónimo · Sin nombre ni ID</span>
            </span>
          </div>

          <form onSubmit={(e) => void handleSubmitSuggestion(e)} className="space-y-3">
            <textarea
              rows={3}
              minLength={5}
              maxLength={800}
              value={suggestionText}
              onChange={(e) => {
                setSuggestionText(e.target.value);
                if (suggestionSent) setSuggestionSent(false);
              }}
              placeholder="¿Qué mejorarías de UniLife Algeciras o qué te gustaría ver en el campus?"
              className="w-full rounded-xl border border-slate-200 bg-white/90 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-[11px] text-slate-500">
                Envío 100% anónimo: no guardamos ni mostramos tu nombre, correo ni identificador de usuario.{' '}
                <span className="tabular-nums font-semibold">({suggestionText.length}/800)</span>
              </p>

              <button
                type="submit"
                disabled={sendingSuggestion || suggestionText.trim().length < 5}
                className={`w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 shrink-0 transition-all ${
                  isParty
                    ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 font-party tracking-wide shadow-sm'
                    : studyAccentBg
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingSuggestion ? 'Enviando...' : 'Enviar sugerencia anónima'}</span>
              </button>
            </div>
          </form>

          {suggestionSent && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                ¡Gracias por tu aporte! Tu sugerencia anónima se ha guardado para que la revise el equipo de moderación.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Collaboration Trigger below Suggestion Box */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={handleOpenCollabModal}
          className={`group w-full sm:w-auto min-h-[46px] rounded-2xl border px-4 sm:px-5 py-3 flex items-center justify-center gap-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md ${
            isParty
              ? 'theme-card party-card-box border-amber-300/70 hover:border-pink-400 text-slate-800'
              : 'theme-card border-slate-200 hover:border-[#2563EB]/50 text-slate-700'
          }`}
        >
          <Handshake
            className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
              isParty ? 'text-pink-500' : studyAccentText
            }`}
          />
          <span>
            ¿Tienes algo que aportar?{' '}
            <span
              className={`font-bold underline decoration-2 underline-offset-4 ${
                isParty ? 'text-pink-600 dark:text-amber-300' : studyAccentText
              }`}
            >
              Colabora con nosotros
            </span>
          </span>
          <ArrowRight
            className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 ${
              isParty ? 'text-pink-500' : studyAccentText
            }`}
          />
        </button>
      </div>

      {/* Minimal Social Footer */}
      <footer className="mt-2 pt-5 pb-6 sm:pb-4 border-t border-slate-200/80 dark:border-slate-700/70 flex flex-col items-center gap-3 text-center">
        <p className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
          Síguenos en redes
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <a
            href="https://www.instagram.com/unilife.algeciras?bqrl=NHc3dXliYjZxcDdm"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram de UniLife Algeciras"
            className={`group theme-card inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 active:scale-[0.98] ${
              isParty
                ? 'border-amber-200/80 hover:border-pink-400 hover:text-pink-600 dark:hover:text-pink-400'
                : 'border-slate-200 hover:border-pink-400/70 hover:text-pink-600 dark:hover:text-pink-400'
            }`}
          >
            <Instagram className="w-4 h-4 text-pink-600 dark:text-pink-400 transition-transform duration-200 group-hover:scale-110 shrink-0" />
            <span>Instagram</span>
          </a>
          <a
            href="https://www.tiktok.com/@unilife.algeciras"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="TikTok de UniLife Algeciras"
            className={`group theme-card inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 active:scale-[0.98] ${
              isParty
                ? 'border-amber-200/80 hover:border-violet-400 hover:text-violet-600 dark:hover:text-white'
                : 'border-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="w-4 h-4 text-slate-800 dark:text-slate-100 transition-transform duration-200 group-hover:scale-110 shrink-0"
            >
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 3.14 15.7a6.34 6.34 0 0 0 10.82 4.48 6.27 6.27 0 0 0 1.86-4.48V8.69a8.26 8.26 0 0 0 4.84 1.56V6.81a4.85 4.85 0 0 1-1.07-.12Z" />
            </svg>
            <span>TikTok</span>
          </a>
        </div>
      </footer>

      {/* Collaboration Modal */}
      <Modal
        isOpen={collabModalOpen}
        onClose={() => !sendingCollab && setCollabModalOpen(false)}
        title="Colabora con UniLife Algeciras"
        maxWidthClass="max-w-lg"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            ¿Eres estudiante, delegado de curso, organizador de eventos o gestionas un local en Algeciras? Cuéntanos tu idea, propuesta o proyecto para hacerlo crecer juntos en el campus.
          </p>

          {collabSent && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800 font-semibold flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                ¡Propuesta recibida! El equipo de UniLife Algeciras la revisará cuanto antes.
              </span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitCollab(e)} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tu propuesta de colaboración
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                maxLength={1000}
                value={collabMessage}
                onChange={(e) => {
                  setCollabMessage(e.target.value);
                  if (collabSent) setCollabSent(false);
                }}
                placeholder="Cuéntanos brevemente qué ofreces o cómo te gustaría colaborar..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <p className="text-[11px] text-slate-500 mt-1 text-right tabular-nums">
                {collabMessage.length}/1000
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contacto opcional (Instagram o correo)
              </label>
              <input
                type="text"
                maxLength={120}
                value={collabContact}
                onChange={(e) => setCollabContact(e.target.value)}
                placeholder="Ej. @tu_instagram o correo@alum.uca.es (si deseas respuesta)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={sendingCollab}
                onClick={() => setCollabModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="submit"
                disabled={sendingCollab || collabMessage.trim().length < 5}
                className={`px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 transition-all ${
                  isParty
                    ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 font-party tracking-wide shadow-sm'
                    : studyAccentBg
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingCollab ? 'Enviando...' : 'Enviar propuesta'}</span>
              </button>
            </div>
          </form>

          {/* Direct Official Contact Channels */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <p className="text-xs font-bold text-slate-800">
              También puedes escribirnos directamente:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2 min-w-0">
                <a
                  href="mailto:unilifealgeciras@gmail.com"
                  className="flex items-center gap-2.5 min-w-0 group"
                >
                  <span className="w-8 h-8 rounded-lg bg-blue-500/12 border border-blue-500/25 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Correo electrónico
                    </span>
                    <span className="block text-xs font-bold text-slate-900 truncate group-hover:text-[#2563EB] group-hover:underline">
                      unilifealgeciras@gmail.com
                    </span>
                  </span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyCollabEmail()}
                  aria-label="Copiar correo electrónico"
                  title="Copiar correo"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-600">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              <a
                href="https://www.instagram.com/unilife.algeciras/"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-3 flex items-center justify-between gap-2 min-w-0 transition-colors group"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-pink-500/12 border border-pink-500/25 flex items-center justify-center shrink-0">
                    <Instagram className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Instagram oficial
                    </span>
                    <span className="block text-xs font-bold text-slate-900 truncate group-hover:text-pink-600">
                      @unilife.algeciras
                    </span>
                  </span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-pink-600 shrink-0" />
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
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Estudiante en el ranking
                </label>
                <select
                  value={editingStudent.key}
                  onChange={(e) => setEditingStudentKey(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800"
                >
                  {rankedStudents.map((s, idx) => (
                    <option key={s.key} value={s.key}>
                      #{idx + 1} · {s.name} ({s.credits} pts)
                    </option>
                  ))}
                </select>
              </div>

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
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      editPointsMode === m.id
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {editPointsMode === 'set' ? 'Nueva cantidad total de pts' : 'Cantidad de pts'}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[5, 10, 15, 25, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setEditPointsValue(amt)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                        editPointsValue === amt
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  required
                  value={editPointsValue}
                  onChange={(e) => setEditPointsValue(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Actual: <strong className="tabular-nums">{editingStudent.credits} pts</strong>
                </span>
                <span className="font-extrabold text-[#2563EB] tabular-nums">
                  Nuevo saldo: {computedPreviewCredits} pts
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingPoints}
                  onClick={() => setEditingStudentKey(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPoints}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingPoints ? 'Guardando...' : 'Guardar puntos'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </section>
  );
}
