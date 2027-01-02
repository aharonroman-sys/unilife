import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { validateAvatarEquipRequest } from '../_lib/avatarSecurity.ts';
import { FieldValue, getAdminFirestore } from '../_lib/firebaseAdmin.ts';
import type { Firestore } from 'firebase-admin/firestore';
import { applyApiSecurityHeaders, checkApiRateLimit } from '../_lib/security.ts';

const REPUTATION_COLLECTION_REWARDS: Array<{ col: string; reward: number }> = [
  { col: 'notes', reward: 25 },
  { col: 'meetups', reward: 20 },
  { col: 'carpools', reward: 20 },
  { col: 'tutors', reward: 20 },
  { col: 'reviews', reward: 15 },
  { col: 'housing', reward: 15 },
  { col: 'spots', reward: 10 },
];

async function computeDerivedAdminReputation(db: Firestore, uid: string): Promise<number> {
  const [activitySnaps, ticketSnap, penaltySnap] = await Promise.all([
    Promise.all(
      REPUTATION_COLLECTION_REWARDS.map(({ col }) =>
        db.collection(col).where('userId', '==', uid).get()
      )
    ),
    db.collection('ticketPurchases').where('userId', '==', uid).get(),
    db.collection('creditNotifications').where('userId', '==', uid).get(),
  ]);

  let total = 0;
  activitySnaps.forEach((snap, idx) => {
    const reward = REPUTATION_COLLECTION_REWARDS[idx].reward;
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.status !== 'active' && d.status !== 'approved') return;
      if (d.authorRole === 'business' || d.isSeedPreview === true) return;
      total += reward;
    });
  });

  ticketSnap.forEach((docSnap) => {
    const d = docSnap.data();
    if (d.status !== 'confirmed') return;
    const pts = Number(d.puntosAplicados);
    if (Number.isFinite(pts) && pts > 0) total += Math.round(pts);
  });

  penaltySnap.forEach((docSnap) => {
    const d = docSnap.data();
    const ded = Number(d.creditsDeducted);
    if (Number.isFinite(ded) && ded > 0) total -= Math.round(ded);
  });

  return Math.max(0, Math.round(total));
}

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let cachedGoogleCerts: CertCache | null = null;

