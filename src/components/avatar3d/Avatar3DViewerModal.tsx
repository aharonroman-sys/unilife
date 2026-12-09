import React from 'react';
import { getGestureCatalogItem, normalizeAvatarConfig } from '../../data/avatarCatalog';
import type { AvatarConfig, AvatarGestureId } from '../../types/unilife';
import { Modal } from '../Modal';
import { Avatar3DCanvas } from './Avatar3DCanvas';

interface Avatar3DViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  faculty?: string;
  avatarConfig?: Partial<AvatarConfig> | null;
  gestureId?: AvatarGestureId;
}

export function Avatar3DViewerModal({
  isOpen,
  onClose,
  studentName,
  faculty,
  avatarConfig,
  gestureId,
}: Avatar3DViewerModalProps) {
  const normalized = normalizeAvatarConfig(avatarConfig);
  const activeGesture = gestureId || normalized.gestoEquipadoId;
  const gestureMeta = getGestureCatalogItem(activeGesture);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Avatar 3D de ${studentName}`}
      maxWidthClass="max-w-lg"
      dark
    >
      <div className="p-4 space-y-3 bg-[#130F26]">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-300 truncate">
            {faculty || 'Campus Bahía de Algeciras'}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#1D1836] border border-white/15 text-white font-bold inline-flex items-center gap-1.5 shrink-0">
            <span>{gestureMeta.emoji}</span>
            <span>{gestureMeta.nombre}</span>
          </span>
        </div>
        <Avatar3DCanvas
          config={normalized}
          activeGesture={activeGesture}
          heightClass="h-[340px]"
          compact
        />
      </div>
    </Modal>
  );
}
