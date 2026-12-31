import type {
  Hermandad,
  HermandadMember,
  HermandadRole,
  HermandadSelectionProcess,
} from '../types/unilife';

export const DEFAULT_HERMANDAD_MIN_POINTS = 150;
export const MAX_HERMANDAD_MIN_POINTS = 100000;

export const HERMANDAD_ROLES: readonly {
  id: HermandadRole;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  {
    id: 'presidente',
    label: 'Presidente',
    shortLabel: 'Presidente',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
  },
  {
    id: 'vicepresidente',
    label: 'Vicepresidente',
    shortLabel: 'Vicepresidente',
    badgeClass: 'bg-blue-500/15 text-[#2563EB] dark:text-blue-300 border-blue-500/35',
  },
  {
    id: 'tesorero',
    label: 'Tesorero',
    shortLabel: 'Tesorero',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  {
    id: 'vocal_fiestas',
    label: 'Vocal de Fiestas',
    shortLabel: 'Vocal Fiestas',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  },
  {
    id: 'vocal_deportes',
    label: 'Vocal de Deportes',
    shortLabel: 'Vocal Deportes',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35',
  },
  {
    id: 'miembro',
    label: 'Miembro',
    shortLabel: 'Miembro',
    badgeClass: 'bg-slate-500/12 text-[var(--text-secondary)] border-[var(--border-subtle)]',
  },
] as const;

export const HERMANDAD_SELECTION_PROCESSES: readonly {
  id: HermandadSelectionProcess;
  label: string;
  description: string;
}[] = [
  {
    id: 'abierta',
    label: 'Abierta con solicitud',
    description: 'Cualquier estudiante puede pedir acceso con una breve presentación.',
  },
  {
    id: 'solicitud_preguntas',
    label: 'Solicitud con preguntas',
    description: 'Los aspirantes responden a las preguntas indicadas por la hermandad.',
  },
  {
    id: 'invitacion',
    label: 'Por invitación / recomendación',
    description: 'Acceso preferente por contacto o recomendación de miembros actuales.',
  },
  {
    id: 'mixto',
    label: 'Proceso mixto',
    description: 'Combinación de solicitud escrita y entrevista o quedada de bienvenida.',
  },
] as const;

export const HERMANDAD_COLOR_PRESETS: readonly {
  name: string;
  primary: string;
  secondary: string;
}[] = [
  { name: 'Azul Bahía', primary: '#1D4ED8', secondary: '#0EA5E9' },
  { name: 'Carmesí Estrecho', primary: '#BE123C', secondary: '#F43F5E' },
  { name: 'Esmeralda Campus', primary: '#047857', secondary: '#10B981' },
  { name: 'Ámbar Algeciras', primary: '#B45309', secondary: '#F59E0B' },
  { name: 'Índigo Nocturno', primary: '#4338CA', secondary: '#8B5CF6' },
  { name: 'Pizarra & Oro', primary: '#1E293B', secondary: '#D97706' },
];

export function getHermandadRoleMeta(role?: HermandadRole | null) {
  return HERMANDAD_ROLES.find((r) => r.id === role) || HERMANDAD_ROLES[HERMANDAD_ROLES.length - 1];
}

export function getSelectionProcessLabel(process?: HermandadSelectionProcess | null): string {
  return (
    HERMANDAD_SELECTION_PROCESSES.find((p) => p.id === process)?.label || 'Solicitud de ingreso'
  );
}

/**
 * Normalizes a hermandad name into a deterministic URL/doc-ID safe slug
 * used to guarantee global uniqueness without duplicates.
 */
export function normalizeHermandadNameSlug(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  const clean = (raw || '').trim();
  return HEX_COLOR_RE.test(clean) ? clean.toUpperCase() : fallback;
}

export function isSafeImageSrc(raw?: string | null): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  if (/^data:image\/(jpeg|jpg|png|webp|avif);base64,/i.test(value)) {
    return value.length <= 160000;
  }
  if (/^https:\/\//i.test(value)) {
    return value.length <= 1000 && !/\.svg(\?|$)/i.test(value);
  }
  return false;
}

export function timestampToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export function formatHermandadDate(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return 'Reciente';
  return new Date(ms).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatChatTime(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return 'Ahora';
  return new Date(ms).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Selects the deterministic presidency successor when a president leaves without manual transfer:
 * 1) Oldest vicepresidente by joinedAt
 * 2) Otherwise oldest remaining member by joinedAt
 */
export function pickPresidencySuccessor(
  members: HermandadMember[],
  leavingUid: string
): HermandadMember | null {
  const remaining = members.filter((m) => m.userId !== leavingUid);
  if (remaining.length === 0) return null;

  const sortBySeniority = (a: HermandadMember, b: HermandadMember) => {
    const diff = timestampToMillis(a.joinedAt) - timestampToMillis(b.joinedAt);
    if (diff !== 0) return diff;
    return a.userId.localeCompare(b.userId);
  };

  const vps = remaining.filter((m) => m.role === 'vicepresidente').sort(sortBySeniority);
  if (vps.length > 0) return vps[0];

  return [...remaining].sort(sortBySeniority)[0] || null;
}

export const ROLE_SORT_ORDER: Record<HermandadRole, number> = {
  presidente: 0,
  vicepresidente: 1,
  tesorero: 2,
  vocal_fiestas: 3,
  vocal_deportes: 4,
  miembro: 5,
};

