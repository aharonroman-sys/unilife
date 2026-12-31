import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  FieldValue,
  buildAdminModeratorNotificationDoc,
  getAdminFirestore,
  getAdminStatusDiag,
} from '../../_lib/firebaseAdmin.ts';
import { dispatchTopicPush } from '../../_lib/pushSender.ts';
import { applyApiSecurityHeaders, checkApiRateLimit } from '../../_lib/security.ts';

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
    throw new Error(`No se pudieron obtener certificados públicos de Firebase (HTTP ${res.status}).`);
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
  const payload = decodeBase64UrlJson<{ aud?: string; iss?: string; sub?: string; exp?: number }>(parts[1]);

  if (header.alg !== 'RS256' || !header.kid) {
    throw Object.assign(new Error('Algoritmo o kid del token Firebase inválido.'), { statusCode: 401 });
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !payload.sub ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}`
  ) {
    throw Object.assign(new Error('El token Firebase no corresponde a este proyecto.'), { statusCode: 401 });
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
      throw Object.assign(new Error('Certificado de firma Firebase no encontrado.'), { statusCode: 401 });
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
    const num = Number(field.integerValue);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function parseFirestoreString(field: Record<string, unknown> | undefined): string {
  return typeof field?.stringValue === 'string' ? field.stringValue : '';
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

    const rate = checkApiRateLimit(req, 'verify-fiesta', 25, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      sendJson(res, 429, {
        success: false,
        error: 'Demasiadas solicitudes de verificación seguidas. Espera un momento.',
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
      sendJson(res, 401, { success: false, error: 'Falta el token de autenticación Firebase.' });
      return;
    }
    const { uid } = await verifyFirebaseIdTokenNative(idToken, projectId);

    const fiestaId = typeof body.fiestaId === 'string' ? body.fiestaId.trim() : '';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const paymentIntentId =
      typeof body.paymentIntentId === 'string' ? body.paymentIntentId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(fiestaId)) {
      sendJson(res, 400, { success: false, error: 'Identificador de fiesta inválido.' });
      return;
    }

    const fiestaUrl = `${firestoreBaseUrl}/fiestasUniversitarias/${encodeURIComponent(fiestaId)}`;
    const fiestaRes = await fetch(fiestaUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (fiestaRes.status === 404) {
      sendJson(res, 404, { success: false, error: 'La fiesta universitaria no existe.' });
      return;
    }
    if (!fiestaRes.ok) {
      const errText = await fiestaRes.text().catch(() => '');
      throw Object.assign(
        new Error(`Error leyendo la fiesta en Firestore (HTTP ${fiestaRes.status}): ${errText}`),
        { statusCode: fiestaRes.status === 403 ? 403 : 502 }
      );
    }

    const fiestaJson = (await fiestaRes.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    const fields = fiestaJson.fields || {};
    const creadorId = parseFirestoreString(fields.creadorId);
    const estado = parseFirestoreString(fields.estado);
    const tasaPagada = parseFirestoreBoolean(fields.tasaPagada);
    const storedSessionId = parseFirestoreString(fields.stripeSessionId);
    const tasaParsed = parseFirestoreNumber(fields.tasaAplicada);
    const tasaAplicada =
      tasaParsed !== null ? Math.round(Math.max(0, Math.min(9999, tasaParsed)) * 100) / 100 : 19.99;
    const expectedCents = Math.round(tasaAplicada * 100);

    if (creadorId !== uid) {
      sendJson(res, 403, { success: false, error: 'No eres el propietario de esta fiesta.' });
      return;
    }

    if (estado === 'publicada' && tasaPagada) {
      sendJson(res, 200, {
        success: true,
        alreadyPublished: true,
        fiestaId,
        status: 'publicada',
        tasaPagada: true,
        stripeSessionId: storedSessionId || paymentIntentId || sessionId,
        amountEur: tasaAplicada,
      });
      return;
    }

    if (estado !== 'aprobada_pendiente_pago') {
      sendJson(res, 400, {
        success: false,
        error: `Estado de fiesta inválido para confirmar pago (${estado}).`,
      });
      return;
    }

    const rawSecret = process.env.STRIPE_SECRET_KEY?.trim() || '';
    const hasValidStripeKey = /^(sk|rk)_(test|live)_[a-zA-Z0-9]+/.test(rawSecret);

    if (!hasValidStripeKey) {
      sendJson(res, 503, {
        success: false,
        error: 'STRIPE_SECRET_KEY no configurado en el servidor para verificar el pago.',
      });
      return;
    }

    const { default: Stripe } = await import('stripe');
    const stripe = new Stripe(rawSecret, {
      appInfo: { name: 'UniLife Algeciras', url: 'https://unilife-rosy.vercel.app' },
    });

    let verifiedStripeId = '';

    if (paymentIntentId) {
      if (!/^pi_[a-zA-Z0-9_]{6,120}$/.test(paymentIntentId)) {
        sendJson(res, 400, { success: false, error: 'Identificador de PaymentIntent inválido.' });
        return;
      }
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
      if (pi.status !== 'succeeded') {
        sendJson(res, 402, {
          success: false,
          error: `El pago en Stripe todavía no consta como completado (${pi.status}).`,
        });
        return;
      }
      if (
        pi.metadata?.tipo !== 'fiesta_universitaria' ||
        pi.metadata?.fiestaId !== fiestaId ||
        pi.metadata?.creadorId !== uid
      ) {
        sendJson(res, 403, {
          success: false,
          error: 'El PaymentIntent de Stripe no corresponde a esta fiesta o cuenta.',
        });
        return;
      }
      if (pi.currency !== 'eur' || pi.amount_received < expectedCents) {
        sendJson(res, 402, {
          success: false,
          error: 'El importe confirmado en Stripe no cubre la tasa aprobada.',
        });
        return;
      }
      verifiedStripeId = pi.id;
    } else {
      if (!/^cs_(test|live)_[a-zA-Z0-9_]{6,200}$/.test(sessionId)) {
        sendJson(res, 400, { success: false, error: 'Identificador de sesión Stripe inválido.' });
        return;
      }
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.payment_status !== 'paid') {
        sendJson(res, 402, {
          success: false,
          error: `El pago en Stripe Checkout aún no consta como completado (${session.payment_status}).`,
        });
        return;
      }
      if (
        session.metadata?.tipo !== 'fiesta_universitaria' ||
        session.metadata?.fiestaId !== fiestaId ||
        session.metadata?.creadorId !== uid
      ) {
        sendJson(res, 403, {
          success: false,
          error: 'La sesión de Stripe Checkout no corresponde a esta fiesta o cuenta.',
        });
        return;
      }
      if ((session.amount_total ?? 0) < expectedCents) {
        sendJson(res, 402, {
          success: false,
          error: 'El importe pagado en Stripe no cubre la tasa aprobada.',
        });
        return;
      }
      verifiedStripeId = session.id;
    }

    const fiestaTitle = parseFirestoreString(fields.titulo) || 'Fiesta universitaria';
    const creadorNombre = parseFirestoreString(fields.creadorNombre) || parseFirestoreString(fields.discoteca);

    const adminDb = getAdminFirestore();
    if (adminDb) {
      const fiestaRef = adminDb.collection('fiestasUniversitarias').doc(fiestaId);
      const notifId = `mn-paid-fiestas-${fiestaId}-${Date.now()}`.slice(0, 120);
      const notifRef = adminDb.collection('moderatorNotifications').doc(notifId);
      const notifDoc = buildAdminModeratorNotificationDoc({
        notificationId: notifId,
        type: 'publication_paid',
        section: 'fiestas',
        targetId: fiestaId,
        targetTitle: fiestaTitle,
        actorUid: uid,
        businessName: creadorNombre,
        amountEur: tasaAplicada,
        targetStatus: 'publicada',
        message: `${creadorNombre || 'Un empresario'} ha pagado ${tasaAplicada.toFixed(2)} € y publicado la fiesta «${fiestaTitle}».`,
      });

      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(fiestaRef);
        if (!snap.exists) {
          throw Object.assign(new Error('La fiesta universitaria no existe.'), { statusCode: 404 });
        }
        const data = snap.data() || {};
        if (data.creadorId !== uid) {
          throw Object.assign(new Error('No eres el propietario de esta fiesta.'), { statusCode: 403 });
        }
        if (data.estado === 'publicada' && data.tasaPagada === true) return;
        if (data.estado !== 'aprobada_pendiente_pago') {
          throw Object.assign(new Error(`Estado de fiesta inválido para confirmar pago (${String(data.estado || '')}).`), {
            statusCode: 400,
          });
        }
        tx.update(fiestaRef, {
          estado: 'publicada',
          tasaPagada: true,
          stripeSessionId: verifiedStripeId,
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(notifRef, notifDoc);
      });
    } else {
      const patchRes = await fetch(
        `${fiestaUrl}?updateMask.fieldPaths=estado&updateMask.fieldPaths=tasaPagada&updateMask.fieldPaths=stripeSessionId`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fields: {
              estado: { stringValue: 'publicada' },
              tasaPagada: { booleanValue: true },
              stripeSessionId: { stringValue: verifiedStripeId },
            },
          }),
        }
      );

      if (!patchRes.ok) {
        const errText = await patchRes.text().catch(() => '');
        throw Object.assign(
          new Error(`No se pudo publicar la fiesta tras el pago (HTTP ${patchRes.status}, admin=${getAdminStatusDiag()}): ${errText}`),
          { statusCode: patchRes.status === 403 ? 403 : 500 }
        );
      }
    }

    // Best-effort FCM push notification for published fiesta (never blocks response)
    const clubLabel = parseFirestoreString(fields.discoteca) || 'Algeciras';
    void dispatchTopicPush({
      topic: 'fiestas',
      targetId: fiestaId,
      title: `Nueva fiesta: ${fiestaTitle}`,
      body: `En ${clubLabel}. Ya disponible en UniLife.`,
      url: `/fiestas/${encodeURIComponent(fiestaId)}`,
      excludeUid: uid,
    }).catch(() => undefined);

    sendJson(res, 200, {
      success: true,
      fiestaId,
      status: 'publicada',
      tasaPagada: true,
      stripeSessionId: verifiedStripeId,
      amountEur: tasaAplicada,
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
    console.error('[/api/payments/stripe/verify-fiesta-checkout] Error:', errObj.message);
    sendJson(res, statusCode, {
      success: false,
      error:
        statusCode >= 500
          ? 'No se pudo verificar la sesión de pago en Stripe.'
          : errObj.message || 'Error verificando sesión de pago de fiesta en Stripe.',
    });
  }
}
