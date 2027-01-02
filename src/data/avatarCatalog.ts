import type {
  AvatarAccessoryId,
  AvatarBodyBase,
  AvatarBrowType,
  AvatarCharacterId,
  AvatarConfig,
  AvatarEyeType,
  AvatarFacialHairType,
  AvatarGestureCatalogItem,
  AvatarGestureId,
  AvatarHairStyleId,
  AvatarHeadType,
  AvatarMouthType,
  AvatarOutfitId,
  AvatarPantsId,
  AvatarSceneTheme,
  AvatarShoesId,
  KenneyAvatarCharacter,
} from '../types/unilife';

export const DEFAULT_AVATAR_CHARACTER_ID: AvatarCharacterId = 'character-male-a';
export const GOLDEN_CROWN_REQUIRED_POINTS = 10000;
export const GOLDEN_CROWN_LEVEL_NAME = 'Mito de Algeciras';

const AVATAR_MODELS_BASE = '/models/avatares';

function makeNormalCharacter(
  id: AvatarCharacterId,
  name: string,
  shortLabel: string,
  accentColor: string,
  tagline: string
): KenneyAvatarCharacter {
  return {
    id,
    name,
    shortLabel,
    category: 'normal',
    modelUrl: `${AVATAR_MODELS_BASE}/${id}.glb`,
    previewUrl: `${AVATAR_MODELS_BASE}/previews/${id}.png`,
    requiredPoints: 0,
    requiredLevelName: 'Novato',
    requiredLevelId: 'novato',
    accentColor,
    tagline,
  };
}

export const KENNEY_AVATAR_CHARACTERS: KenneyAvatarCharacter[] = [
  // 13 Normal characters — available from the start (0 pts)
  makeNormalCharacter('character-male-a', 'Chico Campus A', 'Chico A', '#3B82F6', 'Estilo clásico del campus'),
  makeNormalCharacter('character-male-b', 'Chico Campus B', 'Chico B', '#0EA5E9', 'Look relajado de facultad'),
  makeNormalCharacter('character-male-c', 'Chico Campus C', 'Chico C', '#6366F1', 'Listo para apuntes y café'),
  makeNormalCharacter('character-male-d', 'Chico Campus D', 'Chico D', '#8B5CF6', 'Vibra urbana en Algeciras'),
  makeNormalCharacter('character-male-e', 'Chico Campus E', 'Chico E', '#14B8A6', 'Siempre al día en quedadas'),
  makeNormalCharacter('character-male-f', 'Chico Campus F', 'Chico F', '#F59E0B', 'Energía de fiesta y biblioteca'),
  makeNormalCharacter('character-male-g', 'Chico Campus G', 'Chico G', '#EC4899', 'Perfil creativo del grado'),
  makeNormalCharacter('character-female-a', 'Chica Campus A', 'Chica A', '#EC4899', 'Estilo fresco universitario'),
  makeNormalCharacter('character-female-b', 'Chica Campus B', 'Chica B', '#A855F7', 'Look moderno de campus'),
  makeNormalCharacter('character-female-c', 'Chica Campus C', 'Chica C', '#F43F5E', 'Siempre lista para el plan'),
  makeNormalCharacter('character-female-d', 'Chica Campus D', 'Chica D', '#06B6D4', 'Actitud positiva en clase'),
  makeNormalCharacter('character-female-e', 'Chica Campus E', 'Chica E', '#10B981', 'Espíritu aventurero UCA'),
  makeNormalCharacter('character-female-f', 'Chica Campus F', 'Chica F', '#6366F1', 'Estilo único en el ranking'),
  // 4 Special characters — permanently unlocked by reputation level (points are NEVER spent)
  {
    id: 'character-robot',
    name: 'Robot',
    shortLabel: 'Robot',
    category: 'especial',
    modelUrl: `${AVATAR_MODELS_BASE}/character-robot.glb`,
    previewUrl: `${AVATAR_MODELS_BASE}/previews/character-robot.png`,
    requiredPoints: 1500,
    requiredLevelName: 'Veterano',
    requiredLevelId: 'veterano',
    accentColor: '#38BDF8',
    tagline: 'Especial · Ingeniería y tecnología futurista',
  },
  {
    id: 'character-alien',
    name: 'Alien',
    shortLabel: 'Alien',
    category: 'especial',
    modelUrl: `${AVATAR_MODELS_BASE}/character-alien.glb`,
    previewUrl: `${AVATAR_MODELS_BASE}/previews/character-alien.png`,
    requiredPoints: 1500,
    requiredLevelName: 'Veterano',
    requiredLevelId: 'veterano',
    accentColor: '#34D399',
    tagline: 'Especial · De otro planeta en el campus',
  },
  {
    id: 'character-knight',
    name: 'Caballero',
    shortLabel: 'Caballero',
    category: 'especial',
    modelUrl: `${AVATAR_MODELS_BASE}/character-knight.glb`,
    previewUrl: `${AVATAR_MODELS_BASE}/previews/character-knight.png`,
    requiredPoints: 3000,
    requiredLevelName: 'Jefe de facultad',
    requiredLevelId: 'jefe_facultad',
    accentColor: '#A855F7',
    tagline: 'Especial · Armadura de honor universitario',
  },
  {
    id: 'character-zombie',
    name: 'Zombi',
    shortLabel: 'Zombi',
    category: 'especial',
    modelUrl: `${AVATAR_MODELS_BASE}/character-zombie.glb`,
    previewUrl: `${AVATAR_MODELS_BASE}/previews/character-zombie.png`,
    requiredPoints: 6000,
    requiredLevelName: 'Leyenda',
    requiredLevelId: 'leyenda',
    accentColor: '#EC4899',
    tagline: 'Especial · Superviviente oficial de exámenes finales',
  },
];