function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const chained = res.status(statusCode);
    if (typeof chained.json === 'function') {
      chained.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

async function readBodySafe(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    return trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
  }
  if (Buffer.isBuffer(req.body)) {
    const trimmed = req.body.toString('utf8').trim();
    return trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function getFirebaseProjectConfig(): { projectId: string; firestoreDatabaseId: string } {
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    'unilife-algeciras';
  const firestoreDatabaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    'ai-studio-5866850f-264a-4e9d-a0fd-cbb281a85a0a';
  return { projectId, firestoreDatabaseId };
}

async function fetchGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const certUrl =
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
  const res = await fetch(certUrl);
  if (!res.ok) {
    throw new Error(`No se pudieron obtener certificados Firebase (HTTP ${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
  cachedGoogleCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const jsonText = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(jsonText) as T;
}

async function verifyFirebaseIdTokenNative(
  idToken: string,
  projectId: string
): Promise<{ uid: string }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw Object.assign(new Error('Token Firebase inválido.'), { statusCode: 401 });
  }
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  const payload = decodeBase64UrlJson<{ aud?: string; iss?: string; sub?: string; exp?: number }>(
    parts[1]
  );

  if (header.alg !== 'RS256' || !header.kid) {
    throw Object.assign(new Error('Algoritmo o kid del token Firebase inválido.'), {
      statusCode: 401,
    });
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !payload.sub ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}`
  ) {
    throw Object.assign(new Error('El token Firebase no corresponde a este proyecto.'), {
      statusCode: 401,
    });
  }
  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 60) {
    throw Object.assign(new Error('Tu sesión Firebase ha caducado.'), { statusCode: 401 });
  }

  let certs = await fetchGoogleSecureTokenCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    cachedGoogleCerts = null;
    certs = await fetchGoogleSecureTokenCerts();
    certPem = certs[header.kid];
    if (!certPem) {
      throw Object.assign(new Error('Certificado de firma Firebase no encontrado.'), {
        statusCode: 401,
      });
    }
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  const valid = verifier.verify(certPem, Buffer.from(parts[2], 'base64url'));
  if (!valid) {
    throw Object.assign(new Error('Firma de sesión Firebase inválida.'), { statusCode: 401 });
  }
  return { uid: payload.sub };
}

function parseFirestoreNumber(field: Record<string, unknown> | undefined): number | null {
  if (!field) return null;
  if (typeof field.doubleValue === 'number' && Number.isFinite(field.doubleValue)) {
    return field.doubleValue;
  }
  if (typeof field.integerValue === 'string' || typeof field.integerValue === 'number') {
    const parsed = Number(field.integerValue);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseFirestoreBoolean(field: Record<string, unknown> | undefined): boolean {
  return field?.booleanValue === true;
}

function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function buildSanitizedAvatarPayload(
  incomingConfig: Record<string, unknown> | undefined,
  characterId: string,
  coronaDorada: boolean,
  peanaDorada: boolean
): Record<string, unknown> {
  const safeHex = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
  const safeStr = (v: unknown, fallback: string, maxLen: number) =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, maxLen) : fallback;

  const pielColor = safeHex(incomingConfig?.pielColor, '#F6CAA8');
  const peloColor = safeHex(incomingConfig?.peloColor, '#2B1E18');
  const peloDegradadoColor = safeHex(incomingConfig?.peloDegradadoColor, '#5C3A28');
  const ojosColor = safeHex(incomingConfig?.ojosColor, '#5C3A21');
  const ropaColor = safeHex(incomingConfig?.ropaColor, '#18181B');
  const pantalonColor = safeHex(incomingConfig?.pantalonColor, '#1E293B');
  const zapatillasColor = safeHex(incomingConfig?.zapatillasColor, '#18181B');
  const genero =
    incomingConfig?.genero === 'chico' ||
    incomingConfig?.genero === 'chica' ||
    incomingConfig?.genero === 'neutro'
      ? incomingConfig.genero
      : 'neutro';
  const cabezaTipo =
    incomingConfig?.cabezaTipo === 'oval' ||
    incomingConfig?.cabezaTipo === 'round' ||
    incomingConfig?.cabezaTipo === 'square' ||
    incomingConfig?.cabezaTipo === 'chubby'
      ? incomingConfig.cabezaTipo
      : 'oval';
  const fondoEscena =
    incomingConfig?.fondoEscena === 'club_neon' ||
    incomingConfig?.fondoEscena === 'campus_sunset' ||
    incomingConfig?.fondoEscena === 'vip_gold'
      ? incomingConfig.fondoEscena
      : coronaDorada
      ? 'vip_gold'
      : 'club_neon';

  return {
    characterId,
    coronaDorada,
    peanaDorada,
    genero,
    cabezaTipo,
    pielColor,
    peloId: safeStr(incomingConfig?.peloId, 'spiky', 24),
    peloColor,
    peloDegradadoColor,
    ojosTipo: safeStr(incomingConfig?.ojosTipo, 'classic', 24),
    ojosColor,
    cejasTipo: safeStr(incomingConfig?.cejasTipo, 'thick', 24),
    barbaTipo: safeStr(incomingConfig?.barbaTipo, 'none', 24),
    bocaTipo: safeStr(incomingConfig?.bocaTipo, 'smile', 24),
    ropaId: safeStr(incomingConfig?.ropaId, 'varsity_uca', 32),
    ropaColor,
    pantalonId: safeStr(incomingConfig?.pantalonId, 'jeans', 24),
    pantalonColor,
    zapatillasId: safeStr(incomingConfig?.zapatillasId, 'skate_black', 24),
    zapatillasColor,
    accesoriosIds: Array.isArray(incomingConfig?.accesoriosIds)
      ? incomingConfig.accesoriosIds.filter((x): x is string => typeof x === 'string').slice(0, 6)
      : [],
    fondoEscena,
    gestoEquipadoId: 'saludar',
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    applyApiSecurityHeaders(req, res, 'POST, OPTIONS');

    if (req.method === 'OPTIONS') {
      sendJson(res, 200, { success: true });
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    const rate = checkApiRateLimit(req, 'avatar-equip', 30, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      sendJson(res, 429, {
        success: false,
        error: 'Demasiadas solicitudes seguidas. Espera unos segundos.',
      });
      return;
    }

    const body = await readBodySafe(req);
    const { projectId, firestoreDatabaseId } = getFirebaseProjectConfig();

    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      sendJson(res, 401, {
        success: false,
        code: 'UNAUTHENTICATED',
        error: 'Falta el token de autenticación Firebase.',
      });
      return;
    }

    const { uid } = await verifyFirebaseIdTokenNative(idToken, projectId);
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      sendJson(res, 400, { success: false, error: 'Identificador de usuario inválido.' });
      return;
    }

    const incomingConfig =
      body.avatarConfig && typeof body.avatarConfig === 'object'
        ? (body.avatarConfig as Record<string, unknown>)
        : undefined;
    const requestedCharacterId = body.characterId ?? incomingConfig?.characterId;
    const requestedCrown = body.coronaDorada ?? incomingConfig?.coronaDorada ?? false;
    const requestedPedestal = body.peanaDorada ?? incomingConfig?.peanaDorada ?? false;

    // Authoritative check: prefer Firebase Admin SDK when configured; else Firestore REST with verified token
    const adminDb = getAdminFirestore();
    if (adminDb) {
      const userSnap = await adminDb.collection('users').doc(uid).get();
      if (!userSnap.exists) {
        sendJson(res, 404, {
          success: false,
          error: 'No se encontró el perfil del usuario.',
        });
        return;
      }
      const userData = userSnap.data() || {};
      const storedPoints = Math.max(0, Math.round(Number(userData.credits) || 0));
      let authoritativePoints = storedPoints;
      if (userData.creditsManuallyAdjusted !== true) {
        try {
          const derivedPoints = await computeDerivedAdminReputation(adminDb, uid);
          authoritativePoints = Math.min(storedPoints, derivedPoints);
        } catch {
          authoritativePoints = storedPoints;
        }
      }
      const validation = validateAvatarEquipRequest({
        characterId: requestedCharacterId,
        coronaDorada: requestedCrown,
        peanaDorada: requestedPedestal,
        authoritativePoints,
        isBanned: userData.isBanned === true,
      });

      if (!validation.allowed) {
        sendJson(res, validation.statusCode, {
          success: false,
          code: validation.code,
          error: validation.error,
          requiredPoints: validation.requiredPoints,
          requiredLevelName: validation.requiredLevelName,
          currentPoints: validation.currentPoints,
        });
        return;
      }

      const cleanAvatar = buildSanitizedAvatarPayload(
        incomingConfig,
        validation.characterId,
        validation.coronaDorada,
        validation.peanaDorada
      );

      const batch = adminDb.batch();
      batch.set(
        adminDb.collection('avatars').doc(uid),
        {
          usuarioId: uid,
          avatarConfig: cleanAvatar,
          puntosUnilife: validation.authoritativePoints,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: false }
      );
      batch.update(adminDb.collection('users').doc(uid), {
        avatarConfig: cleanAvatar,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const lbSnap = await adminDb.collection('leaderboard').doc(uid).get();
      if (lbSnap.exists) {
        batch.update(adminDb.collection('leaderboard').doc(uid), {
          avatarCharacterId: validation.characterId,
          coronaDorada: validation.coronaDorada,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      await batch.commit();

      sendJson(res, 200, {
        success: true,
        characterId: validation.characterId,
        coronaDorada: validation.coronaDorada,
        peanaDorada: validation.peanaDorada,
        authoritativePoints: validation.authoritativePoints,
        avatarConfig: cleanAvatar,
      });
      return;
    }

    // Fallback: Firestore REST API using verified Bearer token
    const firestoreBaseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;

    const [userRes, lbRes] = await Promise.all([
      fetch(`${firestoreBaseUrl}/users/${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${firestoreBaseUrl}/leaderboard/${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
    ]);

    if (!userRes.ok) {
      const errText = await userRes.text().catch(() => '');
      throw Object.assign(
        new Error(`No se pudo consultar el perfil del usuario (HTTP ${userRes.status}): ${errText}`),
        { statusCode: userRes.status === 404 ? 404 : userRes.status === 403 ? 403 : 502 }
      );
    }

    const userJson = (await userRes.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    const userFields = userJson.fields || {};
    const authoritativePoints = Math.max(0, Math.round(parseFirestoreNumber(userFields.credits) ?? 0));

    const validation = validateAvatarEquipRequest({
      characterId: requestedCharacterId,
      coronaDorada: requestedCrown,
      peanaDorada: requestedPedestal,
      authoritativePoints,
      isBanned: parseFirestoreBoolean(userFields.isBanned),
    });

    if (!validation.allowed) {
      sendJson(res, validation.statusCode, {
        success: false,
        code: validation.code,
        error: validation.error,
        requiredPoints: validation.requiredPoints,
        requiredLevelName: validation.requiredLevelName,
        currentPoints: validation.currentPoints,
      });
      return;
    }

    const cleanAvatar = buildSanitizedAvatarPayload(
      incomingConfig,
      validation.characterId,
      validation.coronaDorada,
      validation.peanaDorada
    );

    const docPrefix = `projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
    const avatarValue = toFirestoreValue(cleanAvatar);

    const writes: Array<Record<string, unknown>> = [
      {
        update: {
          name: `${docPrefix}/avatars/${uid}`,
          fields: {
            usuarioId: { stringValue: uid },
            avatarConfig: avatarValue,
            puntosUnilife: { integerValue: String(validation.authoritativePoints) },
          },
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      {
        currentDocument: { exists: true },
        update: {
          name: `${docPrefix}/users/${uid}`,
          fields: {
            avatarConfig: avatarValue,
          },
        },
        updateMask: { fieldPaths: ['avatarConfig'] },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
    ];

    if (lbRes.ok) {
      writes.push({
        currentDocument: { exists: true },
        update: {
          name: `${docPrefix}/leaderboard/${uid}`,
          fields: {
            avatarCharacterId: { stringValue: validation.characterId },
            coronaDorada: { booleanValue: validation.coronaDorada },
          },
        },
        updateMask: { fieldPaths: ['avatarCharacterId', 'coronaDorada'] },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      });
    }

    const commitRes = await fetch(`${firestoreBaseUrl}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
    });

    if (!commitRes.ok) {
      const commitErr = await commitRes.text().catch(() => '');
      throw Object.assign(
        new Error(`No se pudo guardar el avatar en Firestore (HTTP ${commitRes.status}): ${commitErr}`),
        { statusCode: commitRes.status === 403 ? 403 : 500 }
      );
    }

    sendJson(res, 200, {
      success: true,
      characterId: validation.characterId,
      coronaDorada: validation.coronaDorada,
      peanaDorada: validation.peanaDorada,
      authoritativePoints: validation.authoritativePoints,
      avatarConfig: cleanAvatar,
    });
  } catch (error: unknown) {
    const errObj = error instanceof Error ? error : new Error(String(error));
    const statusCode =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    console.error('[/api/avatar/equipar] Error:', errObj);
    sendJson(res, statusCode, {
      success: false,
      error: errObj.message || 'Error interno en /api/avatar/equipar',
    });
  }
}
