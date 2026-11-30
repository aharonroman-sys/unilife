import type { Subject } from '../types/unilife';

export type CanonicalFaculty =
  | 'ETSIA (Ingeniería)'
  | 'Enfermería (Getares)'
  | 'Derecho / ADE';

export const FACULTY_OPTIONS: CanonicalFaculty[] = [
  'ETSIA (Ingeniería)',
  'Enfermería (Getares)',
  'Derecho / ADE',
];

export interface DegreeGroup {
  label: string;
  faculty: CanonicalFaculty;
  degrees: string[];
}

export const DEGREE_GROUPS: DegreeGroup[] = [
  {
    label: 'ETSIA · Ingenierías',
    faculty: 'ETSIA (Ingeniería)',
    degrees: [
      'Ingeniería Mecánica',
      'Ingeniería Eléctrica',
      'Ingeniería Electrónica Industrial',
      'Ingeniería en Tecnologías Industriales',
      'Ingeniería Civil',
      'Ingeniería en Energías Renovables',
    ],
  },
  {
    label: 'Facultad de Enfermería (Getares)',
    faculty: 'Enfermería (Getares)',
    degrees: ['Grado en Enfermería'],
  },
  {
    label: 'Derecho y Relaciones Laborales',
    faculty: 'Derecho / ADE',
    degrees: [
      'Grado en Derecho',
      'Grado en Relaciones Laborales y RRHH',
      'Doble Grado Derecho-RRLL',
    ],
  },
  {
    label: 'Empresa · Campus Bahía de Algeciras',
    faculty: 'Derecho / ADE',
    degrees: ['Administración y Dirección de Empresas (ADE)'],
  },
];

export const ALL_DEGREES: string[] = DEGREE_GROUPS.flatMap((g) => g.degrees);

export function resolveFacultyFromDegree(degree?: string | null): CanonicalFaculty {
  const clean = (degree || '').trim();
  const group = DEGREE_GROUPS.find((g) => g.degrees.includes(clean));
  if (group) return group.faculty;
  return resolveFacultyMeta(clean).label;
}

export function normalizeDegreeName(raw?: string | null): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function resolveItemDegrees(
  itemDegrees?: string[],
  subjects?: Subject[],
  subjectId?: string
): string[] {
  if (Array.isArray(itemDegrees) && itemDegrees.length > 0) {
    return itemDegrees;
  }
  if (subjectId && subjects && subjects.length > 0) {
    const subj = subjects.find((s) => s.id === subjectId);
    if (subj && Array.isArray(subj.degrees) && subj.degrees.length > 0) {
      return subj.degrees;
    }
  }
  return [];
}

export function doesAcademicItemMatchDegree(
  userDegree?: string | null,
  itemDegrees?: string[],
  subjects?: Subject[],
  subjectId?: string
): boolean {
  const normalizedUser = normalizeDegreeName(userDegree);
  if (!normalizedUser) return false;

  const resolved = resolveItemDegrees(itemDegrees, subjects, subjectId);
  if (resolved.length === 0) return false;

  return resolved.some((d) => normalizeDegreeName(d) === normalizedUser);
}

export function formatDegreeShortLabel(degree: string): string {
  if (degree === 'Administración y Dirección de Empresas (ADE)') return 'ADE';
  if (degree === 'Grado en Relaciones Laborales y RRHH') return 'Relaciones Laborales';
  if (degree === 'Grado en Enfermería') return 'Enfermería';
  if (degree === 'Grado en Derecho') return 'Derecho';
  return degree;
}

export interface FacultyMeta {
  label: CanonicalFaculty;
  shortLabel: string;
  badgeStyle: string;
  dotColor: string;
}

export function resolveFacultyMeta(raw?: string | null): FacultyMeta {
  const lower = (raw || '').toLowerCase();

  if (lower.includes('enferm') || lower.includes('getares')) {
    return {
      label: 'Enfermería (Getares)',
      shortLabel: 'Enfermería · Getares',
      badgeStyle: 'text-emerald-700 bg-emerald-500/12 border-emerald-500/25',
      dotColor: '#10B981',
    };
  }

  if (
    lower.includes('derecho') ||
    lower.includes('rrll') ||
    lower.includes('ade') ||
    lower.includes('empresa') ||
    lower.includes('relaciones')
  ) {
    return {
      label: 'Derecho / ADE',
      shortLabel: 'Derecho / ADE',
      badgeStyle: 'text-amber-700 bg-amber-500/12 border-amber-500/25',
      dotColor: '#D97706',
    };
  }

  return {
    label: 'ETSIA (Ingeniería)',
    shortLabel: 'ETSIA · Ingeniería',
    badgeStyle: 'text-blue-600 bg-blue-500/12 border-blue-500/25',
    dotColor: '#2563EB',
  };
}