export const NORMAL_AVATAR_CHARACTERS = KENNEY_AVATAR_CHARACTERS.filter(
  (c) => c.category === 'normal'
);

export const SPECIAL_AVATAR_CHARACTERS = KENNEY_AVATAR_CHARACTERS.filter(
  (c) => c.category === 'especial'
);

const ALLOWED_CHARACTER_ID_SET = new Set<string>(KENNEY_AVATAR_CHARACTERS.map((c) => c.id));

export function isValidAvatarCharacterId(value: unknown): value is AvatarCharacterId {
  return typeof value === 'string' && ALLOWED_CHARACTER_ID_SET.has(value);
}

export function getAvatarCharacterById(id?: string | null): KenneyAvatarCharacter {
  if (id && ALLOWED_CHARACTER_ID_SET.has(id)) {
    const found = KENNEY_AVATAR_CHARACTERS.find((c) => c.id === id);
    if (found) return found;
  }
  return KENNEY_AVATAR_CHARACTERS[0];
}

export function getRequiredPointsForCharacter(id?: string | null): number {
  return getAvatarCharacterById(id).requiredPoints;
}

export function isAvatarCharacterUnlocked(
  characterId: string | null | undefined,
  reputationPoints: number
): boolean {
  if (!isValidAvatarCharacterId(characterId)) return false;
  const safePoints = Math.max(0, Math.round(Number(reputationPoints) || 0));
  return safePoints >= getRequiredPointsForCharacter(characterId);
}

export function isGoldenCrownUnlocked(reputationPoints: number): boolean {
  const safePoints = Math.max(0, Math.round(Number(reputationPoints) || 0));
  return safePoints >= GOLDEN_CROWN_REQUIRED_POINTS;
}

export function getAvatarPreviewUrl(id?: string | null): string {
  return getAvatarCharacterById(id).previewUrl;
}

export function resolveFallbackCharacterForUid(seed?: string | null): AvatarCharacterId {
  if (!seed) return DEFAULT_AVATAR_CHARACTER_ID;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return NORMAL_AVATAR_CHARACTERS[hash % NORMAL_AVATAR_CHARACTERS.length].id;
}

