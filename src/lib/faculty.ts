export type CanonicalFaculty =
  | 'ETSIA (Ingeniería)'
  | 'Enfermería (Getares)'
  | 'Derecho / ADE';

export const FACULTY_OPTIONS: CanonicalFaculty[] = [
  'ETSIA (Ingeniería)',
  'Enfermería (Getares)',
  'Derecho / ADE',
];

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
