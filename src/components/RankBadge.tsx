import { Award, Compass, Crown, Flame, Sprout } from 'lucide-react';
import { getCareerRankInfo, getCareerYearFromStart } from '../lib/ranks';

interface RankBadgeProps {
  careerStartAcademicYear?: number;
  careerYearOverride?: number;
  size?: 'sm' | 'md';
  showYear?: boolean;
}

export function RankIcon({
  tier,
  className = 'w-3.5 h-3.5',
}: {
  tier: 1 | 2 | 3 | 4 | 5;
  className?: string;
}) {
  if (tier === 1) return <Sprout className={className} />;
  if (tier === 2) return <Compass className={className} />;
  if (tier === 3) return <Flame className={className} />;
  if (tier === 4) return <Award className={className} />;
  return <Crown className={className} />;
}

export function RankBadge({
  careerStartAcademicYear,
  careerYearOverride,
  size = 'sm',
  showYear = true,
}: RankBadgeProps) {
  const year =
    typeof careerYearOverride === 'number'
      ? careerYearOverride
      : getCareerYearFromStart(careerStartAcademicYear);
  const info = getCareerRankInfo(year);

  return (
    <span
      title={`${info.name} · ${info.yearLabel}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap ${
        size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
      } ${info.badgeClass}`}
    >
      <RankIcon tier={info.tier} className={size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
      <span>{showYear ? info.badgeText : info.name}</span>
    </span>
  );
}
