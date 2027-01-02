export type ServerAvatarCharacterId =
  | 'character-male-a'
  | 'character-male-b'
  | 'character-male-c'
  | 'character-male-d'
  | 'character-male-e'
  | 'character-male-f'
  | 'character-male-g'
  | 'character-female-a'
  | 'character-female-b'
  | 'character-female-c'
  | 'character-female-d'
  | 'character-female-e'
  | 'character-female-f'
  | 'character-robot'
  | 'character-alien'
  | 'character-knight'
  | 'character-zombie';

export interface ServerAvatarCharacterRule {
  id: ServerAvatarCharacterId;
  requiredPoints: number;
  requiredLevelName: string;
  category: 'normal' | 'especial';
}

export const GOLDEN_REWARD_REQUIRED_POINTS = 10000;
export const GOLDEN_REWARD_LEVEL_NAME = 'Mito de Algeciras';

export const SERVER_AVATAR_RULES: Record<ServerAvatarCharacterId, ServerAvatarCharacterRule> = {
  'character-male-a': { id: 'character-male-a', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-male-b': { id: 'character-male-b', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-male-c': { id: 'character-male-c', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-male-d': { id: 'character-male-d', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-male-e': { id: 'character-male-e', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-male-f': { id: 'character-male-f', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-male-g': { id: 'character-male-g', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-female-a': { id: 'character-female-a', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-female-b': { id: 'character-female-b', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-female-c': { id: 'character-female-c', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-female-d': { id: 'character-female-d', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-female-e': { id: 'character-female-e', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-female-f': { id: 'character-female-f', requiredPoints: 0, requiredLevelName: 'Novato', category: 'normal' },
  'character-robot': { id: 'character-robot', requiredPoints: 1500, requiredLevelName: 'Veterano', category: 'especial' },
  'character-alien': { id: 'character-alien', requiredPoints: 1500, requiredLevelName: 'Veterano', category: 'especial' },
  'character-knight': { id: 'character-knight', requiredPoints: 3000, requiredLevelName: 'Jefe de facultad', category: 'especial' },
  'character-zombie': { id: 'character-zombie', requiredPoints: 6000, requiredLevelName: 'Leyenda', category: 'especial' },
};

export function isAllowedServerCharacterId(raw: unknown): raw is ServerAvatarCharacterId {
  return (
    typeof raw === 'string' &&
    Object.prototype.hasOwnProperty.call(SERVER_AVATAR_RULES, raw)
  );
}

export interface AvatarEquipValidationInput {
  characterId: unknown;
  coronaDorada?: unknown;
  peanaDorada?: unknown;
  authoritativePoints: number;
  isBanned?: boolean;
}

export type AvatarEquipValidationResult =
  | {
      allowed: true;
      characterId: ServerAvatarCharacterId;
      coronaDorada: boolean;
      peanaDorada: boolean;
      authoritativePoints: number;
    }
  | {
      allowed: false;
      statusCode: 400 | 403;
      code: 'USER_BANNED' | 'INVALID_CHARACTER' | 'CHARACTER_LOCKED' | 'GOLDEN_REWARD_LOCKED';
      error: string;
      requiredPoints?: number;
      requiredLevelName?: string;
      currentPoints: number;
    };

export function validateAvatarEquipRequest(
  input: AvatarEquipValidationInput
): AvatarEquipValidationResult {
  const safePoints = Math.max(0, Math.round(Number(input.authoritativePoints) || 0));

  if (input.isBanned) {
    return {
      allowed: false,
      statusCode: 403,
      code: 'USER_BANNED',
      error: 'Tu cuenta está suspendida y no puede modificar el avatar.',
      currentPoints: safePoints,
    };
  }

  const rawChar = typeof input.characterId === 'string' ? input.characterId.trim() : '';
  if (!isAllowedServerCharacterId(rawChar)) {
    return {
      allowed: false,
      statusCode: 400,
      code: 'INVALID_CHARACTER',
      error: 'Personaje de avatar no válido o no permitido en UniLife.',
      currentPoints: safePoints,
    };
  }

  const rule = SERVER_AVATAR_RULES[rawChar];
  if (safePoints < rule.requiredPoints) {
    return {
      allowed: false,
      statusCode: 403,
      code: 'CHARACTER_LOCKED',
      error: `Personaje bloqueado: se desbloquea en el nivel ${rule.requiredLevelName} (${rule.requiredPoints} pts).`,
      requiredPoints: rule.requiredPoints,
      requiredLevelName: rule.requiredLevelName,
      currentPoints: safePoints,
    };
  }

  const wantsCrown = input.coronaDorada === true;
  const wantsGoldPedestal = input.peanaDorada === true;
  if ((wantsCrown || wantsGoldPedestal) && safePoints < GOLDEN_REWARD_REQUIRED_POINTS) {
    return {
      allowed: false,
      statusCode: 403,
      code: 'GOLDEN_REWARD_LOCKED',
      error: `La corona dorada y peana dorada se desbloquean en el nivel ${GOLDEN_REWARD_LEVEL_NAME} (${GOLDEN_REWARD_REQUIRED_POINTS} pts).`,
      requiredPoints: GOLDEN_REWARD_REQUIRED_POINTS,
      requiredLevelName: GOLDEN_REWARD_LEVEL_NAME,
      currentPoints: safePoints,
    };
  }

  return {
    allowed: true,
    characterId: rawChar,
    coronaDorada: wantsCrown,
    peanaDorada: wantsGoldPedestal,
    authoritativePoints: safePoints,
  };
}