export function sanitizeAvatarConfigForCredits(
  raw: Partial<AvatarConfig> | null | undefined,
  reputationPoints: number
): AvatarConfig {
  const normalized = normalizeAvatarConfig(raw);
  const safePoints = Math.max(0, Math.round(Number(reputationPoints) || 0));
  const candidateId = normalized.characterId || DEFAULT_AVATAR_CHARACTER_ID;
  const safeCharacterId: AvatarCharacterId = isAvatarCharacterUnlocked(candidateId, safePoints)
    ? candidateId
    : DEFAULT_AVATAR_CHARACTER_ID;
  const canUseGold = isGoldenCrownUnlocked(safePoints);
  return syncAvatarConfigFields({
    ...normalized,
    characterId: safeCharacterId,
    coronaDorada: canUseGold ? normalized.coronaDorada !== false : false,
    peanaDorada: canUseGold ? normalized.peanaDorada !== false : false,
  });
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  characterId: DEFAULT_AVATAR_CHARACTER_ID,
  coronaDorada: false,
  peanaDorada: false,
  genero: 'neutro',
  cabezaTipo: 'oval',
  pielColor: '#F6CAA8',
  peloId: 'spiky',
  peloColor: '#2B1E18',
  peloDegradadoColor: '#5C3A28',
  ojosTipo: 'classic',
  ojosColor: '#5C3A21',
  cejasTipo: 'thick',
  barbaTipo: 'none',
  bocaTipo: 'smile',
  ropaId: 'varsity_uca',
  ropaColor: '#18181B',
  pantalonId: 'jeans',
  pantalonColor: '#1E293B',
  zapatillasId: 'skate_black',
  zapatillasColor: '#18181B',
  accesoriosIds: ['gafas_redondas'],
  fondoEscena: 'club_neon',
  gestoEquipadoId: 'victoria',
  tipoCara: 'oval',
  colorOjos: '#5C3A21',
  tipoOjos: 'classic',
  cejas: 'thick',
  tonoPiel: '#F6CAA8',
  parteSuperior: 'varsity_uca',
  parteInferior: 'jeans',
  zapatillas: 'skate_black',
  accesorios: ['gafas_redondas'],
  coloresSeleccionados: {
    piel: '#F6CAA8',
    pelo: '#2B1E18',
    peloDegradado: '#5C3A28',
    ojos: '#5C3A21',
    ropa: '#18181B',
    pantalon: '#1E293B',
    zapatillas: '#18181B',
  },
};

export const AVATAR_BODY_BASES: Array<{ id: AvatarBodyBase; label: string; desc: string }> = [
  { id: 'chico', label: 'Atlético', desc: 'Hombros marcados' },
  { id: 'chica', label: 'Estilizado', desc: 'Silueta ligera' },
  { id: 'neutro', label: 'Campus Mix', desc: 'Corte unisex' },
];

export const AVATAR_HEAD_TYPES: Array<{ id: AvatarHeadType; label: string; isNew?: boolean }> = [
  { id: 'oval', label: 'Ovalada' },
  { id: 'round', label: 'Redonda' },
  { id: 'square', label: 'Definida', isNew: true },
  { id: 'chubby', label: 'Suave' },
];

export const AVATAR_SKIN_TONES: Array<{ hex: string; label: string }> = [
  { hex: '#FFE2CC', label: 'Porcelana' },
  { hex: '#F6CAA8', label: 'Cálida' },
  { hex: '#E4AC82', label: 'Dorada' },
  { hex: '#C68857', label: 'Canela' },
  { hex: '#945D39', label: 'Bronce' },
  { hex: '#633B22', label: 'Ébano' },
];

export const AVATAR_HAIR_STYLES: Array<{ id: AvatarHairStyleId; label: string; isNew?: boolean }> = [
  { id: 'spiky', label: 'Tupé Urbano', isNew: true },
  { id: 'wolfcut', label: 'Wolf Cut', isNew: true },
  { id: 'parted', label: 'Raya en Medio' },
  { id: 'short', label: 'Corto Toy' },
  { id: 'side', label: 'Flequillo' },
  { id: 'bob', label: 'Media Melena' },
  { id: 'long', label: 'Largo Liso' },
  { id: 'ponytail', label: 'Coleta Alta', isNew: true },
  { id: 'bun', label: 'Moño Campus' },
  { id: 'curly', label: 'Rizado Afro' },
  { id: 'buzz', label: 'Fade Corto' },
  { id: 'bald', label: 'Sin Pelo' },
];

