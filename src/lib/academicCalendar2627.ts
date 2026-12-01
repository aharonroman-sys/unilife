import { normalizeDegreeName } from './faculty';

export type CalendarGroupId = 'A' | 'B' | 'C';

export interface CalendarGroupMeta {
  id: CalendarGroupId;
  label: string;
  shortLabel: string;
}

export interface NonTeachingRule {
  id: string;
  scope: 'common' | CalendarGroupId;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive)
  reason: string;
}

export interface ResolvedNonTeachingDay {
  date: string;
  reason: string;
  scope: 'common' | CalendarGroupId;
  scopeLabel: string;
  isRange: boolean;
  allReasons: string[];
}

export const CALENDAR_GROUPS: Record<CalendarGroupId, CalendarGroupMeta> = {
  A: {
    id: 'A',
    label: 'Grupo A · ADE e Ingenierías (ETSIA)',
    shortLabel: 'ADE e Ingenierías',
  },
  B: {
    id: 'B',
    label: 'Grupo B · Derecho y Relaciones Laborales',
    shortLabel: 'Derecho y RRLL',
  },
  C: {
    id: 'C',
    label: 'Grupo C · Enfermería',
    shortLabel: 'Enfermería',
  },
};

export const ACADEMIC_2627_NON_TEACHING_RULES: NonTeachingRule[] = [
  // A) Festivos y períodos no lectivos COMUNES a los 3 grupos
  {
    id: 'common-hispanidad',
    scope: 'common',
    startDate: '2026-10-12',
    endDate: '2026-10-12',
    reason: 'Día de la Hispanidad (Fiesta Nacional)',
  },
  {
    id: 'common-todos-santos',
    scope: 'common',
    startDate: '2026-11-02',
    endDate: '2026-11-02',
    reason: 'Día siguiente a Todos los Santos (Festivo)',
  },
  {
    id: 'common-constitucion',
    scope: 'common',
    startDate: '2026-12-07',
    endDate: '2026-12-07',
    reason: 'Día siguiente al Día de la Constitución (Festivo)',
  },
  {
    id: 'common-inmaculada',
    scope: 'common',
    startDate: '2026-12-08',
    endDate: '2026-12-08',
    reason: 'Día de la Inmaculada Concepción (Fiesta Nacional)',
  },
  {
    id: 'common-navidad',
    scope: 'common',
    startDate: '2026-12-23',
    endDate: '2027-01-06',
    reason: 'Vacaciones de Navidad',
  },
  {
    id: 'common-campus-algeciras',
    scope: 'common',
    startDate: '2027-02-26',
    endDate: '2027-02-26',
    reason: 'Festividad del Campus Bahía de Algeciras',
  },
  {
    id: 'common-andalucia',
    scope: 'common',
    startDate: '2027-03-01',
    endDate: '2027-03-01',
    reason: 'Día siguiente al Día de Andalucía (Festivo)',
  },
  {
    id: 'common-semana-santa',
    scope: 'common',
    startDate: '2027-03-21',
    endDate: '2027-03-28',
    reason: 'Vacaciones de Semana Santa',
  },
  {
    id: 'common-trabajo',
    scope: 'common',
    startDate: '2027-05-01',
    endDate: '2027-05-01',
    reason: 'Fiesta del Trabajo',
  },
  {
    id: 'common-feria-local',
    scope: 'common',
    startDate: '2027-06-23',
    endDate: '2027-06-23',
    reason: 'Festivo local en Algeciras (Feria Real)',
  },
  {
    id: 'common-verano',
    scope: 'common',
    startDate: '2027-08-01',
    endDate: '2027-08-31',
    reason: 'Vacaciones de verano',
  },

  // B) Específicos Grupo A (ADE e Ingenierías - ETSIA)
  {
    id: 'a-apertura-2627',
    scope: 'A',
    startDate: '2026-10-01',
    endDate: '2026-10-01',
    reason: 'Solemne Acto de Apertura del Curso Académico 2026/27',
  },
  {
    id: 'a-santo-tomas',
    scope: 'A',
    startDate: '2027-01-28',
    endDate: '2027-01-28',
    reason: 'Festividad de Santo Tomás de Aquino (No lectivo ETSIA)',
  },
  {
    id: 'a-feria-real',
    scope: 'A',
    startDate: '2027-06-21',
    endDate: '2027-06-27',
    reason: 'Vacaciones Feria Real de Algeciras',
  },

  // C) Específicos Grupo B (Derecho y Relaciones Laborales)
  {
    id: 'b-prep-1c',
    scope: 'B',
    startDate: '2027-01-14',
    endDate: '2027-01-17',
    reason: 'Días sin docencia (Preparación de exámenes 1er cuatrimestre)',
  },
  {
    id: 'b-san-raimundo',
    scope: 'B',
    startDate: '2027-01-22',
    endDate: '2027-01-22',
    reason: 'Festividad de San Raimundo de Peñafort (Patrón de Derecho)',
  },
  {
    id: 'b-prep-2c',
    scope: 'B',
    startDate: '2027-05-24',
    endDate: '2027-05-31',
    reason: 'Días sin docencia (Preparación de exámenes 2º cuatrimestre)',
  },
  {
    id: 'b-feria-real',
    scope: 'B',
    startDate: '2027-06-21',
    endDate: '2027-06-27',
    reason: 'Período inhábil académico: Feria Real de Algeciras',
  },

  // D) Específicos Grupo C (Enfermería)
  {
    id: 'c-bienvenida',
    scope: 'C',
    startDate: '2026-09-22',
    endDate: '2026-09-22',
    reason: 'Jornada de Bienvenida 1er curso (Proyecto Acompáñame)',
  },
  {
    id: 'c-entre-semestres',
    scope: 'C',
    startDate: '2027-02-08',
    endDate: '2027-02-08',
    reason: 'Día no lectivo entre semestres (Fin 1er semestre / Inicio 2º)',
  },
  {
    id: 'c-feria-real',
    scope: 'C',
    startDate: '2027-06-21',
    endDate: '2027-06-25',
    reason: 'Feria Real de Algeciras (Centro cerrado en horario de tarde)',
  },
];

