import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  Car,
  Crown,
  ExternalLink,
  Flame,
  GraduationCap,
  Heart,
  Home,
  MapPin,
  Medal,
  PartyPopper,
  Sparkles,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { PARTY_EVENTS } from '../data/campusData';
import { CREDIT_REWARDS, getActivityRankInfo, SEEDED_ITEM_IDS } from '../lib/ranks';
import type {
  AppFocusMode,
  CarpoolRide,
  HousingListing,
  LeaderboardEntry,
  LocalSpot,
  Meetup,
  NavTab,
  StudyNote,
  Subject,
  SubjectReview,
  TutorOffer,
  UserProfile,
} from '../types/unilife';
import { FacultyBadge } from './FacultyBadge';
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
  displayCredits: number;
  leaderboard: LeaderboardEntry[];
  housing: HousingListing[];
  subjects: Subject[];
  reviews: SubjectReview[];
  notes: StudyNote[];
  meetups: Meetup[];
  spots: LocalSpot[];
  carpools: CarpoolRide[];
  tutors: TutorOffer[];
  favorites: string[];
  onToggleFavorite: (itemKey: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenAuth: () => void;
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

export function PortadaSection({
  focusMode,
  onChangeFocusMode,
  user,
  userProfile,
  displayCredits,
  leaderboard,
  housing,
  subjects,
  reviews,
  notes,
  meetups,
  spots,
  carpools,
  tutors,
  favorites,
  onToggleFavorite,
  onNavigate,
  onOpenAuth,
}: PortadaSectionProps) {
  const prevFocusModeRef = useRef<AppFocusMode>(focusMode);
  const [animPhase, setAnimPhase] = useState<ModeTitleAnimPhase>(
    focusMode === 'party' ? 'done' : 'idle'
  );
  const [burstKey, setBurstKey] = useState(0);
  const [studyKey, setStudyKey] = useState(0);
  const [showAllRanking, setShowAllRanking] = useState(false);

  const studyFacultyKey = getStudyFacultyThemeKey(userProfile?.faculty);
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

  const activeHousing = housing.filter((h) => h.status === 'active').slice(0, 3);
  const activeNotes = notes.filter((n) => n.status === 'active').slice(0, 3);
  const activeReviews = reviews.filter((r) => r.status === 'active').slice(0, 2);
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
        s.status === 'active' &&
        (s.category === 'Ocio nocturno' || s.category === 'Bares y tapas baratas')
    )
    .slice(0, 3);
  const activeCarpools = carpools.filter((c) => c.status === 'active').slice(0, 2);

  const findSubjectName = (subjectId: string) =>
    subjects.find((s) => s.id === subjectId)?.name || 'Asignatura UCA';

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

  if (user && userProfile && !userProfile.isBanned) {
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
      const seedKey = `seed:${cleanName.toLowerCase()}`;
      const existing = rankingMap.get(seedKey);
      if (existing) {
        existing.credits += reward;
      } else {
        rankingMap.set(seedKey, {
          key: seedKey,
          name: cleanName,
          faculty: authorFaculty || 'ETSIA (Ingeniería)',
          credits: reward,
          isRealAccount: false,
        });
      }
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
    if (h.status === 'active') {
      addContribution(h.id, h.isSeedPreview, h.userId, h.name, h.authorFaculty || h.faculty, CREDIT_REWARDS.housing);
    }
  }
  for (const s of spots) {
    if (s.status === 'active') {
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

  return (
    <section aria-label="Portada UniLife Algeciras" className="space-y-8">
      {/* Hero Banner */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6 ${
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
          <div className="flex flex-wrap items-center gap-2.5 min-h-[34px]">
            <div className="relative inline-flex items-center min-w-[146px] h-8">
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
                ? 'font-party text-2xl sm:text-3xl font-bold tracking-wide text-slate-900'
                : 'font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900'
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

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeFocusMode(focusMode === 'study' ? 'party' : 'study')}
            className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-all ${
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
            className={`px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-all ${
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
                {activeNotes.map((note, idx) => {
                  const favKey = `notes:${note.id}`;
                  const isFav = favorites.includes(favKey);
                  return (
                    <article
                      key={`${note.id}-${studyKey}`}
                      className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 flex items-start justify-between gap-3`}
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 1} />
                      <div className="relative z-10 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/12 text-[#2563EB]">
                            {note.type}
                          </span>
                          <FacultyBadge faculty={note.authorFaculty} compact />
                        </div>
                        <h3 className="font-bold text-sm text-slate-900 truncate">{note.title}</h3>
                        <p className="text-xs text-slate-500 truncate">
                          {findSubjectName(note.subjectId)} · Por {note.author}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(favKey)}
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
                })}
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
                {activeReviews.map((rev, idx) => {
                  const att = rev.attendanceImportance ?? 3;
                  const req = rev.notesRequired ?? 4;
                  return (
                    <article
                      key={`${rev.id}-${studyKey}`}
                      className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 space-y-2.5`}
                    >
                      <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 4} />
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-600">
                              Examen mañana · {findSubjectName(rev.subjectId)}
                            </span>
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
                })}

                {studyMeetups.map((m, idx) => (
                  <article
                    key={`${m.id}-${studyKey}`}
                    className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 flex items-center justify-between gap-3`}
                  >
                    <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 6} />
                    <div className="relative z-10 min-w-0">
                      <span className="text-[11px] font-semibold text-[#2563EB]">
                        Grupo de biblioteca · {m.datetime}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 truncate">{m.title}</h3>
                      <p className="text-xs text-slate-500 truncate">{m.location}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('quedadas')}
                      className="relative z-10 px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Ver plan
                    </button>
                  </article>
                ))}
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
                return (
                  <article
                    key={`${item.id}-${studyKey}`}
                    className={`relative overflow-hidden theme-card ${studyCardClass} rounded-2xl border p-4 space-y-2.5`}
                  >
                    <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={studyKey} seed={idx + 7} />
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-600">
                        {item.type === 'seeking' ? 'Buscando piso' : 'Habitación libre'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(favKey)}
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
                      <FacultyBadge faculty={item.authorFaculty || item.faculty} compact />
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
        </div>
      ) : (
        /* MODE: PARTY */
        <div className="space-y-8">
          {/* Fourvenues Event Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-party font-bold text-xl text-slate-900 inline-flex items-center gap-2">
                <Ticket className="w-5 h-5 text-pink-500" />
                <span>Fiestas universitarias y entradas</span>
              </h2>
              <span className="font-party text-xs font-semibold text-pink-600 dark:text-amber-300">
                Algeciras &amp; Campo de Gibraltar
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PARTY_EVENTS.map((ev, idx) => (
                <article
                  key={`${ev.id}-${burstKey}`}
                  style={{ animationDelay: `${idx * 65}ms` }}
                  className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border p-5 flex flex-col justify-between gap-4"
                >
                  <PartyCardConfetti burstKey={burstKey} seed={idx + 1} />

                  <div className="relative z-10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className="font-party px-2.5 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300">
                        {ev.statusTag}
                      </span>
                      <span className="text-slate-600 tabular-nums">{ev.dateLabel}</span>
                    </div>
                    <h3 className="font-party font-bold text-lg text-slate-900 leading-snug">
                      {ev.title}
                    </h3>
                    <p className="text-xs font-semibold text-pink-600 dark:text-amber-300 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{ev.venue}</span>
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{ev.description}</p>
                  </div>

                  <div className="relative z-10 pt-3 border-t border-amber-200/70 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">{ev.zone}</span>
                      <span className="font-party font-bold text-sm text-slate-900">{ev.priceLabel}</span>
                    </div>
                    <a
                      href={ev.fourvenuesUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white font-party text-xs font-bold tracking-wide flex items-center justify-center gap-2 shadow-sm transition-all"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Comprar en Fourvenues</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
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
                {partyMeetups.map((m, idx) => (
                  <article
                    key={`${m.id}-${burstKey}`}
                    style={{ animationDelay: `${(idx + 3) * 60}ms` }}
                    className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border p-4 space-y-2"
                  >
                    <PartyCardConfetti burstKey={burstKey} seed={idx + 4} />
                    <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                      <span className="font-party font-semibold text-pink-600 dark:text-amber-300">
                        {m.category}
                      </span>
                      <span className="font-semibold text-emerald-600 tabular-nums">
                        {m.attendeesCount}/{m.maxSpots} plazas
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
                ))}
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
                {partySpots.map((spot, idx) => (
                  <article
                    key={`${spot.id}-${burstKey}`}
                    style={{ animationDelay: `${(idx + 5) * 60}ms` }}
                    className="relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border p-4 space-y-1.5"
                  >
                    <PartyCardConfetti burstKey={burstKey} seed={idx + 7} />
                    <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className="font-party text-emerald-600">{spot.badge}</span>
                      <span className="font-mono text-slate-600">{spot.price}</span>
                    </div>
                    <h3 className="relative z-10 font-party font-bold text-base text-slate-900">
                      {spot.name}
                    </h3>
                    <p className="relative z-10 text-xs text-slate-600">
                      {spot.barrio} · {spot.description}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UniLife Credits Ranking (shown in both Study and Party modes, adapting to active mode aesthetic) */}
      <div
        className={`relative overflow-hidden theme-card rounded-2xl border p-5 sm:p-6 ${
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
                <span>Ranking de Créditos UniLife</span>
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
              Gana créditos ayudando al campus: +25 apuntes · +20 quedadas, clases o coche · +15 reseñas o pisos · +10 guía.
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
                Tu puesto: #{selfRankIndex + 1} · {selfRankEntry.credits} cr.
              </span>
            )}
            <button
              type="button"
              onClick={() => (user ? onNavigate('perfil') : onOpenAuth())}
              className={`px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                isParty
                  ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 font-party tracking-wide shadow-sm'
                  : studyAccentBg
              }`}
            >
              <span>{user ? 'Ver mis créditos' : 'Entrar y sumar créditos'}</span>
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
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${rowSurface} ${selfRing}`}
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

                  <div className="flex items-center gap-3 shrink-0">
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
                      {student.credits} cr.
                    </span>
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
                <span
                  className={`text-xs sm:text-sm font-extrabold tabular-nums px-2.5 py-1 rounded-lg shrink-0 ${
                    isParty
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : `${studyAccentPill} border`
                  }`}
                >
                  {selfRankEntry.credits} cr.
                </span>
              </div>
            )}

            {rankedStudents.length > 5 && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRanking((prev) => !prev)}
                  className={`text-xs font-bold cursor-pointer hover:underline ${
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
        className={`relative overflow-hidden theme-card rounded-2xl border p-5 ${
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
          {activeCarpools.map((ride) => (
            <div
              key={ride.id}
              className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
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
                <span className="block text-xs font-bold text-emerald-600 tabular-nums">
                  {ride.seatsAvailable} plazas
                </span>
                <span className="block text-[11px] font-semibold text-slate-500 tabular-nums">
                  {ride.fuelContribution}€ aporte
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