export const AVATAR_HAIR_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#18181B', label: 'Negro Azabache' },
  { hex: '#2B1E18', label: 'Castaño Oscuro' },
  { hex: '#6D4325', label: 'Avellana' },
  { hex: '#D49A45', label: 'Rubio Dorado' },
  { hex: '#FB7185', label: 'Coral Neón' },
  { hex: '#A855F7', label: 'Morado Club' },
  { hex: '#3B82F6', label: 'Azul Eléctrico' },
  { hex: '#34D399', label: 'Verde Menta' },
  { hex: '#E2E8F0', label: 'Platino' },
];

export const AVATAR_EYE_TYPES: Array<{ id: AvatarEyeType; label: string; isNew?: boolean }> = [
  { id: 'classic', label: 'Clásicos' },
  { id: 'sparkle', label: 'Estrella', isNew: true },
  { id: 'happy', label: 'Alegres' },
  { id: 'almond', label: 'Almendrados' },
  { id: 'chill', label: 'Relajados' },
  { id: 'cool', label: 'Decididos' },
];

export const AVATAR_EYE_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#1E293B', label: 'Negro' },
  { hex: '#5C3A21', label: 'Ámbar' },
  { hex: '#1E3A8A', label: 'Azul Marino' },
  { hex: '#3B82F6', label: 'Azul Eléctrico' },
  { hex: '#34D399', label: 'Verde Menta' },
  { hex: '#A855F7', label: 'Morado' },
];

export const AVATAR_BROW_TYPES: Array<{ id: AvatarBrowType; label: string }> = [
  { id: 'normal', label: 'Normales' },
  { id: 'arched', label: 'Arqueadas' },
  { id: 'thick', label: 'Marcadas' },
  { id: 'relaxed', label: 'Suaves' },
];

export const AVATAR_FACIAL_HAIR_TYPES: Array<{ id: AvatarFacialHairType; label: string }> = [
  { id: 'none', label: 'Sin Barba' },
  { id: 'stubble', label: 'Sombra 3 días' },
  { id: 'goatee', label: 'Perilla' },
  { id: 'full', label: 'Barba Completa' },
];

export const AVATAR_MOUTH_TYPES: Array<{ id: AvatarMouthType; label: string }> = [
  { id: 'smile', label: 'Sonrisa Toy' },
  { id: 'grin', label: 'Radiante' },
  { id: 'smirk', label: 'Pícara' },
  { id: 'neutral', label: 'Seria' },
];

export const AVATAR_OUTFITS: Array<{
  id: AvatarOutfitId;
  label: string;
  tag: string;
  isNew?: boolean;
}> = [
  { id: 'varsity_uca', label: 'Chaqueta Varsity', tag: 'Campus', isNew: true },
  { id: 'sudadera_campus', label: 'Sudadera Hoodie', tag: 'Comfy', isNew: true },
  { id: 'camiseta_uca', label: 'Camiseta Oversize', tag: 'Diario' },
  { id: 'camisa_fiesta', label: 'Camisa Abierta Club', tag: 'Noche', isNew: true },
  { id: 'crop_top', label: 'Top Deportivo', tag: 'Verano' },
];

export const AVATAR_CLOTHING_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#A855F7', label: 'Morado Neón' },
  { hex: '#FB7185', label: 'Coral Vibrante' },
  { hex: '#3B82F6', label: 'Azul Eléctrico' },
  { hex: '#34D399', label: 'Verde Menta' },
  { hex: '#18181B', label: 'Negro Obsidiana' },
  { hex: '#F59E0B', label: 'Dorado VIP' },
  { hex: '#EC4899', label: 'Fucsia Party' },
  { hex: '#F8FAFC', label: 'Blanco Puro' },
];

export const AVATAR_PANTS: Array<{ id: AvatarPantsId; label: string; isNew?: boolean }> = [
  { id: 'jeans', label: 'Vaqueros Slim' },
  { id: 'cargo', label: 'Cargo Urbano', isNew: true },
  { id: 'chandal', label: 'Jogger Campus' },
  { id: 'falda', label: 'Falda Plisada', isNew: true },
];

