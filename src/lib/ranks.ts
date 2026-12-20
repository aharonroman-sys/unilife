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

export interface ActivityRankInfo {
  title: 'Novato de 1º' | 'Veterano de Biblioteca' | 'RRPP del Campus';
  credits: number;
  nextTitle: string | null;
  nextThreshold: number | null;
  colorClass: string;
}

export function getActivityRankInfo(credits: number): ActivityRankInfo {
  const safeCredits = Math.max(0, Math.round(credits || 0));
  if (safeCredits >= 140) {
    return {
      title: 'RRPP del Campus',
      credits: safeCredits,
      nextTitle: null,
      nextThreshold: null,
      colorClass: 'text-amber-600',
    };
  }
  if (safeCredits >= 50) {
    return {
      title: 'Veterano de Biblioteca',
      credits: safeCredits,
      nextTitle: 'RRPP del Campus',
      nextThreshold: 140,
      colorClass: 'text-[#2563EB]',
    };
  }
  return {
    title: 'Novato de 1º',
    credits: safeCredits,
    nextTitle: 'Veterano de Biblioteca',
    nextThreshold: 50,
    colorClass: 'text-emerald-600',
  };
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
    gesturesSpent = 0,
    creditsManuallyAdjusted,
  } = params;
  const safeActivity = Math.max(0, Math.round(activityCredits || 0));
  const safeTickets = Math.max(0, Math.round(ticketPurchaseCredits || 0));
  const safeDeducted = Math.max(0, Math.round(totalPenaltiesDeducted || 0));
  const safeSpent = Math.max(0, Math.round(gesturesSpent || 0));

  // Derive strictly from persisted active non-seed items + confirmed ticket purchases
  // minus penalties and unlocked gestures (no create -> delete farming).
  const derivedBalance = Math.max(0, safeActivity + safeTickets - safeDeducted - safeSpent);

  if (creditsManuallyAdjusted && typeof storedCredits === 'number') {
    const safeStored = Math.max(0, Math.round(storedCredits));
    // Moderators may grant bonus points; deleteContentItem subtracts deleted item rewards directly.
    return safeStored;
  }

  return derivedBalance;
}

