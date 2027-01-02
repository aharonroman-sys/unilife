import {
  SEED_CARPOOLS,
  SEED_HOUSING,
  SEED_MEETUPS,
  SEED_NOTES,
  SEED_REVIEWS,
  SEED_SPOTS,
  SEED_TUTORS,
} from '../data/campusData';
import type {
  CarpoolRide,
  HousingListing,
  LocalSpot,
  Meetup,
  ReputationLevelId,
  StudyNote,
  SubjectReview,
  TutorOffer,
} from '../types/unilife';

export interface CareerRankInfo {
  tier: 1 | 2 | 3 | 4 | 5;
  name: 'Novato' | 'Veterano' | 'Curtido' | 'Profesional' | 'Rango Dios';
  careerYear: number;
  yearLabel: string;
  shortYearLabel: string;
  badgeText: string;
  description: string;
  nextRankName: string | null;
  nextRankYear: number | null;
  badgeClass: string;
  cardBorderClass: string;
  accentClass: string;
}

export const RANK_LADDER: Array<{
  tier: 1 | 2 | 3 | 4 | 5;
  minYear: number;
  yearTag: string;
  name: CareerRankInfo['name'];
  summary: string;
}> = [
  { tier: 1, minYear: 1, yearTag: '1er año', name: 'Novato', summary: 'Recién llegado al campus' },
  { tier: 2, minYear: 2, yearTag: '2º año', name: 'Veterano', summary: 'Ya dominas la facultad' },
  { tier: 3, minYear: 3, yearTag: '3er año', name: 'Curtido', summary: 'Superviviente de mil parciales' },
  { tier: 4, minYear: 4, yearTag: '4º año', name: 'Profesional', summary: 'En la recta final del grado' },
  { tier: 5, minYear: 5, yearTag: '5º+ año', name: 'Rango Dios', summary: 'Leyenda absoluta del campus' },
];

/**
 * Academic year in Spain starts in September (month index 8, 0-based).
 * E.g. Nov 2026 -> 2026 (curso 2026/27); Feb 2027 -> 2026 (curso 2026/27).
 */
export function getCurrentAcademicYear(now: Date = new Date()): number {
  const year = now.getFullYear();
  return now.getMonth() >= 8 ? year : year - 1;
}

export function formatAcademicCourse(academicYear: number): string {
  const nextShort = String((academicYear + 1) % 100).padStart(2, '0');
  return `${academicYear}/${nextShort}`;
}

export function careerStartYearFromCurrentYear(
  careerYear: number,
  now: Date = new Date()
): number {
  const safeYear = Math.min(15, Math.max(1, Math.round(careerYear || 1)));
  return getCurrentAcademicYear(now) - safeYear + 1;
}

export function getCareerYearFromStart(
  careerStartAcademicYear?: number,
  now: Date = new Date()
): number {
  if (!careerStartAcademicYear || !Number.isFinite(careerStartAcademicYear)) {
    return 1;
  }
  return Math.max(1, getCurrentAcademicYear(now) - careerStartAcademicYear + 1);
}

export function formatOrdinalYear(careerYear: number): string {
  const y = Math.max(1, Math.round(careerYear));
  if (y === 1) return '1er año';
  if (y === 3) return '3er año';
  return `${y}º año`;
}

export function getCareerRankInfo(careerYear: number): CareerRankInfo {
  const safeYear = Math.max(1, Math.round(careerYear || 1));
  const yearLabel = formatOrdinalYear(safeYear);
  const shortYearLabel = `${safeYear}º`;

  if (safeYear === 1) {
    return {
      tier: 1,
      name: 'Novato',
      careerYear: safeYear,
      yearLabel,
      shortYearLabel,
      badgeText: `Novato · ${shortYearLabel}`,
      description: 'Primer año en la carrera. El contador subirá automáticamente cada septiembre.',
      nextRankName: 'Veterano',
      nextRankYear: 2,
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      cardBorderClass: 'border-slate-200 bg-slate-50/70',
      accentClass: 'text-slate-700',
    };
  }

  if (safeYear === 2) {
    return {
      tier: 2,
      name: 'Veterano',
      careerYear: safeYear,
      yearLabel,
      shortYearLabel,
      badgeText: `Veterano · ${shortYearLabel}`,
      description: 'Segundo año de carrera. Ya conoces todos los trucos del campus.',
      nextRankName: 'Curtido',
      nextRankYear: 3,
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      cardBorderClass: 'border-sky-200 bg-sky-50/50',
      accentClass: 'text-sky-700',
    };
  }

  if (safeYear === 3) {
    return {
      tier: 3,
      name: 'Curtido',
      careerYear: safeYear,
      yearLabel,
      shortYearLabel,
      badgeText: `Curtido · ${shortYearLabel}`,
      description: 'Tercer año de carrera. Curtido entre prácticas, apuntes y convocatorias.',
      nextRankName: 'Profesional',
      nextRankYear: 4,
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      cardBorderClass: 'border-indigo-200 bg-indigo-50/50',
      accentClass: 'text-indigo-700',
    };
  }

  if (safeYear === 4) {
    return {
      tier: 4,
      name: 'Profesional',
      careerYear: safeYear,
      yearLabel,
      shortYearLabel,
      badgeText: `Profesional · ${shortYearLabel}`,
      description: 'Cuarto año de carrera. Nivel profesional a un paso de graduarte.',
      nextRankName: 'Rango Dios',
      nextRankYear: 5,
      badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
      cardBorderClass: 'border-violet-200 bg-violet-50/50',
      accentClass: 'text-violet-700',
    };
  }

  return {
    tier: 5,
    name: 'Rango Dios',
    careerYear: safeYear,
    yearLabel,
    shortYearLabel,
    badgeText: `Rango Dios · ${shortYearLabel}`,
    description: `${yearLabel} en la carrera. Máxima jerarquía universitaria hasta tu graduación.`,
    nextRankName: null,
    nextRankYear: null,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    cardBorderClass: 'border-amber-200 bg-amber-50/60',
    accentClass: 'text-amber-700',
  };
}