export const AVATAR_PANTS_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#1E293B', label: 'Denim Oscuro' },
  { hex: '#3B82F6', label: 'Azul Eléctrico' },
  { hex: '#18181B', label: 'Negro' },
  { hex: '#A855F7', label: 'Morado Street' },
  { hex: '#34D399', label: 'Verde Menta' },
  { hex: '#E2E8F0', label: 'Crudo' },
];

export const AVATAR_SHOES: Array<{ id: AvatarShoesId; label: string; isNew?: boolean }> = [
  { id: 'urban_white', label: 'Air Campus' },
  { id: 'neon_runner', label: 'Runner Neón', isNew: true },
  { id: 'retro_high', label: 'Bota Retro', isNew: true },
  { id: 'skate_black', label: 'Skate Low' },
];

export const AVATAR_SHOES_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#F8FAFC', label: 'Blanco' },
  { hex: '#18181B', label: 'Negro' },
  { hex: '#A855F7', label: 'Morado' },
  { hex: '#FB7185', label: 'Coral' },
  { hex: '#3B82F6', label: 'Azul Eléctrico' },
  { hex: '#34D399', label: 'Verde Menta' },
];

export const AVATAR_ACCESSORIES: Array<{
  id: AvatarAccessoryId;
  label: string;
  category: 'ojos' | 'cabeza' | 'muneca' | 'orejas';
  isNew?: boolean;
}> = [
  { id: 'gafas_sol', label: 'Gafas de Sol', category: 'ojos', isNew: true },
  { id: 'gafas_redondas', label: 'Gafas Redondas', category: 'ojos' },
  { id: 'gorra_uca', label: 'Gorra Campus', category: 'cabeza', isNew: true },
  { id: 'gorro_pescador', label: 'Bucket Hat', category: 'cabeza' },
  { id: 'pulsera_neon', label: 'Pulsera Neón VIP', category: 'muneca', isNew: true },
  { id: 'pulsera_fiesta', label: 'Pulsera Fiesta', category: 'muneca' },
  { id: 'pendientes_aro', label: 'Aros Plata', category: 'orejas' },
  { id: 'pendientes_estrella', label: 'Pendiente Estrella', category: 'orejas', isNew: true },
];

export const AVATAR_SCENE_THEMES: Array<{
  id: AvatarSceneTheme;
  label: string;
  ringColor: string;
}> = [
  { id: 'club_neon', label: 'Pista Neón', ringColor: '#A855F7' },
  { id: 'campus_sunset', label: 'Tarima UCA', ringColor: '#22D3EE' },
  { id: 'vip_gold', label: 'Escenario VIP', ringColor: '#F59E0B' },
];

export const AVATAR_GESTURES_CATALOG: AvatarGestureCatalogItem[] = [
  {
    id: 'saludar',
    nombre: 'Saludar',
    emoji: '👋',
    descripcion: 'Saludo cercano y amigable para presentarte por el campus y fiestas.',
    categoria: 'basico',
    costePuntos: 0,
    accentColor: '#38BDF8',
  },
  {
    id: 'victoria',
    nombre: 'Victoria / Fiesta',
    emoji: '✌️',
    descripcion: 'Signo de la victoria con energía positiva lista para la foto de grupo.',
    categoria: 'basico',
    costePuntos: 0,
    accentColor: '#34D399',
  },
  {
    id: 'brazos_cruzados',
    nombre: 'Cruzar de brazos',
    emoji: '😎',
    descripcion: 'Postura relajada y con estilo propio para destacar en tu perfil.',
    categoria: 'basico',
    costePuntos: 0,
    accentColor: '#6366F1',
  },
  {
    id: 'brindis',
    nombre: 'Brindis con Vaso',
    emoji: '🥂',
    descripcion: 'Brinda en alto con tu copa luminosa de fiesta universitaria.',
    categoria: 'premium',
    costePuntos: 500,
    accentColor: '#F59E0B',
  },
  {
    id: 'selfie',
    nombre: 'Selfie Pose',
    emoji: '📸',
    descripcion: 'Saca tu móvil con flash y posa con actitud para capturar el momento.',
    categoria: 'premium',
    costePuntos: 600,
    accentColor: '#EC4899',
  },
  {
    id: 'perreo',
    nombre: 'Paso de Baile / Perreo',
    emoji: '🕺',
    descripcion: 'Ritmo continuo en la pista con balanceo de caderas y hombros al compás.',
    categoria: 'premium',
    costePuntos: 700,
    accentColor: '#A855F7',
  },
  {
    id: 'dj_drop',
    nombre: 'DJ Drop / En las cabinas',
    emoji: '🎧',
    descripcion: 'Cascos puestos, mano en el oído y drop explosivo desde la cabina.',
    categoria: 'premium',
    costePuntos: 1200,
    accentColor: '#22D3EE',
  },
  {
    id: 'confeti',
    nombre: 'Lluvia de Confeti',
    emoji: '🎉',
    descripcion: 'Celebración VIP con salto de euforia y explosión real de confeti 3D.',
    categoria: 'premium',
    costePuntos: 1500,
    accentColor: '#FB7185',
  },
];

