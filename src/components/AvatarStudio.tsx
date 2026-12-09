import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Glasses,
  Lock,
  Scissors,
  Shirt,
  Smile,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AVATAR_ACCESSORIES,
  AVATAR_BODY_BASES,
  AVATAR_BROW_TYPES,
  AVATAR_CLOTHING_COLORS,
  AVATAR_EYE_COLORS,
  AVATAR_EYE_TYPES,
  AVATAR_FACIAL_HAIR_TYPES,
  AVATAR_GESTURES_CATALOG,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HEAD_TYPES,
  AVATAR_MOUTH_TYPES,
  AVATAR_OUTFITS,
  AVATAR_PANTS,
  AVATAR_PANTS_COLORS,
  AVATAR_SCENE_THEMES,
  AVATAR_SHOES,
  AVATAR_SHOES_COLORS,
  AVATAR_SKIN_TONES,
  buildRandomAvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  FREE_AVATAR_GESTURE_IDS,
  getGestureCatalogItem,
  normalizeAvatarConfig,
  syncAvatarConfigFields,
} from '../data/avatarCatalog';
import { unlockAvatarGesture } from '../services/firestoreService';
import type {
  AvatarAccessoryId,
  AvatarConfig,
  AvatarGestureId,
  GestoDesbloqueado,
} from '../types/unilife';
import { Avatar3DCanvas } from './avatar3d/Avatar3DCanvas';
import { renderAvatarThumb, type ThumbCategory } from './avatar3d/avatarThumbRenderer';
import { Modal } from './Modal';

type StudioTab = 'cara' | 'pelo' | 'ropa' | 'accesorios' | 'gestos';
type RopaSubTab = 'superior' | 'inferior' | 'zapatillas';
type CaraSubTab = 'rostro' | 'ojos' | 'cejas' | 'boca' | 'barba' | 'cuerpo';