export const CREDIT_REWARDS = {
  note: 25,
  review: 15,
  meetup: 20,
  housing: 15,
  carpool: 20,
  spot: 10,
  tutor: 20,
} as const;

export interface ReputationLevelDef {
  id: ReputationLevelId;
  tier: 1 | 2 | 3 | 4 | 5;
  title: 'Novato' | 'Veterano' | 'Jefe de facultad' | 'Leyenda' | 'Mito de Algeciras';
  minCredits: number;
  unlockSummary: string;
  colorClass: string;
  badgeBgClass: string;
  accentHex: string;
}

export const REPUTATION_LEVELS: ReputationLevelDef[] = [
  {
    id: 'novato',
    tier: 1,
    title: 'Novato',
    minCredits: 0,
    unlockSummary: '13 personajes base disponibles',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeBgClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/35',
    accentHex: '#10B981',
  },
  {
    id: 'veterano',
    tier: 2,
    title: 'Veterano',
    minCredits: 1500,
    unlockSummary: 'Robot y Alien',
    colorClass: 'text-sky-600 dark:text-sky-400',
    badgeBgClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/35',
    accentHex: '#38BDF8',
  },
  {
    id: 'jefe_facultad',
    tier: 3,
    title: 'Jefe de facultad',
    minCredits: 3000,
    unlockSummary: 'Caballero',
    colorClass: 'text-violet-600 dark:text-violet-400',
    badgeBgClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-400/35',
    accentHex: '#A855F7',
  },
  {
    id: 'leyenda',
    tier: 4,
    title: 'Leyenda',
    minCredits: 6000,
    unlockSummary: 'Zombi',
    colorClass: 'text-fuchsia-600 dark:text-fuchsia-400',
    badgeBgClass: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-400/35',
    accentHex: '#EC4899',
  },
  {
    id: 'mito_algeciras',
    tier: 5,
    title: 'Mito de Algeciras',
    minCredits: 10000,
    unlockSummary: 'Corona dorada y peana dorada para cualquier personaje',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeBgClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-400/45',
    accentHex: '#F59E0B',
  },
];

export interface ActivityRankInfo {
  id: ReputationLevelId;
  tier: 1 | 2 | 3 | 4 | 5;
  title: ReputationLevelDef['title'];
  credits: number;
  currentFloor: number;
  nextTitle: ReputationLevelDef['title'] | null;
  nextThreshold: number | null;
  nextUnlockSummary: string | null;
  pointsToNext: number;
  progressPct: number;
  hasGoldenCrown: boolean;
  colorClass: string;
  badgeBgClass: string;
  accentHex: string;
}

export function getReputationLevelInfo(credits: number): ActivityRankInfo {
  const safeCredits = Math.max(0, Math.round(Number(credits) || 0));
  let currentIdx = 0;
  for (let i = REPUTATION_LEVELS.length - 1; i >= 0; i--) {
    if (safeCredits >= REPUTATION_LEVELS[i].minCredits) {
      currentIdx = i;
      break;
    }
  }
  const current = REPUTATION_LEVELS[currentIdx];
  const next = REPUTATION_LEVELS[currentIdx + 1] || null;
  const span = next ? Math.max(1, next.minCredits - current.minCredits) : 1;
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((safeCredits - current.minCredits) / span) * 100)))
    : 100;

  return {
    id: current.id,
    tier: current.tier,
    title: current.title,
    credits: safeCredits,
    currentFloor: current.minCredits,
    nextTitle: next ? next.title : null,
    nextThreshold: next ? next.minCredits : null,
    nextUnlockSummary: next ? next.unlockSummary : null,
    pointsToNext: next ? Math.max(0, next.minCredits - safeCredits) : 0,
    progressPct,
    hasGoldenCrown: safeCredits >= 10000,
    colorClass: current.colorClass,
    badgeBgClass: current.badgeBgClass,
    accentHex: current.accentHex,
  };
}