export const FREE_AVATAR_GESTURE_IDS: AvatarGestureId[] = AVATAR_GESTURES_CATALOG.filter(
  (g) => g.categoria === 'basico'
).map((g) => g.id);

export function getGestureCatalogItem(gestoId?: string): AvatarGestureCatalogItem {
  return (
    AVATAR_GESTURES_CATALOG.find((g) => g.id === gestoId) ||
    AVATAR_GESTURES_CATALOG[0]
  );
}

const isHex = (v: unknown): v is string =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

export function syncAvatarConfigFields(cfg: AvatarConfig): AvatarConfig {
  const safeCharId: AvatarCharacterId = isValidAvatarCharacterId(cfg.characterId)
    ? cfg.characterId
    : DEFAULT_AVATAR_CHARACTER_ID;
  return {
    ...cfg,
    characterId: safeCharId,
    coronaDorada: Boolean(cfg.coronaDorada),
    peanaDorada: Boolean(cfg.peanaDorada),
    tipoCara: cfg.cabezaTipo,
    colorOjos: cfg.ojosColor,
    tipoOjos: cfg.ojosTipo,
    cejas: cfg.cejasTipo,
    tonoPiel: cfg.pielColor,
    parteSuperior: cfg.ropaId,
    parteInferior: cfg.pantalonId,
    zapatillas: cfg.zapatillasId,
    accesorios: [...cfg.accesoriosIds],
    coloresSeleccionados: {
      piel: cfg.pielColor,
      pelo: cfg.peloColor,
      peloDegradado: cfg.peloDegradadoColor,
      ojos: cfg.ojosColor,
      ropa: cfg.ropaColor,
      pantalon: cfg.pantalonColor,
      zapatillas: cfg.zapatillasColor,
    },
  };
}

