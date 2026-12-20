import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminFirestore } from '../_lib/firebaseAdmin.ts';
import { dispatchTopicPush, type PushTopicType } from '../_lib/pushSender.ts';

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
const MODERATOR_EMAIL = 'aharonroman@gmail.com';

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
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

async function fetchCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) throw new Error('No se pudieron obtener certificados Firebase.');
  const certs = (await res.json()) as Record<string, string>;
  const maxAgeMatch = /max-age=(\d+)/i.exec(res.headers.get('cache-control') || '');
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
  cachedGoogleCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

export async function verifyIdToken(
  idToken: string,
  projectId: string
): Promise<{ uid: string; email: string; emailVerified: boolean }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw Object.assign(new Error('Token Firebase inválido.'), { statusCode: 401 });
  }
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw Object.assign(new Error('Token Firebase inválido.'), { statusCode: 401 });
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !payload.sub ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.exp !== 'number' ||
    payload.exp < nowSec - 60
  ) {
    throw Object.assign(new Error('Sesión Firebase caducada o inválida.'), { statusCode: 401 });
  }

  let certs = await fetchCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    cachedGoogleCerts = null;
    certs = await fetchCerts();
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw Object.assign(new Error('Certificado Firebase no encontrado.'), { statusCode: 401 });
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  if (!verifier.verify(certPem, Buffer.from(parts[2], 'base64url'))) {
    throw Object.assign(new Error('Firma Firebase inválida.'), { statusCode: 401 });
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    if (req.method === 'OPTIONS') {
      sendJson(res, 200, { success: true });
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    const projectId =
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      'unilife-algeciras';

    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      sendJson(res, 401, { success: false, error: 'Autenticación requerida.' });
      return;
    }

    const caller = await verifyIdToken(idToken, projectId);
    const body = await readBodySafe(req);
    const topic = body.topic === 'quedadas' || body.topic === 'fiestas' ? (body.topic as PushTopicType) : null;
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';

    if (!topic || !/^[a-zA-Z0-9_-]{2,128}$/.test(targetId)) {
      sendJson(res, 400, { success: false, error: 'Parámetros de notificación inválidos.' });
      return;
    }

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      sendJson(res, 200, {
        success: false,
        skipped: true,
        reason: 'admin_not_configured',
      });
      return;
    }

    // Check caller moderator status safely
    const isBootstrappedMod = caller.email === MODERATOR_EMAIL && caller.emailVerified;
    let isMod = isBootstrappedMod;
    if (!isMod) {
      const adminDoc = await adminDb.collection('admins').doc(caller.uid).get();
      isMod = adminDoc.exists;
    }

    if (topic === 'quedadas') {
      const snap = await adminDb.collection('meetups').doc(targetId).get();
      if (!snap.exists) {
        sendJson(res, 404, { success: false, error: 'Quedada no encontrada.' });
        return;
      }
      const data = snap.data() || {};
      if (data.status !== 'active') {
        sendJson(res, 200, { success: false, skipped: true, reason: 'not_active' });
        return;
      }
      if (!isMod && data.userId !== caller.uid) {
        sendJson(res, 403, { success: false, error: 'No autorizado.' });
        return;
      }
      const title = `Nueva quedada: ${String(data.title || 'Campus UCA')}`;
      const location = String(data.location || 'Algeciras');
      const result = await dispatchTopicPush({
        topic: 'quedadas',
        targetId,
        title,
        body: `En ${location}. ¡Echa un vistazo y apúntate!`,
        url: `/quedadas/${encodeURIComponent(targetId)}`,
        excludeUid: String(data.userId || caller.uid),
      });
      sendJson(res, 200, { success: true, ...result });
      return;
    }

    // topic === 'fiestas'
    const fiestaSnap = await adminDb.collection('fiestasUniversitarias').doc(targetId).get();
    if (!fiestaSnap.exists) {
      sendJson(res, 404, { success: false, error: 'Fiesta no encontrada.' });
      return;
    }
    const fData = fiestaSnap.data() || {};
    if (fData.estado !== 'publicada') {
      sendJson(res, 200, { success: false, skipped: true, reason: 'not_published' });
      return;
    }
    if (!isMod && fData.creadorId !== caller.uid) {
      sendJson(res, 403, { success: false, error: 'No autorizado.' });
      return;
    }
    const title = `Nueva fiesta: ${String(fData.titulo || 'UniLife Party')}`;
    const club = String(fData.discoteca || 'Algeciras');
    const result = await dispatchTopicPush({
      topic: 'fiestas',
      targetId,
      title,
      body: `En ${club}. Ya disponible en UniLife.`,
      url: `/fiestas/${encodeURIComponent(targetId)}`,
      excludeUid: String(fData.creadorId || caller.uid),
    });
    sendJson(res, 200, { success: true, ...result });
  } catch (error: unknown) {
    const statusCode =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    console.error('[/api/notifications/send-topic-push] Error:', error instanceof Error ? error.message : String(error));
    sendJson(res, statusCode, {
      success: false,
      error: statusCode >= 500 ? 'No se pudo enviar el aviso push.' : (error as Error).message,
    });
  }
}
