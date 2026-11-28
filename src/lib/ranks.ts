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