export function normalizeAvatarConfig(
  raw?: Partial<AvatarConfig> | null
): AvatarConfig {
  if (!raw || typeof raw !== 'object') {
    return syncAvatarConfigFields({ ...DEFAULT_AVATAR_CONFIG });
  }

  const rawAcc = Array.isArray(raw.accesoriosIds)
    ? raw.accesoriosIds
    : Array.isArray(raw.accesorios)
    ? raw.accesorios
    : DEFAULT_AVATAR_CONFIG.accesoriosIds;

  const safeAccessories = rawAcc
    .filter((id): id is AvatarAccessoryId =>
      AVATAR_ACCESSORIES.some((a) => a.id === id)
    )
    .slice(0, 6);

  const rawHead = raw.cabezaTipo ?? raw.tipoCara;
  const rawSkin =
    raw.pielColor ?? raw.tonoPiel ?? raw.coloresSeleccionados?.piel;
  const rawHairColor = raw.peloColor ?? raw.coloresSeleccionados?.pelo;
  const rawHairGrad =
    raw.peloDegradadoColor ?? raw.coloresSeleccionados?.peloDegradado;
  const rawEyesType = raw.ojosTipo ?? raw.tipoOjos;
  const rawEyesColor =
    raw.ojosColor ?? raw.colorOjos ?? raw.coloresSeleccionados?.ojos;
  const rawBrow = raw.cejasTipo ?? raw.cejas;
  const rawTop = raw.ropaId ?? raw.parteSuperior;
  const rawTopColor = raw.ropaColor ?? raw.coloresSeleccionados?.ropa;
  const rawPants = raw.pantalonId ?? raw.parteInferior;
  const rawPantsColor = raw.pantalonColor ?? raw.coloresSeleccionados?.pantalon;
  const rawShoes = raw.zapatillasId ?? raw.zapatillas;
  const rawShoesColor =
    raw.zapatillasColor ?? raw.coloresSeleccionados?.zapatillas;

  const peloColor = isHex(rawHairColor)
    ? rawHairColor
    : DEFAULT_AVATAR_CONFIG.peloColor;
  const peloDegradadoColor = isHex(rawHairGrad)
    ? rawHairGrad
    : peloColor;

  const safeCharacterId: AvatarCharacterId = isValidAvatarCharacterId(raw.characterId)
    ? raw.characterId
    : DEFAULT_AVATAR_CHARACTER_ID;

  return syncAvatarConfigFields({
    characterId: safeCharacterId,
    coronaDorada: Boolean(raw.coronaDorada),
    peanaDorada: Boolean(raw.peanaDorada),
    genero: AVATAR_BODY_BASES.some((b) => b.id === raw.genero)
      ? (raw.genero as AvatarBodyBase)
      : DEFAULT_AVATAR_CONFIG.genero,
    cabezaTipo: AVATAR_HEAD_TYPES.some((h) => h.id === rawHead)
      ? (rawHead as AvatarHeadType)
      : DEFAULT_AVATAR_CONFIG.cabezaTipo,
    pielColor: isHex(rawSkin) ? rawSkin : DEFAULT_AVATAR_CONFIG.pielColor,
    peloId: AVATAR_HAIR_STYLES.some((h) => h.id === raw.peloId)
      ? (raw.peloId as AvatarHairStyleId)
      : DEFAULT_AVATAR_CONFIG.peloId,
    peloColor,
    peloDegradadoColor,
    ojosTipo: AVATAR_EYE_TYPES.some((e) => e.id === rawEyesType)
      ? (rawEyesType as AvatarEyeType)
      : DEFAULT_AVATAR_CONFIG.ojosTipo,
    ojosColor: isHex(rawEyesColor)
      ? rawEyesColor
      : DEFAULT_AVATAR_CONFIG.ojosColor,
    cejasTipo: AVATAR_BROW_TYPES.some((b) => b.id === rawBrow)
      ? (rawBrow as AvatarBrowType)
      : DEFAULT_AVATAR_CONFIG.cejasTipo,
    barbaTipo: AVATAR_FACIAL_HAIR_TYPES.some((f) => f.id === raw.barbaTipo)
      ? (raw.barbaTipo as AvatarFacialHairType)
      : DEFAULT_AVATAR_CONFIG.barbaTipo,
    bocaTipo: AVATAR_MOUTH_TYPES.some((m) => m.id === raw.bocaTipo)
      ? (raw.bocaTipo as AvatarMouthType)
      : DEFAULT_AVATAR_CONFIG.bocaTipo,
    ropaId: AVATAR_OUTFITS.some((o) => o.id === rawTop)
      ? (rawTop as AvatarOutfitId)
      : DEFAULT_AVATAR_CONFIG.ropaId,
    ropaColor: isHex(rawTopColor)
      ? rawTopColor
      : DEFAULT_AVATAR_CONFIG.ropaColor,
    pantalonId: AVATAR_PANTS.some((p) => p.id === rawPants)
      ? (rawPants as AvatarPantsId)
      : DEFAULT_AVATAR_CONFIG.pantalonId,
    pantalonColor: isHex(rawPantsColor)
      ? rawPantsColor
      : DEFAULT_AVATAR_CONFIG.pantalonColor,
    zapatillasId: AVATAR_SHOES.some((s) => s.id === rawShoes)
      ? (rawShoes as AvatarShoesId)
      : DEFAULT_AVATAR_CONFIG.zapatillasId,
    zapatillasColor: isHex(rawShoesColor)
      ? rawShoesColor
      : DEFAULT_AVATAR_CONFIG.zapatillasColor,
    accesoriosIds: safeAccessories,
    fondoEscena: AVATAR_SCENE_THEMES.some((t) => t.id === raw.fondoEscena)
      ? (raw.fondoEscena as AvatarSceneTheme)
      : DEFAULT_AVATAR_CONFIG.fondoEscena,
    gestoEquipadoId: AVATAR_GESTURES_CATALOG.some((g) => g.id === raw.gestoEquipadoId)
      ? (raw.gestoEquipadoId as AvatarGestureId)
      : DEFAULT_AVATAR_CONFIG.gestoEquipadoId,
  });
}

