import React from 'react';
import { Award, Crown } from 'lucide-react';
import {
  getAvatarCharacterById,
  isGoldenCrownUnlocked,
  normalizeAvatarConfig,
} from '../../data/avatarCatalog';
import { getReputationLevelInfo } from '../../lib/ranks';
import type { AvatarCharacterId, AvatarConfig, AvatarGestureId } from '../../types/unilife';
import { Modal } from '../Modal';
import { Avatar3DCanvas } from './Avatar3DCanvas';

interface Avatar3DViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  faculty?: string;
  reputationPoints?: number;
  characterId?: AvatarCharacterId;
  avatarConfig?: Partial<AvatarConfig> | null;
  gestureId?: AvatarGestureId;
}

export function Avatar3DViewerModal({
  isOpen,
  onClose,
  studentName,
  faculty,
  reputationPoints,
  characterId,
  avatarConfig,
}: Avatar3DViewerModalProps) {
  const normalized = normalizeAvatarConfig(avatarConfig);
  const resolvedCharId = characterId || normalized.characterId;
  const charMeta = getAvatarCharacterById(resolvedCharId);
  const safePoints = typeof reputationPoints === 'number' ? Math.max(0, Math.round(reputationPoints)) : null;
  const levelInfo = safePoints !== null ? getReputationLevelInfo(safePoints) : null;
  const showGolden =
    safePoints !== null
      ? isGoldenCrownUnlocked(safePoints) && normalized.coronaDorada !== false
      : Boolean(normalized.coronaDorada || normalized.peanaDorada);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Avatar 3D de ${studentName}`}
      maxWidthClass="max-w-lg"
      dark
    >
      <div className="p-4 space-y-3 bg-[#120E24]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <p className="font-bold text-white truncate">{charMeta.name}</p>
            <p className="text-slate-300 truncate">
              {faculty || 'Campus Bahía de Algeciras'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {levelInfo && (
              <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-white font-bold inline-flex items-center gap-1">
                {showGolden ? (
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Award className="w-3.5 h-3.5 text-pink-400" />
                )}
                <span>{levelInfo.title}</span>
                <span className="text-slate-300 tabular-nums">· {levelInfo.credits} pts</span>
              </span>
            )}
          </div>
        </div>
        <Avatar3DCanvas
          config={normalized}
          characterId={resolvedCharId}
          goldenEdition={showGolden}
          heightClass="h-[340px]"
          compact
        />
        <p className="text-[11px] text-center text-slate-400">
          Arrastra para girar 360° · Pellizca o usa rueda para zoom · Toca el personaje para saludar
        </p>
      </div>
    </Modal>
  );
}