export function sortHermandadMembers(members: HermandadMember[]): HermandadMember[] {
  return [...members].sort((a, b) => {
    const roleDiff = (ROLE_SORT_ORDER[a.role] ?? 99) - (ROLE_SORT_ORDER[b.role] ?? 99);
    if (roleDiff !== 0) return roleDiff;
    return timestampToMillis(a.joinedAt) - timestampToMillis(b.joinedAt);
  });
}

/**
 * Computes real brotherhood total points as the sum of its active members' Unilife points.
 * Zero invented data; returns 0 if no members have points yet.
 */
export function computeHermandadTotalPoints(
  members: HermandadMember[],
  pointsByUid: Map<string, number>
): number {
  let total = 0;
  for (const m of members) {
    total += Math.max(0, Math.round(pointsByUid.get(m.userId) || 0));
  }
  return total;
}

export interface RankedHermandad {
  hermandad: Hermandad;
  members: HermandadMember[];
  totalPoints: number;
  memberCount: number;
  rank: number;
}

export function buildHermandadRanking(
  approvedHermandades: Hermandad[],
  membersByHermandadId: Record<string, HermandadMember[]>,
  pointsByUid: Map<string, number>
): RankedHermandad[] {
  const rows = approvedHermandades
    .filter((h) => h.status === 'approved')
    .map((h) => {
      const members = membersByHermandadId[h.id] || [];
      const totalPoints = computeHermandadTotalPoints(members, pointsByUid);
      const memberCount = members.length > 0 ? members.length : Math.max(0, h.memberCount || 0);
      return {
        hermandad: h,
        members,
        totalPoints,
        memberCount,
        rank: 0,
      };
    });

  rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
    return timestampToMillis(a.hermandad.foundedAt) - timestampToMillis(b.hermandad.foundedAt);
  });

  rows.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return rows;
}

// Lightweight client-side action rate limiter (chat & request anti-spam)
const actionTimestamps = new Map<string, number[]>();

export function checkClientActionRateLimit(
  bucketKey: string,
  maxActions: number,
  windowMs: number
): { allowed: boolean; waitSeconds: number } {
  const now = Date.now();
  const prev = (actionTimestamps.get(bucketKey) || []).filter((t) => now - t < windowMs);
  if (prev.length >= maxActions) {
    const oldest = prev[0] || now;
    const waitSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    actionTimestamps.set(bucketKey, prev);
    return { allowed: false, waitSeconds };
  }
  prev.push(now);
  actionTimestamps.set(bucketKey, prev);
  return { allowed: true, waitSeconds: 0 };
}

/**
 * Center-crops and compresses an uploaded image strictly to a square JPEG (no SVG allowed).
 */
export const ALLOWED_LOGO_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
export const MAX_LOGO_FILE_BYTES = 10 * 1024 * 1024;

export async function compressSquareLogoFile(file: File): Promise<string> {
  if (!ALLOWED_LOGO_MIMES.has(file.type.toLowerCase())) {
    throw new Error('Formato no permitido. Usa una imagen JPG, PNG, WebP o AVIF (sin SVG).');
  }
  if (file.size > MAX_LOGO_FILE_BYTES) {
    throw new Error('La imagen supera el límite de 10 MB.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });
    const side = Math.min(img.width || 1, img.height || 1);
    const sx = Math.floor(((img.width || 1) - side) / 2);
    const sy = Math.floor(((img.height || 1) - side) / 2);
    const outSize = 320;
    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo recortar el logo.');
    ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length > 120000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// ============================================================================
// INVITE TOKEN GENERATION, PERSISTENCE & SHARE HELPERS
// ============================================================================
const INVITE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const PENDING_INVITE_STORAGE_KEY = 'unilife_pending_hermandad_invite_v1';

export function generateHermandadInviteToken(): string {
  const length = 24;
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < length; i++) {
    suffix += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `inv_${suffix}`;
}

export function savePendingHermandadInvite(token: string, autoJoin = false): void {
  try {
    if (typeof sessionStorage === 'undefined' || !token.trim()) return;
    sessionStorage.setItem(
      PENDING_INVITE_STORAGE_KEY,
      JSON.stringify({ token: token.trim(), autoJoin: Boolean(autoJoin), savedAt: Date.now() })
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function getPendingHermandadInvite(): { token: string; autoJoin: boolean } | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; autoJoin?: unknown; savedAt?: unknown };
    if (typeof parsed?.token !== 'string' || parsed.token.length < 16 || parsed.token.length > 64) {
      return null;
    }
    // Expire pending session token after 2 hours
    if (typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt > 2 * 60 * 60 * 1000) {
      sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, autoJoin: Boolean(parsed.autoJoin) };
  } catch {
    return null;
  }
}

export function clearPendingHermandadInvite(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function buildInviteShareText(hermandadName: string, inviteUrl: string): string {
  return `¡Te invito a unirte a nuestra hermandad «${hermandadName}» en UniLife Algeciras! Entra directo desde aquí: ${inviteUrl}`;
}

export function buildWhatsAppInviteShareUrl(hermandadName: string, inviteUrl: string): string {
  const text = buildInviteShareText(hermandadName, inviteUrl);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