export function buildRandomAvatarConfig(
  unlockedGestureIds: AvatarGestureId[] = FREE_AVATAR_GESTURE_IDS,
  reputationPoints = 0
): AvatarConfig {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const unlockedCharacters = KENNEY_AVATAR_CHARACTERS.filter((c) =>
    isAvatarCharacterUnlocked(c.id, reputationPoints)
  );
  const chosenChar = pick(
    unlockedCharacters.length > 0 ? unlockedCharacters : NORMAL_AVATAR_CHARACTERS
  );
  const canUseGold = isGoldenCrownUnlocked(reputationPoints);
  const hairColor = pick(AVATAR_HAIR_COLORS).hex;
  const useGradient = Math.random() > 0.5;
  const gradientColor = useGradient ? pick(AVATAR_HAIR_COLORS).hex : hairColor;
  const eyeAcc =
    Math.random() > 0.62
      ? [pick(['gafas_sol', 'gafas_redondas'] as AvatarAccessoryId[])]
      : [];
  const headAcc =
    Math.random() > 0.72
      ? [pick(['gorra_uca', 'gorro_pescador'] as AvatarAccessoryId[])]
      : [];
  const wristAcc =
    Math.random() > 0.35
      ? [pick(['pulsera_fiesta', 'pulsera_neon'] as AvatarAccessoryId[])]
      : [];
  const earAcc =
    Math.random() > 0.6
      ? [pick(['pendientes_aro', 'pendientes_estrella'] as AvatarAccessoryId[])]
      : [];

  const availableGestures =
    unlockedGestureIds.length > 0 ? unlockedGestureIds : FREE_AVATAR_GESTURE_IDS;

  return syncAvatarConfigFields({
    characterId: chosenChar.id,
    coronaDorada: canUseGold,
    peanaDorada: canUseGold,
    genero: pick(AVATAR_BODY_BASES).id,
    cabezaTipo: pick(AVATAR_HEAD_TYPES).id,
    pielColor: pick(AVATAR_SKIN_TONES).hex,
    peloId: pick(AVATAR_HAIR_STYLES).id,
    peloColor: hairColor,
    peloDegradadoColor: gradientColor,
    ojosTipo: pick(AVATAR_EYE_TYPES).id,
    ojosColor: pick(AVATAR_EYE_COLORS).hex,
    cejasTipo: pick(AVATAR_BROW_TYPES).id,
    barbaTipo: pick(AVATAR_FACIAL_HAIR_TYPES).id,
    bocaTipo: pick(AVATAR_MOUTH_TYPES).id,
    ropaId: pick(AVATAR_OUTFITS).id,
    ropaColor: pick(AVATAR_CLOTHING_COLORS).hex,
    pantalonId: pick(AVATAR_PANTS).id,
    pantalonColor: pick(AVATAR_PANTS_COLORS).hex,
    zapatillasId: pick(AVATAR_SHOES).id,
    zapatillasColor: pick(AVATAR_SHOES_COLORS).hex,
    accesoriosIds: [...eyeAcc, ...headAcc, ...wristAcc, ...earAcc],
    fondoEscena: pick(AVATAR_SCENE_THEMES).id,
    gestoEquipadoId: pick(availableGestures),
  });
}
