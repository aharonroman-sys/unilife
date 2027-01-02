import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Crown,
  Lock,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  buildRandomAvatarConfig,
  DEFAULT_AVATAR_CHARACTER_ID,
  DEFAULT_AVATAR_CONFIG,
  getAvatarCharacterById,
  GOLDEN_CROWN_LEVEL_NAME,
  GOLDEN_CROWN_REQUIRED_POINTS,
  isAvatarCharacterUnlocked,
  isGoldenCrownUnlocked,
  KENNEY_AVATAR_CHARACTERS,
  NORMAL_AVATAR_CHARACTERS,
  normalizeAvatarConfig,
  sanitizeAvatarConfigForCredits,
  SPECIAL_AVATAR_CHARACTERS,
  syncAvatarConfigFields,
} from '../data/avatarCatalog';
import { getReputationLevelInfo } from '../lib/ranks';
import type {
  AvatarCharacterId,
  AvatarConfig,
  AvatarGestureId,
  GestoDesbloqueado,
  KenneyAvatarCharacter,
} from '../types/unilife';
import { Avatar3DCanvas } from './avatar3d/Avatar3DCanvas';
import { Modal } from './Modal';

type SelectorFilter = 'todos' | 'normales' | 'especiales';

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

interface CharacterCardProps {
  character: KenneyAvatarCharacter;
  unlocked: boolean;
  equipped: boolean;
  previewing: boolean;
  onSelect: () => void;
}