export function getActivityRankInfo(credits: number): ActivityRankInfo {
  return getReputationLevelInfo(credits);
}

export const SEEDED_ITEM_IDS = new Set<string>([
  ...SEED_HOUSING.map((x) => x.id),
  ...SEED_REVIEWS.map((x) => x.id),
  ...SEED_NOTES.map((x) => x.id),
  ...SEED_MEETUPS.map((x) => x.id),
  ...SEED_SPOTS.map((x) => x.id),
  ...SEED_TUTORS.map((x) => x.id),
  ...SEED_CARPOOLS.map((x) => x.id),
]);

export function computeUserActivityCreditsMap(data: {
  notes: StudyNote[];
  meetups: Meetup[];
  carpools: CarpoolRide[];
  tutors: TutorOffer[];
  reviews: SubjectReview[];
  housing: HousingListing[];
  spots: LocalSpot[];
}): Map<string, number> {
  const totals = new Map<string, number>();
  const add = (
    items: { id: string; userId: string; status: string; isSeedPreview?: boolean; authorRole?: string }[],
    reward: number
  ) => {
    for (const item of items) {
      if (item.status !== 'active' && item.status !== 'approved') continue;
      if (item.authorRole === 'business') continue;
      if (item.isSeedPreview || SEEDED_ITEM_IDS.has(item.id)) continue;
      if (!item.userId) continue;
      totals.set(item.userId, (totals.get(item.userId) || 0) + reward);
    }
  };

  add(data.notes, CREDIT_REWARDS.note);
  add(data.meetups, CREDIT_REWARDS.meetup);
  add(data.carpools, CREDIT_REWARDS.carpool);
  add(data.tutors, CREDIT_REWARDS.tutor);
  add(data.reviews, CREDIT_REWARDS.review);
  add(data.housing, CREDIT_REWARDS.housing);
  add(data.spots, CREDIT_REWARDS.spot);
  return totals;
}

export function getItemCreditReward(
  colName: string,
  data?: { status?: string; authorRole?: string }
): number {
  if (!data) return 0;
  if (data.status !== 'active' && data.status !== 'approved') return 0;
  if (data.authorRole === 'business') return 0;
  switch (colName) {
    case 'notes':
      return CREDIT_REWARDS.note;
    case 'meetups':
      return CREDIT_REWARDS.meetup;
    case 'carpools':
      return CREDIT_REWARDS.carpool;
    case 'tutors':
      return CREDIT_REWARDS.tutor;
    case 'reviews':
      return CREDIT_REWARDS.review;
    case 'housing':
      return CREDIT_REWARDS.housing;
    case 'spots':
      return CREDIT_REWARDS.spot;
    default:
      return 0;
  }
}

export const DEFAULT_TICKET_PURCHASE_POINTS = 50;
export const MIN_TICKET_PURCHASE_POINTS = 0;
export const MAX_TICKET_PURCHASE_POINTS = 1000;

export function sanitizeTicketPurchasePoints(
  raw: unknown,
  fallback: number = DEFAULT_TICKET_PURCHASE_POINTS
): number {
  const num = typeof raw === 'string' ? Number(raw.trim().replace(',', '.')) : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(MAX_TICKET_PURCHASE_POINTS, Math.max(MIN_TICKET_PURCHASE_POINTS, Math.round(num)));
}

export function resolveRealUserCredits(params: {
  storedCredits?: number;
  activityCredits: number;
  ticketPurchaseCredits?: number;
  totalPenaltiesDeducted: number;
  gesturesSpent?: number;
  creditsManuallyAdjusted?: boolean;
}): number {
  const {
    storedCredits,
    activityCredits,
    ticketPurchaseCredits = 0,
    totalPenaltiesDeducted,
    creditsManuallyAdjusted,
  } = params;
  const safeActivity = Math.max(0, Math.round(activityCredits || 0));
  const safeTickets = Math.max(0, Math.round(ticketPurchaseCredits || 0));
  const safeDeducted = Math.max(0, Math.round(totalPenaltiesDeducted || 0));

  // Points are pure reputation and are never spent on avatars or unlocks.
  const derivedBalance = Math.max(0, safeActivity + safeTickets - safeDeducted);

  if (creditsManuallyAdjusted && typeof storedCredits === 'number') {
    const safeStored = Math.max(0, Math.round(storedCredits));
    // Moderators may grant bonus points; deleteContentItem subtracts deleted item rewards directly.
    return safeStored;
  }

  return derivedBalance;
}

