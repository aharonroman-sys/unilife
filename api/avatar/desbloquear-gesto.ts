import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyApiSecurityHeaders, checkApiRateLimit } from '../_lib/security.ts';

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

const GESTURE_COSTS: Record<string, number> = {
  saludar: 0,
  victoria: 0,
  brazos_cruzados: 0,
  brindis: 500,
  selfie: 600,
  perreo: 700,
  dj_drop: 1200,
  confeti: 1500,
};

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
    throw Object.assign(new Error('Algoritmo o kid del token Firebase inválido.'), { statusCode: 401 });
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

    const rate = checkApiRateLimit(req, 'avatar-unlock', 25, 60_000);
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
    const firestoreBaseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;

    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      sendJson(res, 401, {
        success: false,
        error: 'Falta el token de autenticación Firebase.',
      });
      return;
    }

    const { uid } = await verifyFirebaseIdTokenNative(idToken, projectId);
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      sendJson(res, 400, { success: false, error: 'Identificador de usuario inválido.' });
      return;
    }

    const gestoId = typeof body.gestoId === 'string' ? body.gestoId.trim() : '';
    if (!Object.prototype.hasOwnProperty.call(GESTURE_COSTS, gestoId)) {
      sendJson(res, 400, {
        success: false,
        error: `Gesto desconocido o no disponible: ${gestoId || '(vacío)'}`,
      });
      return;
    }

    const cost = GESTURE_COSTS[gestoId];
    const unlockId = `${uid}_${gestoId}`;

    // Read current user profile + existing unlock + avatar/leaderboard in parallel
    const [userRes, unlockRes, avatarRes, leaderboardRes] = await Promise.all([
      fetch(`${firestoreBaseUrl}/users/${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${firestoreBaseUrl}/gestosDesbloqueados/${encodeURIComponent(unlockId)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${firestoreBaseUrl}/avatars/${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${firestoreBaseUrl}/leaderboard/${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
    ]);

    if (!userRes.ok) {
      const errText = await userRes.text().catch(() => '');
      throw Object.assign(
        new Error(`No se pudo consultar el perfil del estudiante (HTTP ${userRes.status}): ${errText}`),
        { statusCode: userRes.status === 404 ? 404 : userRes.status === 403 ? 403 : 502 }
      );
    }

    const userJson = (await userRes.json()) as { fields?: Record<string, Record<string, unknown>> };
    const userFields = userJson.fields || {};
    if (parseFirestoreBoolean(userFields.isBanned)) {
      sendJson(res, 403, {
        success: false,
        error: 'Tu cuenta está suspendida y no puede desbloquear gestos.',
      });
      return;
    }

    const userCredits = parseFirestoreNumber(userFields.credits);
    const manuallyAdjusted = parseFirestoreBoolean(userFields.creditsManuallyAdjusted);

    let avatarExists = false;
    let avatarPuntos: number | null = null;
    if (avatarRes.ok) {
      avatarExists = true;
      const avatarJson = (await avatarRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      avatarPuntos = parseFirestoreNumber(avatarJson.fields?.puntosUnilife);
    }

    let leaderboardExists = false;
    let leaderboardCredits: number | null = null;
    if (leaderboardRes.ok) {
      leaderboardExists = true;
      const lbJson = (await leaderboardRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      leaderboardCredits = parseFirestoreNumber(lbJson.fields?.credits);
    }

    const currentBalance = Math.max(
      0,
      Math.round(
        manuallyAdjusted
          ? (userCredits ?? avatarPuntos ?? 0)
          : (userCredits ?? leaderboardCredits ?? avatarPuntos ?? 0)
      )
    );

    // Free gesture or already unlocked -> return success idempotently without charging again
    if (cost === 0 || unlockRes.ok) {
      sendJson(res, 200, {
        success: true,
        alreadyUnlocked: true,
        gestoId,
        unlockId,
        costePuntos: 0,
        puntosUnilife: currentBalance,
        fechaDesbloqueo: new Date().toISOString(),
      });
      return;
    }

    if (currentBalance < cost) {
      const faltantes = cost - currentBalance;
      sendJson(res, 402, {
        success: false,
        insufficientPoints: true,
        error: `Te faltan ${faltantes} pts Unilife para desbloquear este gesto.`,
        puntosActuales: currentBalance,
        costePuntos: cost,
        puntosFaltantes: faltantes,
      });
      return;
    }

    const newBalance = Math.max(0, currentBalance - cost);
    const docPrefix = `projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
    const unlockPath = `${docPrefix}/gestosDesbloqueados/${unlockId}`;
    const userPath = `${docPrefix}/users/${uid}`;
    const avatarPath = `${docPrefix}/avatars/${uid}`;
    const leaderboardPath = `${docPrefix}/leaderboard/${uid}`;

    const writes: Array<Record<string, unknown>> = [
      {
        currentDocument: { exists: false },
        update: {
          name: unlockPath,
          fields: {
            id: { stringValue: unlockId },
            usuarioId: { stringValue: uid },
            gestoId: { stringValue: gestoId },
            costePuntos: { integerValue: String(cost) },
          },
        },
        updateTransforms: [{ fieldPath: 'fechaDesbloqueo', setToServerValue: 'REQUEST_TIME' }],
      },
      {
        currentDocument: { exists: true },
        update: {
          name: userPath,
          fields: {
            credits: { integerValue: String(newBalance) },
            creditsManuallyAdjusted: { booleanValue: true },
          },
        },
        updateMask: {
          fieldPaths: ['credits', 'creditsManuallyAdjusted'],
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
    ];

    if (avatarExists) {
      writes.push({
        currentDocument: { exists: true },
        update: {
          name: avatarPath,
          fields: {
            puntosUnilife: { integerValue: String(newBalance) },
          },
        },
        updateMask: {
          fieldPaths: ['puntosUnilife'],
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      });
    }

    if (leaderboardExists) {
      writes.push({
        currentDocument: { exists: true },
        update: {
          name: leaderboardPath,
          fields: {
            credits: { integerValue: String(newBalance) },
          },
        },
        updateMask: {
          fieldPaths: ['credits'],
        },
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
        new Error(`No se pudo registrar el desbloqueo en Firestore (HTTP ${commitRes.status}): ${commitErr}`),
        { statusCode: commitRes.status === 403 ? 403 : 500 }
      );
    }

    sendJson(res, 200, {
      success: true,
      alreadyUnlocked: false,
      gestoId,
      unlockId,
      costePuntos: cost,
      puntosUnilifeAnterior: currentBalance,
      puntosUnilife: newBalance,
      fechaDesbloqueo: new Date().toISOString(),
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
    console.error('[/api/avatar/desbloquear-gesto] Error:', errObj);
    sendJson(res, statusCode, {
      success: false,
      error: errObj.message || 'Error interno en /api/avatar/desbloquear-gesto',
    });
  }
}
