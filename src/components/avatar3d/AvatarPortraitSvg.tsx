import React from 'react';
import { Crown } from 'lucide-react';
import {
  DEFAULT_AVATAR_CHARACTER_ID,
  getAvatarCharacterById,
  isGoldenCrownUnlocked,
  normalizeAvatarConfig,
} from '../../data/avatarCatalog';
import type { AvatarCharacterId, AvatarConfig, AvatarGestureId } from '../../types/unilife';

interface AvatarPortraitSvgProps {
  config?: Partial<AvatarConfig> | null;
  characterId?: AvatarCharacterId;
  reputationPoints?: number;
  goldenEdition?: boolean;
  gestureId?: AvatarGestureId;
  showGestureBadge?: boolean;
  className?: string;
}

/**
 * Lightweight lazy-loaded portrait badge for the selected Kenney Mini Character.
 * Keeps the AvatarPortraitSvg export name for seamless compatibility across UniLife.
 */
export function AvatarPortraitSvg({
  config,
  characterId: characterIdProp,
  reputationPoints,
  goldenEdition,
  className = 'w-full h-full',
}: AvatarPortraitSvgProps) {
  const normalized = normalizeAvatarConfig(config);
  const resolvedId = characterIdProp || normalized.characterId || DEFAULT_AVATAR_CHARACTER_ID;
  const charMeta = getAvatarCharacterById(resolvedId);
  const hasGold =
    typeof goldenEdition === 'boolean'
      ? goldenEdition
      : typeof reputationPoints === 'number'
      ? isGoldenCrownUnlocked(reputationPoints) && normalized.coronaDorada !== false
      : Boolean(normalized.coronaDorada || normalized.peanaDorada);

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${
        hasGold
          ? 'bg-gradient-to-b from-amber-500/30 via-amber-900/45 to-slate-950'
          : 'bg-gradient-to-b from-purple-600/30 via-indigo-950/75 to-slate-950'
      } ${className}`}
      title={hasGold ? `${charMeta.name} · Mito de Algeciras` : charMeta.name}
    >
      <img
        src={charMeta.previewUrl}
        alt={charMeta.name}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="w-[86%] h-[86%] object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)] select-none"
      />
      {hasGold && (
        <span
          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow"
          title="Corona dorada · Mito de Algeciras"
        >
          <Crown className="w-2.5 h-2.5 stroke-[2.6]" />
        </span>
      )}
    </div>
  );
}
