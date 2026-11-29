import { resolveFacultyMeta } from '../lib/faculty';

interface FacultyBadgeProps {
  faculty?: string | null;
  compact?: boolean;
}

export function FacultyBadge({ faculty, compact = false }: FacultyBadgeProps) {
  if (!faculty) return null;
  const meta = resolveFacultyMeta(faculty);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${meta.badgeStyle}`}
    >
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dotColor }}
      />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
