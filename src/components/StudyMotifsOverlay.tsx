import type { CanonicalFaculty } from '../lib/faculty';

export type StudyFacultyThemeKey = 'etsia' | 'enfermeria' | 'derecho';

export function getStudyFacultyThemeKey(faculty?: string | null): StudyFacultyThemeKey {
  const lower = (faculty || '').toLowerCase();
  if (lower.includes('enferm') || lower.includes('getares')) return 'enfermeria';
  if (
    lower.includes('derecho') ||
    lower.includes('rrll') ||
    lower.includes('ade') ||
    lower.includes('relaciones')
  ) {
    return 'derecho';
  }
  return 'etsia';
}

export function getStudyFacultyLabel(key: StudyFacultyThemeKey): CanonicalFaculty {
  if (key === 'enfermeria') return 'Enfermería (Getares)';
  if (key === 'derecho') return 'Derecho / ADE';
  return 'ETSIA (Ingeniería)';
}

interface StudyMotifsOverlayProps {
  facultyKey: StudyFacultyThemeKey;
  studyKey: number;
  isHero?: boolean;
  seed?: number;
}

/**
 * Keeps Study mode clean and crisp: only renders a subtle top accent stripe
 * on Hero headers (never floating shapes behind readable body text).
 */
export function StudyMotifsOverlay({ isHero = false }: StudyMotifsOverlayProps) {
  if (!isHero) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 inset-x-0 h-1 z-0"
      style={{ backgroundColor: 'var(--accent-fill)' }}
    />
  );
}