interface AvatarStudioProps {
  initialConfig?: Partial<AvatarConfig> | null;
  puntosUnilife: number;
  unlockedGestures?: GestoDesbloqueado[];
  userId?: string | null;
  saving?: boolean;
  compact?: boolean;
  hideSaveButton?: boolean;
  saveLabel?: string;
  onChangeConfig?: (next: AvatarConfig) => void;
  onSave?: (config: AvatarConfig) => Promise<void> | void;
  onPointsUpdated?: (newBalance: number, unlockedId: AvatarGestureId) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface ThumbCardProps {
  thumbKey: string;
  category: ThumbCategory;
  patch: Partial<AvatarConfig>;
  label: string;
  selected: boolean;
  isNew?: boolean;
  fallbackEmoji?: string;
  onSelect: () => void;
}

function AvatarItemCard({
  thumbKey,
  category,
  patch,
  label,
  selected,
  isNew = false,
  fallbackEmoji = '✨',
  onSelect,
}: ThumbCardProps) {
  const thumbSrc = useMemo(
    () => renderAvatarThumb({ key: thumbKey, category, patch }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [thumbKey]
  );

  return (
    <button
      type="button"
      onClick={onSelect}
      title={label}
      className={`group relative rounded-xl p-1.5 flex flex-col items-center justify-between gap-1 transition-all cursor-pointer select-none overflow-hidden min-h-[82px] ${
        selected
          ? 'bg-[#2C2550] border-2 border-[#A855F7] shadow-[0_0_16px_rgba(168,85,247,0.55)]'
          : 'bg-[#252042]/90 border border-white/10 hover:border-white/25 hover:bg-[#2C264F]'
      }`}
    >
      {isNew && (
        <span className="absolute top-1 right-1 z-10 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#6366F1] to-[#A855F7] text-white text-[8px] font-black tracking-wide shadow">
          NUEVO
        </span>
      )}
      {selected && !isNew && (
        <span className="absolute top-1 right-1 z-10 w-4 h-4 rounded-full bg-[#A855F7] text-white inline-flex items-center justify-center shadow">
          <Check className="w-2.5 h-2.5 stroke-[3]" />
        </span>
      )}

      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-[#1A1633]/90 flex items-center justify-center overflow-hidden shrink-0">
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={label}
            className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-105"
            draggable={false}
          />
        ) : (
          <span className="text-xl">{fallbackEmoji}</span>
        )}
      </div>

      <span
        className={`w-full text-center text-[10px] font-bold leading-tight truncate px-0.5 ${
          selected ? 'text-white' : 'text-slate-300'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

interface ColorSwatchesRowProps {
  title: string;
  colors: Array<{ hex: string; label: string }>;
  activeHex: string;
  onPick: (hex: string) => void;
  action?: React.ReactNode;
}

function ColorSwatchesRow({
  title,
  colors,
  activeHex,
  onPick,
  action,
}: ColorSwatchesRowProps) {
  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          {title}
        </span>
        {action}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {colors.map((c) => {
          const isSelected = activeHex.toLowerCase() === c.hex.toLowerCase();
          return (
            <button
              key={c.hex}
              type="button"
              title={c.label}
              aria-label={c.label}
              onClick={() => onPick(c.hex)}
              style={{ backgroundColor: c.hex }}
              className={`w-10 h-10 rounded-full transition-transform cursor-pointer shrink-0 border-2 ${
                isSelected
                  ? 'border-white ring-2 ring-[#A855F7] ring-offset-2 ring-offset-[#1D1836] scale-110 shadow-[0_0_14px_rgba(168,85,247,0.75)]'
                  : 'border-white/20 hover:scale-105'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

export function AvatarStudio({
  initialConfig,
  puntosUnilife,
  unlockedGestures = [],
  userId,
  saving = false,
  compact = false,
  hideSaveButton = false,
  saveLabel = '¡GUARDAR Y EMPEZAR! 🚀',
  onChangeConfig,
  onSave,
  onPointsUpdated,
  onNotify,
}: AvatarStudioProps) {
  const [config, setConfig] = useState<AvatarConfig>(() =>
    normalizeAvatarConfig(initialConfig || DEFAULT_AVATAR_CONFIG)
  );
  const configRef = useRef<AvatarConfig>(config);
  configRef.current = config;
  const [tab, setTab] = useState<StudioTab>('cara');
  const [ropaSubTab, setRopaSubTab] = useState<RopaSubTab>('superior');
  const [caraSubTab, setCaraSubTab] = useState<CaraSubTab>('rostro');
  const [hairColorTarget, setHairColorTarget] = useState<'base' | 'puntas'>('base');
  const [previewGesture, setPreviewGesture] = useState<AvatarGestureId>(() =>
    normalizeAvatarConfig(initialConfig || DEFAULT_AVATAR_CONFIG).gestoEquipadoId
  );
  const [reactionNonce, setReactionNonce] = useState(0);
  const [celebrateBurst, setCelebrateBurst] = useState(false);
  const [unlockingId, setUnlockingId] = useState<AvatarGestureId | null>(null);
  const [localUnlockedIds, setLocalUnlockedIds] = useState<AvatarGestureId[]>([]);
  const [localBalance, setLocalBalance] = useState<number>(Math.max(0, Math.round(puntosUnilife)));

  useEffect(() => {
    setLocalBalance(Math.max(0, Math.round(puntosUnilife)));
  }, [puntosUnilife]);

  useEffect(() => {
    if (!initialConfig) return;
    const normalized = normalizeAvatarConfig(initialConfig);
    configRef.current = normalized;
    setConfig(normalized);
    setPreviewGesture(normalized.gestoEquipadoId);
  }, [initialConfig]);

  const unlockedSet = useMemo(() => {
    const set = new Set<AvatarGestureId>(FREE_AVATAR_GESTURE_IDS);
    for (const item of unlockedGestures) {
      set.add(item.gestoId);
    }
    for (const id of localUnlockedIds) {
      set.add(id);
    }
    return set;
  }, [unlockedGestures, localUnlockedIds]);

  const updateConfig = (updater: (prev: AvatarConfig) => AvatarConfig, triggerApproval = true) => {
    const next = syncAvatarConfigFields(updater(configRef.current));
    configRef.current = next;
    setConfig(next);
    onChangeConfig?.(next);
    if (triggerApproval) {
      setReactionNonce((n) => n + 1);
    }
  };

  const toggleAccessory = (accId: AvatarAccessoryId) => {
    updateConfig((prev) => {
      const exists = prev.accesoriosIds.includes(accId);
      if (exists) {
        return {
          ...prev,
          accesoriosIds: prev.accesoriosIds.filter((id) => id !== accId),
        };
      }
      const meta = AVATAR_ACCESSORIES.find((a) => a.id === accId);
      const filtered = meta
        ? prev.accesoriosIds.filter((existingId) => {
            const existingMeta = AVATAR_ACCESSORIES.find((a) => a.id === existingId);
            if (!existingMeta) return true;
            if (meta.category === 'ojos' && existingMeta.category === 'ojos') return false;
            if (meta.category === 'cabeza' && existingMeta.category === 'cabeza') return false;
            return true;
          })
        : prev.accesoriosIds;
      return {
        ...prev,
        accesoriosIds: [...filtered, accId].slice(0, 6),
      };
    });
  };

  const handleRandomize = () => {
    const unlockedList = Array.from(unlockedSet);
    const randomized = buildRandomAvatarConfig(unlockedList);
    setConfig(randomized);
    setPreviewGesture(randomized.gestoEquipadoId);
    onChangeConfig?.(randomized);
    setReactionNonce((n) => n + 1);
  };

  const handleUnlockGesture = async (gestoId: AvatarGestureId) => {
    const gesture = getGestureCatalogItem(gestoId);
    if (!userId) {
      onNotify?.(
        'Completa tu registro para desbloquear gestos con puntos Unilife.',
        'info'
      );
      return;
    }
    if (localBalance < gesture.costePuntos) {
      onNotify?.(
        `Te faltan ${gesture.costePuntos - localBalance} pts Unilife. Participa en eventos o sube apuntes para conseguirlos.`,
        'info'
      );
      return;
    }

    setUnlockingId(gestoId);
    try {
      const result = await unlockAvatarGesture(gestoId);
      if (result.insufficientPoints) {
        onNotify?.(
          result.error ||
            `Te faltan ${result.puntosFaltantes ?? gesture.costePuntos} pts Unilife.`,
          'info'
        );
        return;
      }

      const nextBalance =
        typeof result.puntosUnilife === 'number'
          ? result.puntosUnilife
          : Math.max(0, localBalance - gesture.costePuntos);
      setLocalBalance(nextBalance);
      setLocalUnlockedIds((prev) => (prev.includes(gestoId) ? prev : [...prev, gestoId]));
      setPreviewGesture(gestoId);
      updateConfig((prev) => ({ ...prev, gestoEquipadoId: gestoId }), true);
      setCelebrateBurst(true);
      window.setTimeout(() => setCelebrateBurst(false), 3200);
      onPointsUpdated?.(nextBalance, gestoId);
      onNotify?.(
        `¡Gesto "${gesture.nombre}" desbloqueado y equipado! Te quedan ${nextBalance} pts Unilife.`,
        'success'
      );
    } catch (err: unknown) {
      onNotify?.(
        err instanceof Error ? err.message : 'No se pudo desbloquear el gesto.',
        'error'
      );
    } finally {
      setUnlockingId(null);
    }
  };

  const handleEquipGesture = (gestoId: AvatarGestureId) => {
    if (!unlockedSet.has(gestoId)) return;
    setPreviewGesture(gestoId);
    updateConfig((prev) => ({ ...prev, gestoEquipadoId: gestoId }), true);
  };

  const activePreviewMeta = getGestureCatalogItem(previewGesture);
  const previewIsUnlocked = unlockedSet.has(previewGesture);
  const missingPoints = Math.max(0, activePreviewMeta.costePuntos - localBalance);

  // Exact 5-tab order matching reference screenshot: Cara | Pelo | Ropa | Accesorios | Gestos
  const tabs: Array<{
    id: StudioTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'cara', label: 'Cara', icon: Smile },
    { id: 'pelo', label: 'Pelo', icon: Scissors },
    { id: 'ropa', label: 'Ropa', icon: Shirt },
    { id: 'accesorios', label: 'Accesorios', icon: Glasses },
    { id: 'gestos', label: 'Gestos', icon: Sparkles },
  ];

  return (
    <div className="bg-[#100D22] rounded-2xl overflow-hidden border border-[#2F2559] flex flex-col">
      {/* Studio Heading matching reference */}
      <div className="pt-3 pb-1 px-4 text-center bg-[#100D22]">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1D1836] border border-amber-400/35 text-amber-300 text-[11px] font-bold tabular-nums">
            <Coins className="w-3 h-3 text-amber-400 shrink-0" />
            <span>{localBalance} pts</span>
          </div>
          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1D1836] border border-white/15 text-slate-200 text-[11px] font-semibold">
            <span>{activePreviewMeta.emoji}</span>
            <span className="truncate max-w-[140px]">{activePreviewMeta.nombre}</span>
          </div>
        </div>
        <h2 className="font-display font-black text-lg sm:text-xl tracking-wide text-white uppercase">
          CREA TU AVATAR 3D
        </h2>
        <p className="text-xs text-slate-300">
          ¡Diseña tu estilo universitario y de fiesta! 🎉
        </p>
      </div>

      {/* TOP: Central 3D Pixar Stage */}
      <div className="relative bg-gradient-to-b from-[#100D22] to-[#191437]">
        <Avatar3DCanvas
          config={config}
          activeGesture={previewGesture}
          reactionNonce={reactionNonce}
          celebrateBurst={celebrateBurst}
          heightClass={compact ? 'h-[245px] sm:h-[285px]' : 'h-[275px] sm:h-[330px]'}
          onRandomize={handleRandomize}
          compact={compact}
          roundedClass="rounded-none"
        />
      </div>

      {/* BOTTOM: Sliding Dark Glassmorphism Panel (#1D1836) */}
      <div className="bg-[#1D1836]/95 backdrop-blur-md border-t border-white/15 rounded-t-3xl -mt-3 relative z-10 flex flex-col">
        {/* 1. Top 5-Icon Tab Bar */}
        <div className="px-3 sm:px-4 pt-2.5 pb-1.5 border-b border-white/10">
          <div className="grid grid-cols-5 gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#2E2754] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-slate-300'}`} />
                  <span className="truncate max-w-full">{t.label}</span>
                  {active && (
                    <span className="absolute bottom-0.5 left-3 right-3 h-0.5 rounded-full bg-[#A855F7]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Scrollable 3D Item Grid + 3. Tactile Circular Color Swatches */}
        <div className="px-3 sm:px-4 py-3 space-y-3 max-h-[265px] sm:max-h-[295px] overflow-y-auto overscroll-contain">
          {/* TAB 1: CARA */}
          {tab === 'cara' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'rostro', label: 'Rostro y Piel' },
                    { id: 'ojos', label: 'Ojos' },
                    { id: 'cejas', label: 'Cejas' },
                    { id: 'boca', label: 'Sonrisa' },
                    { id: 'barba', label: 'Barba' },
                    { id: 'cuerpo', label: 'Cuerpo' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCaraSubTab(sub.id)}
                    className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      caraSubTab === sub.id
                        ? 'bg-[#A855F7] text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {caraSubTab === 'rostro' && (
                <>
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                    {AVATAR_HEAD_TYPES.map((h) => (
                      <AvatarItemCard
                        key={h.id}
                        thumbKey={`head_v2_${h.id}_${config.pielColor}`}
                        category="head"
                        patch={{
                          cabezaTipo: h.id,
                          pielColor: config.pielColor,
                          ojosColor: config.ojosColor,
                        }}
                        label={h.label}
                        selected={config.cabezaTipo === h.id}
                        isNew={h.isNew}
                        fallbackEmoji="🙂"
                        onSelect={() => updateConfig((p) => ({ ...p, cabezaTipo: h.id }))}
                      />
                    ))}
                  </div>
                  <ColorSwatchesRow
                    title="Tono de piel"
                    colors={AVATAR_SKIN_TONES}
                    activeHex={config.pielColor}
                    onPick={(hex) => updateConfig((p) => ({ ...p, pielColor: hex }))}
                  />
                </>
              )}

              {caraSubTab === 'ojos' && (
                <>
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                    {AVATAR_EYE_TYPES.map((e) => (
                      <AvatarItemCard
                        key={e.id}
                        thumbKey={`eyes_v3_${e.id}_${config.ojosColor}_${config.pielColor}`}
                        category="eyes"
                        patch={{
                          ojosTipo: e.id,
                          ojosColor: config.ojosColor,
                          pielColor: config.pielColor,
                        }}
                        label={e.label}
                        selected={config.ojosTipo === e.id}
                        isNew={e.isNew}
                        fallbackEmoji="👀"
                        onSelect={() => updateConfig((p) => ({ ...p, ojosTipo: e.id }))}
                      />
                    ))}
                  </div>
                  <ColorSwatchesRow
                    title="Color de ojos"
                    colors={AVATAR_EYE_COLORS}
                    activeHex={config.ojosColor}
                    onPick={(hex) => updateConfig((p) => ({ ...p, ojosColor: hex }))}
                  />
                </>
              )}

              {caraSubTab === 'cejas' && (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {AVATAR_BROW_TYPES.map((b) => (
                    <AvatarItemCard
                      key={b.id}
                      thumbKey={`brows_v2_${b.id}_${config.pielColor}_${config.peloColor}`}
                      category="brows"
                      patch={{
                        cejasTipo: b.id,
                        pielColor: config.pielColor,
                        peloColor: config.peloColor,
                      }}
                      label={b.label}
                      selected={config.cejasTipo === b.id}
                      fallbackEmoji="🤨"
                      onSelect={() => updateConfig((p) => ({ ...p, cejasTipo: b.id }))}
                    />
                  ))}
                </div>
              )}

              {caraSubTab === 'boca' && (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {AVATAR_MOUTH_TYPES.map((m) => (
                    <AvatarItemCard
                      key={m.id}
                      thumbKey={`mouth_v2_${m.id}_${config.pielColor}`}
                      category="mouth"
                      patch={{ bocaTipo: m.id, pielColor: config.pielColor }}
                      label={m.label}
                      selected={config.bocaTipo === m.id}
                      fallbackEmoji="😄"
                      onSelect={() => updateConfig((p) => ({ ...p, bocaTipo: m.id }))}
                    />
                  ))}
                </div>
              )}

              {caraSubTab === 'barba' && (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {AVATAR_FACIAL_HAIR_TYPES.map((f) => (
                    <AvatarItemCard
                      key={f.id}
                      thumbKey={`beard_v2_${f.id}_${config.pielColor}_${config.peloColor}`}
                      category="beard"
                      patch={{
                        barbaTipo: f.id,
                        pielColor: config.pielColor,
                        peloColor: config.peloColor,
                      }}
                      label={f.label}
                      selected={config.barbaTipo === f.id}
                      fallbackEmoji="🧔"
                      onSelect={() => updateConfig((p) => ({ ...p, barbaTipo: f.id }))}
                    />
                  ))}
                </div>
              )}

              {caraSubTab === 'cuerpo' && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {AVATAR_BODY_BASES.map((b) => (
                    <AvatarItemCard
                      key={b.id}
                      thumbKey={`body_v2_${b.id}_${config.ropaColor}`}
                      category="body"
                      patch={{ genero: b.id, ropaId: config.ropaId, ropaColor: config.ropaColor }}
                      label={b.label}
                      selected={config.genero === b.id}
                      fallbackEmoji="🧍"
                      onSelect={() => updateConfig((p) => ({ ...p, genero: b.id }))}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* TAB 2: PELO */}
          {tab === 'pelo' && (
            <>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {AVATAR_HAIR_STYLES.map((h) => (
                  <AvatarItemCard
                    key={h.id}
                    thumbKey={`hair_v3_${h.id}_${config.peloColor}_${config.peloDegradadoColor}`}
                    category="hair"
                    patch={{
                      peloId: h.id,
                      peloColor: config.peloColor,
                      peloDegradadoColor: config.peloDegradadoColor,
                    }}
                    label={h.label}
                    selected={config.peloId === h.id}
                    isNew={h.isNew}
                    fallbackEmoji="💇"
                    onSelect={() => updateConfig((p) => ({ ...p, peloId: h.id }))}
                  />
                ))}
              </div>

              <ColorSwatchesRow
                title={
                  hairColorTarget === 'base'
                    ? 'Color principal de pelo'
                    : 'Tinte en puntas (degradado)'
                }
                colors={AVATAR_HAIR_COLORS}
                activeHex={
                  hairColorTarget === 'base' ? config.peloColor : config.peloDegradadoColor
                }
                onPick={(hex) => {
                  if (hairColorTarget === 'base') {
                    updateConfig((p) => ({
                      ...p,
                      peloColor: hex,
                      peloDegradadoColor:
                        p.peloDegradadoColor === p.peloColor ? hex : p.peloDegradadoColor,
                    }));
                  } else {
                    updateConfig((p) => ({ ...p, peloDegradadoColor: hex }));
                  }
                }}
                action={
                  <div className="inline-flex items-center rounded-lg bg-white/5 p-0.5 border border-white/10">
                    <button
                      type="button"
                      onClick={() => setHairColorTarget('base')}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                        hairColorTarget === 'base'
                          ? 'bg-[#A855F7] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Base
                    </button>
                    <button
                      type="button"
                      onClick={() => setHairColorTarget('puntas')}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                        hairColorTarget === 'puntas'
                          ? 'bg-[#A855F7] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Puntas
                    </button>
                  </div>
                }
              />
            </>
          )}

          {/* TAB 3: ROPA */}
          {tab === 'ropa' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'superior', label: 'Parte Superior' },
                    { id: 'inferior', label: 'Pantalones / Falda' },
                    { id: 'zapatillas', label: 'Zapatillas' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setRopaSubTab(sub.id)}
                    className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      ropaSubTab === sub.id
                        ? 'bg-[#A855F7] text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {ropaSubTab === 'superior' && (
                <>
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                    {AVATAR_OUTFITS.map((o) => (
                      <AvatarItemCard
                        key={o.id}
                        thumbKey={`top_v2_${o.id}_${config.ropaColor}`}
                        category="top"
                        patch={{ ropaId: o.id, ropaColor: config.ropaColor }}
                        label={o.label}
                        selected={config.ropaId === o.id}
                        isNew={o.isNew}
                        fallbackEmoji="🧥"
                        onSelect={() => updateConfig((p) => ({ ...p, ropaId: o.id }))}
                      />
                    ))}
                  </div>
                  <ColorSwatchesRow
                    title="Color de prenda superior"
                    colors={AVATAR_CLOTHING_COLORS}
                    activeHex={config.ropaColor}
                    onPick={(hex) => updateConfig((p) => ({ ...p, ropaColor: hex }))}
                  />
                </>
              )}

              {ropaSubTab === 'inferior' && (
                <>
                  <div className="grid grid-cols-4 gap-2">
                    {AVATAR_PANTS.map((pt) => (
                      <AvatarItemCard
                        key={pt.id}
                        thumbKey={`pants_v2_${pt.id}_${config.pantalonColor}`}
                        category="pants"
                        patch={{ pantalonId: pt.id, pantalonColor: config.pantalonColor }}
                        label={pt.label}
                        selected={config.pantalonId === pt.id}
                        isNew={pt.isNew}
                        fallbackEmoji="👖"
                        onSelect={() => updateConfig((p) => ({ ...p, pantalonId: pt.id }))}
                      />
                    ))}
                  </div>
                  <ColorSwatchesRow
                    title="Color de pantalón / falda"
                    colors={AVATAR_PANTS_COLORS}
                    activeHex={config.pantalonColor}
                    onPick={(hex) => updateConfig((p) => ({ ...p, pantalonColor: hex }))}
                  />
                </>
              )}

              {ropaSubTab === 'zapatillas' && (
                <>
                  <div className="grid grid-cols-4 gap-2">
                    {AVATAR_SHOES.map((sh) => (
                      <AvatarItemCard
                        key={sh.id}
                        thumbKey={`shoes_v2_${sh.id}_${config.zapatillasColor}`}
                        category="shoes"
                        patch={{
                          zapatillasId: sh.id,
                          zapatillasColor: config.zapatillasColor,
                        }}
                        label={sh.label}
                        selected={config.zapatillasId === sh.id}
                        isNew={sh.isNew}
                        fallbackEmoji="👟"
                        onSelect={() => updateConfig((p) => ({ ...p, zapatillasId: sh.id }))}
                      />
                    ))}
                  </div>
                  <ColorSwatchesRow
                    title="Color de zapatillas"
                    colors={AVATAR_SHOES_COLORS}
                    activeHex={config.zapatillasColor}
                    onPick={(hex) => updateConfig((p) => ({ ...p, zapatillasColor: hex }))}
                  />
                </>
              )}
            </>
          )}

          {/* TAB 4: ACCESORIOS */}
          {tab === 'accesorios' && (
            <>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {AVATAR_ACCESSORIES.map((acc) => {
                  const selected = config.accesoriosIds.includes(acc.id);
                  return (
                    <AvatarItemCard
                      key={acc.id}
                      thumbKey={`acc_v2_${acc.id}`}
                      category="accessory"
                      patch={{
                        accesoriosIds: [acc.id],
                        ropaId: 'camiseta_uca',
                      }}
                      label={acc.label}
                      selected={selected}
                      isNew={acc.isNew}
                      fallbackEmoji="🕶️"
                      onSelect={() => toggleAccessory(acc.id)}
                    />
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Combina gafas, gorra, pulsera neón y pendientes tocando cada accesorio.
              </p>
            </>
          )}

          {/* TAB 5: GESTOS */}
          {tab === 'gestos' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Iluminación Escenario
                </span>
                <div className="flex items-center gap-1.5">
                  {AVATAR_SCENE_THEMES.map((sceneTheme) => {
                    const active = config.fondoEscena === sceneTheme.id;
                    return (
                      <button
                        key={sceneTheme.id}
                        type="button"
                        onClick={() =>
                          updateConfig((prev) => ({ ...prev, fondoEscena: sceneTheme.id }), false)
                        }
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#A855F7] text-white border-[#D8B4FE]'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {sceneTheme.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AVATAR_GESTURES_CATALOG.map((g) => {
                  const unlocked = unlockedSet.has(g.id);
                  const equipped = config.gestoEquipadoId === g.id;
                  const previewing = previewGesture === g.id;

                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setPreviewGesture(g.id);
                        if (unlocked) {
                          handleEquipGesture(g.id);
                        }
                      }}
                      className={`p-2 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 cursor-pointer ${
                        previewing
                          ? 'bg-[#2C2550] border-2 border-[#A855F7] shadow-[0_0_16px_rgba(168,85,247,0.5)]'
                          : unlocked
                          ? 'bg-[#252042]/90 border-white/10 hover:border-white/25'
                          : 'bg-amber-500/10 border-amber-400/35 hover:border-amber-400/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0"
                          style={{ backgroundColor: `${g.accentColor}30` }}
                        >
                          {g.emoji}
                        </span>
                        {g.categoria === 'premium' && !unlocked ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[8px] font-black uppercase inline-flex items-center gap-0.5">
                            <span>PREMIUM</span>
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        ) : equipped ? (
                          <span className="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        ) : null}
                      </div>

                      <div>
                        <div className="text-[11px] font-bold text-white leading-tight line-clamp-2">
                          {g.nombre}
                        </div>
                        <div className="mt-0.5 text-[10px] font-bold tabular-nums">
                          {equipped ? (
                            <span className="text-emerald-300">Equipado</span>
                          ) : unlocked ? (
                            <span className="text-[#D8B4FE]">Equipar</span>
                          ) : (
                            <span className="text-amber-300 inline-flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" />
                              <span>{g.costePuntos} pts</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Gesture Unlock / Info Card */}
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-[#16112B] border border-white/10 flex items-center justify-center text-base shrink-0">
                    {activePreviewMeta.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-extrabold text-white truncate">
                        {activePreviewMeta.nombre}
                      </h4>
                      {activePreviewMeta.categoria === 'premium' ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/35 text-[10px] font-extrabold tabular-nums">
                          {activePreviewMeta.costePuntos} pts Unilife
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          Gratis incluido
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                      {activePreviewMeta.descripcion}
                    </p>
                  </div>
                </div>

                {!previewIsUnlocked &&
                  (missingPoints === 0 ? (
                    <button
                      type="button"
                      disabled={unlockingId === previewGesture}
                      onClick={() => void handleUnlockGesture(previewGesture)}
                      className="w-full min-h-[40px] py-2 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4" />
                      <span>
                        {unlockingId === previewGesture
                          ? 'Desbloqueando...'
                          : `Desbloquear por ${activePreviewMeta.costePuntos} pts Unilife`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[38px] py-1.5 px-4 rounded-xl bg-white/10 text-slate-300 text-[11px] font-bold inline-flex items-center justify-center gap-2 cursor-not-allowed tabular-nums"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        Te faltan {missingPoints} pts Unilife (participa en eventos o fiestas)
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* 4. Fixed Bottom Primary CTA */}
        {!hideSaveButton && onSave && (
          <div className="px-3.5 sm:px-5 pt-2.5 pb-3.5 border-t border-white/10 bg-[#17122D] space-y-1.5 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave(syncAvatarConfigFields(config))}
              style={{
                background: 'linear-gradient(90deg, #6366F1 0%, #A855F7 52%, #EC4899 100%)',
              }}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl text-white text-xs sm:text-sm font-black uppercase tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(236,72,153,0.4)] hover:brightness-110 active:scale-[0.99] disabled:opacity-60 transition-all cursor-pointer"
            >
              <span>{saving ? 'GUARDANDO TU AVATAR...' : saveLabel}</span>
            </button>
            <p className="text-center text-[11px] text-slate-400">
              Podrás cambiar tu estilo cuando quieras
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

interface AvatarStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  initialConfig?: Partial<AvatarConfig> | null;
  puntosUnilife: number;
  unlockedGestures?: GestoDesbloqueado[];
  userId?: string | null;
  onSave: (config: AvatarConfig) => Promise<void> | void;
  onPointsUpdated?: (newBalance: number, unlockedId: AvatarGestureId) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AvatarStudioModal({
  isOpen,
  onClose,
  title = 'Personalización de Avatar 3D',
  initialConfig,
  puntosUnilife,
  unlockedGestures = [],
  userId,
  onSave,
  onPointsUpdated,
  onNotify,
}: AvatarStudioModalProps) {
  const [saving, setSaving] = useState(false);

  const handleSave = async (cfg: AvatarConfig) => {
    setSaving(true);
    try {
      await onSave(cfg);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="max-w-3xl" dark>
      <div className="p-2 sm:p-3 bg-[#100D22]">
        <AvatarStudio
          initialConfig={initialConfig}
          puntosUnilife={puntosUnilife}
          unlockedGestures={unlockedGestures}
          userId={userId}
          saving={saving}
          onSave={handleSave}
          onPointsUpdated={onPointsUpdated}
          onNotify={onNotify}
        />
      </div>
    </Modal>
  );
}