function CharacterTile({
  character,
  unlocked,
  equipped,
  previewing,
  onSelect,
}: CharacterCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      title={
        unlocked
          ? character.name
          : `${character.name} · Se desbloquea en el nivel ${character.requiredLevelName} (${character.requiredPoints.toLocaleString('es-ES')} pts)`
      }
      className={`group relative rounded-xl p-2 flex flex-col items-center justify-between gap-1.5 transition-all cursor-pointer select-none overflow-hidden min-h-[106px] text-center ${
        !unlocked
          ? previewing
            ? 'bg-slate-800/85 border-2 border-slate-400/70 opacity-90'
            : 'bg-slate-900/70 border border-slate-700/70 hover:border-slate-500/70 opacity-75'
          : equipped
          ? 'bg-[#2C2350] border-2 border-pink-500 shadow-[0_0_18px_rgba(236,72,153,0.45)]'
          : previewing
          ? 'bg-[#271F48] border-2 border-purple-400'
          : 'bg-[#201A3B]/90 border border-white/10 hover:border-purple-400/50 hover:bg-[#28214A]'
      }`}
    >
      {/* Status badge */}
      {!unlocked ? (
        <span className="absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full bg-slate-800 border border-slate-500/70 text-slate-200 inline-flex items-center justify-center shadow">
          <Lock className="w-3 h-3" />
        </span>
      ) : equipped ? (
        <span className="absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full bg-gradient-to-r from-pink-500 to-purple-500 text-white inline-flex items-center justify-center shadow">
          <Check className="w-3 h-3 stroke-[3]" />
        </span>
      ) : character.category === 'especial' ? (
        <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[8px] font-black uppercase">
          ESP
        </span>
      ) : null}

      {/* Lazy PNG thumbnail (2 KB — never loads 17 GLBs at once) */}
      <div
        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center overflow-hidden shrink-0 ${
          unlocked ? 'bg-[#14102A]' : 'bg-slate-900'
        }`}
      >
        <img
          src={character.previewUrl}
          alt={character.name}
          loading="lazy"
          decoding="async"
          draggable={false}
          className={`w-11 h-11 sm:w-13 sm:h-13 object-contain transition-transform duration-200 ${
            unlocked
              ? 'group-hover:scale-110'
              : 'grayscale brightness-75 opacity-60'
          }`}
        />
      </div>

      <div className="w-full space-y-0.5">
        <span
          className={`block w-full text-[11px] font-bold leading-tight truncate ${
            unlocked ? 'text-white' : 'text-slate-300'
          }`}
        >
          {character.shortLabel}
        </span>
        {!unlocked ? (
          <span className="block text-[9px] leading-tight font-semibold text-slate-400 line-clamp-2">
            Se desbloquea en el nivel {character.requiredLevelName}
          </span>
        ) : character.category === 'especial' ? (
          <span className="block text-[9px] font-bold text-emerald-300 truncate">
            Desbloqueado
          </span>
        ) : (
          <span className="block text-[9px] font-medium text-slate-400 truncate">
            Base
          </span>
        )}
      </div>
    </button>
  );
}

export function AvatarStudio({
  initialConfig,
  puntosUnilife,
  saving = false,
  compact = false,
  hideSaveButton = false,
  saveLabel = 'GUARDAR MI AVATAR 3D',
  onChangeConfig,
  onSave,
  onNotify,
}: AvatarStudioProps) {
  const safePoints = Math.max(0, Math.round(Number(puntosUnilife) || 0));
  const levelInfo = useMemo(() => getReputationLevelInfo(safePoints), [safePoints]);
  const goldenUnlocked = isGoldenCrownUnlocked(safePoints);

  const [config, setConfig] = useState<AvatarConfig>(() =>
    sanitizeAvatarConfigForCredits(initialConfig || DEFAULT_AVATAR_CONFIG, safePoints)
  );
  const configRef = useRef<AvatarConfig>(config);
  configRef.current = config;

  const [previewCharId, setPreviewCharId] = useState<AvatarCharacterId>(
    () => config.characterId || DEFAULT_AVATAR_CHARACTER_ID
  );
  const [filter, setFilter] = useState<SelectorFilter>('todos');
  const [reactionNonce, setReactionNonce] = useState(0);

  useEffect(() => {
    if (!initialConfig) return;
    const sanitized = sanitizeAvatarConfigForCredits(initialConfig, safePoints);
    configRef.current = sanitized;
    setConfig(sanitized);
    setPreviewCharId(sanitized.characterId || DEFAULT_AVATAR_CHARACTER_ID);
  }, [initialConfig, safePoints]);

  const previewMeta = getAvatarCharacterById(previewCharId);
  const previewIsUnlocked = isAvatarCharacterUnlocked(previewCharId, safePoints);
  const equippedCharId = config.characterId || DEFAULT_AVATAR_CHARACTER_ID;
  const equippedMeta = getAvatarCharacterById(equippedCharId);
  const goldenActive = goldenUnlocked && Boolean(config.coronaDorada || config.peanaDorada);

  const unlockedCount = useMemo(
    () => KENNEY_AVATAR_CHARACTERS.filter((c) => isAvatarCharacterUnlocked(c.id, safePoints)).length,
    [safePoints]
  );

  const visibleCharacters = useMemo(() => {
    if (filter === 'normales') return NORMAL_AVATAR_CHARACTERS;
    if (filter === 'especiales') return SPECIAL_AVATAR_CHARACTERS;
    return KENNEY_AVATAR_CHARACTERS;
  }, [filter]);

  const handleSelectCharacter = (char: KenneyAvatarCharacter) => {
    setPreviewCharId(char.id);
    const unlocked = isAvatarCharacterUnlocked(char.id, safePoints);
    if (!unlocked) {
      onNotify?.(
        `${char.name} se desbloquea en el nivel ${char.requiredLevelName} (${char.requiredPoints.toLocaleString(
          'es-ES'
        )} pts). Los puntos nunca se gastan.`,
        'info'
      );
      return;
    }
    const next = syncAvatarConfigFields({
      ...configRef.current,
      characterId: char.id,
      coronaDorada: goldenUnlocked ? Boolean(configRef.current.coronaDorada) : false,
      peanaDorada: goldenUnlocked ? Boolean(configRef.current.peanaDorada) : false,
    });
    configRef.current = next;
    setConfig(next);
    onChangeConfig?.(next);
    setReactionNonce((n) => n + 1);
  };

  const handleToggleGolden = () => {
    if (!goldenUnlocked) {
      onNotify?.(
        `La corona dorada y peana dorada se desbloquean en el nivel ${GOLDEN_CROWN_LEVEL_NAME} (${GOLDEN_CROWN_REQUIRED_POINTS.toLocaleString(
          'es-ES'
        )} pts).`,
        'info'
      );
      return;
    }
    const nextGold = !goldenActive;
    const next = syncAvatarConfigFields({
      ...configRef.current,
      coronaDorada: nextGold,
      peanaDorada: nextGold,
    });
    configRef.current = next;
    setConfig(next);
    onChangeConfig?.(next);
    setReactionNonce((n) => n + 1);
  };

  const handleRandomize = () => {
    const randomized = buildRandomAvatarConfig(undefined, safePoints);
    configRef.current = randomized;
    setConfig(randomized);
    setPreviewCharId(randomized.characterId || DEFAULT_AVATAR_CHARACTER_ID);
    onChangeConfig?.(randomized);
    setReactionNonce((n) => n + 1);
  };

  const handleSaveClick = () => {
    if (!onSave) return;
    if (!previewIsUnlocked) {
      onNotify?.(
        `No puedes equipar ${previewMeta.name}: se desbloquea en el nivel ${previewMeta.requiredLevelName} (${previewMeta.requiredPoints.toLocaleString(
          'es-ES'
        )} pts).`,
        'error'
      );
      return;
    }
    const safeCfg = sanitizeAvatarConfigForCredits(
      normalizeAvatarConfig({
        ...configRef.current,
        characterId: equippedCharId,
      }),
      safePoints
    );
    void onSave(safeCfg);
  };

  return (
    <div className="bg-[#100C22] rounded-2xl overflow-hidden border border-purple-500/25 flex flex-col">
      {/* Header + Reputation Progress */}
      <div className="p-3.5 sm:p-4 bg-gradient-to-r from-[#171133] via-[#1C143D] to-[#171133] border-b border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-pink-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-black text-base sm:text-lg text-white leading-tight truncate">
                Mi Avatar 3D Interactivo
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Elige tu personaje · Los puntos son reputación y nunca se gastan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-white text-xs font-extrabold inline-flex items-center gap-1">
              {goldenUnlocked ? (
                <Crown className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Award className="w-3.5 h-3.5 text-pink-400" />
              )}
              <span>{levelInfo.title}</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-pink-500/20 border border-pink-400/40 text-pink-200 text-xs font-extrabold tabular-nums">
              {safePoints.toLocaleString('es-ES')} pts
            </span>
          </div>
        </div>

        {/* Reputation progress bar to next unlock */}
        <div className="rounded-xl bg-black/25 border border-white/10 px-3 py-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="font-bold text-slate-200">
              {levelInfo.nextTitle ? (
                <>
                  Siguiente nivel:{' '}
                  <span className="text-pink-300">{levelInfo.nextTitle}</span>{' '}
                  <span className="text-slate-400">
                    · Desbloquea: {levelInfo.nextUnlockSummary}
                  </span>
                </>
              ) : (
                <span className="text-amber-300">
                  ¡Nivel máximo alcanzado! Corona dorada y peana dorada desbloqueadas.
                </span>
              )}
            </span>
            <span className="font-extrabold text-purple-200 tabular-nums shrink-0">
              {levelInfo.nextThreshold
                ? `${safePoints.toLocaleString('es-ES')} / ${levelInfo.nextThreshold.toLocaleString(
                    'es-ES'
                  )} pts`
                : '100%'}
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-pink-500 via-purple-500 to-amber-400 transition-all duration-500"
              style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3D Interactive Stage */}
      <div className="relative bg-[#0C0A1D]">
        <Avatar3DCanvas
          config={config}
          characterId={previewCharId}
          goldenEdition={goldenActive && previewIsUnlocked}
          lockedPreview={!previewIsUnlocked}
          lockedLabel={`Se desbloquea en el nivel ${previewMeta.requiredLevelName}`}
          reactionNonce={reactionNonce}
          heightClass={compact ? 'h-[245px] sm:h-[285px]' : 'h-[280px] sm:h-[330px]'}
          onRandomize={handleRandomize}
          compact={compact}
          roundedClass="rounded-none"
        />
      </div>

      {/* Character Selector Panel */}
      <div className="bg-[#181330] border-t border-white/10 flex flex-col">
        {/* Selected character info bar + filter tabs */}
        <div className="px-3.5 sm:px-4 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                {previewMeta.name}
              </span>
              {previewIsUnlocked ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  Disponible
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-slate-700 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Se desbloquea en el nivel {previewMeta.requiredLevelName}</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {previewIsUnlocked
                ? previewMeta.tagline
                : `Requiere ${previewMeta.requiredPoints.toLocaleString(
                    'es-ES'
                  )} pts de reputación (te faltan ${Math.max(
                    0,
                    previewMeta.requiredPoints - safePoints
                  ).toLocaleString('es-ES')} pts).`}
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl bg-black/30 p-0.5 border border-white/10 text-[11px] font-bold">
            {(
              [
                { id: 'todos', label: `Todos (${unlockedCount}/17)` },
                { id: 'normales', label: 'Base (13)' },
                { id: 'especiales', label: 'Especiales (4)' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  filter === f.id
                    ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Character Grid + Mito de Algeciras Golden Reward Card */}
        <div className="px-3.5 sm:px-4 py-3 space-y-3 max-h-[280px] sm:max-h-[320px] overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
            {visibleCharacters.map((char) => {
              const unlocked = isAvatarCharacterUnlocked(char.id, safePoints);
              return (
                <CharacterTile
                  key={char.id}
                  character={char}
                  unlocked={unlocked}
                  equipped={equippedCharId === char.id && unlocked}
                  previewing={previewCharId === char.id}
                  onSelect={() => handleSelectCharacter(char)}
                />
              );
            })}
          </div>

          {/* Mito de Algeciras (10.000 pts): Golden Crown & Golden Pedestal */}
          <button
            type="button"
            onClick={handleToggleGolden}
            className={`w-full rounded-xl p-3 border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
              goldenUnlocked
                ? goldenActive
                  ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.3)]'
                  : 'bg-amber-500/10 border-amber-400/40 hover:border-amber-400/75'
                : 'bg-slate-900/75 border-slate-700/80 opacity-80 grayscale-[0.55]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  goldenUnlocked
                    ? 'bg-amber-400/25 text-amber-300 border border-amber-400/50'
                    : 'bg-slate-800 text-slate-400 border border-slate-600'
                }`}
              >
                {goldenUnlocked ? (
                  <Crown className="w-5 h-5" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={`text-xs font-extrabold truncate ${
                    goldenUnlocked ? 'text-amber-200' : 'text-slate-300'
                  }`}
                >
                  Corona dorada y peana dorada (para cualquier personaje)
                </p>
                <p className="text-[11px] text-slate-400">
                  {goldenUnlocked
                    ? goldenActive
                      ? 'Activada en tu avatar 3D · Toca para alternar'
                      : 'Desbloqueada permanentemente · Toca para activar'
                    : `Se desbloquea en el nivel ${GOLDEN_CROWN_LEVEL_NAME} (${GOLDEN_CROWN_REQUIRED_POINTS.toLocaleString(
                        'es-ES'
                      )} pts)`}
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${
                goldenUnlocked
                  ? goldenActive
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-amber-200'
                  : 'bg-slate-800 text-slate-400 border border-slate-600'
              }`}
            >
              {goldenUnlocked ? (goldenActive ? 'Activa' : 'Activar') : 'Bloqueado'}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Desbloqueos permanentes verificados por servidor y Firestore</span>
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 text-purple-300 font-semibold">
              <Star className="w-3 h-3" />
              <span>Equipado: {equippedMeta.shortLabel}</span>
            </span>
          </div>
        </div>

        {/* Save CTA */}
        {!hideSaveButton && onSave && (
          <div className="px-3.5 sm:px-5 pt-2.5 pb-3.5 border-t border-white/10 bg-[#141029] space-y-1.5 shrink-0">
            <button
              type="button"
              disabled={saving || !previewIsUnlocked}
              onClick={handleSaveClick}
              style={
                previewIsUnlocked
                  ? {
                      background:
                        'linear-gradient(90deg, #6366F1 0%, #A855F7 52%, #EC4899 100%)',
                    }
                  : undefined
              }
              className={`w-full min-h-[46px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wide inline-flex items-center justify-center gap-2 transition-all ${
                previewIsUnlocked
                  ? 'text-white shadow-[0_6px_24px_rgba(236,72,153,0.4)] hover:brightness-110 active:scale-[0.99] cursor-pointer disabled:opacity-60'
                  : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
              }`}
            >
              {!previewIsUnlocked ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Se desbloquea en el nivel {previewMeta.requiredLevelName}</span>
                </>
              ) : (
                <span>
                  {saving ? 'GUARDANDO TU AVATAR...' : `${saveLabel} (${equippedMeta.shortLabel})`}
                </span>
              )}
            </button>
            <p className="text-center text-[11px] text-slate-400">
              Tu avatar se mostrará en tu ficha y en el ranking de UniLife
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
  title = 'Mi Avatar 3D Interactivo',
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
      <div className="p-2 sm:p-3 bg-[#100C22]">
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