export function resolveAcademicCalendarGroup(degree?: string | null): CalendarGroupMeta | null {
  const normalized = normalizeDegreeName(degree);
  if (!normalized) return null;

  if (normalized.includes('enferm')) {
    return CALENDAR_GROUPS.C;
  }

  if (
    normalized.includes('derecho') ||
    normalized.includes('relaciones laborales') ||
    normalized.includes('rrll')
  ) {
    return CALENDAR_GROUPS.B;
  }

  if (
    normalized.includes('ingenier') ||
    normalized.includes('etsia') ||
    normalized.includes('ade') ||
    normalized.includes('administracion y direccion de empresas')
  ) {
    return CALENDAR_GROUPS.A;
  }

  return null;
}

function resolveScopeLabel(scope: 'common' | CalendarGroupId): string {
  if (scope === 'common') return 'Festivo común UCA · Campus Bahía de Algeciras';
  return CALENDAR_GROUPS[scope].label;
}

export function getNonTeachingDayForDate(
  isoDate: string,
  degree?: string | null
): ResolvedNonTeachingDay | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;

  const group = resolveAcademicCalendarGroup(degree);
  const matching = ACADEMIC_2627_NON_TEACHING_RULES.filter((rule) => {
    if (isoDate < rule.startDate || isoDate > rule.endDate) return false;
    if (rule.scope === 'common') return true;
    return group ? rule.scope === group.id : false;
  });

  if (matching.length === 0) return null;

  // Prefer single-day official/common highlight when overlapping a multi-day range (e.g. 2027-06-23)
  const sorted = [...matching].sort((a, b) => {
    const aSpan = a.startDate === a.endDate ? 0 : 1;
    const bSpan = b.startDate === b.endDate ? 0 : 1;
    if (aSpan !== bSpan) return aSpan - bSpan;
    if (a.scope === 'common' && b.scope !== 'common') return -1;
    if (a.scope !== 'common' && b.scope === 'common') return 1;
    return 0;
  });

  const primary = sorted[0];
  const allReasons = Array.from(new Set(sorted.map((r) => r.reason)));

  return {
    date: isoDate,
    reason: primary.reason,
    scope: primary.scope,
    scopeLabel: resolveScopeLabel(primary.scope),
    isRange: primary.startDate !== primary.endDate,
    allReasons,
  };
}

export function addDaysToISODate(isoDate: string, daysToAdd: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2] + daysToAdd);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getUpcomingNonTeachingDay(
  fromIsoDate: string,
  degree?: string | null,
  withinDays = 3
): ResolvedNonTeachingDay | null {
  for (let offset = 1; offset <= withinDays; offset++) {
    const candidateIso = addDaysToISODate(fromIsoDate, offset);
    const match = getNonTeachingDayForDate(candidateIso, degree);
    if (match) return match;
  }
  return null;
}

export function getNonTeachingDaysInMonth(
  year: number,
  monthIndex0: number,
  degree?: string | null
): Map<string, ResolvedNonTeachingDay> {
  const map = new Map<string, ResolvedNonTeachingDay>();
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(d).padStart(
      2,
      '0'
    )}`;
    const resolved = getNonTeachingDayForDate(iso, degree);
    if (resolved) {
      map.set(iso, resolved);
    }
  }
  return map;
}

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export function formatShortSpanishDayMonth(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const monthLabel = SHORT_MONTHS_ES[parts[1] - 1] || '';
  return `${parts[2]} ${monthLabel}`.trim();
}
