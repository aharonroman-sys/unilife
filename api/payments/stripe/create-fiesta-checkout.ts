import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applyApiSecurityHeaders,
  checkApiRateLimit,
  isLivePaymentEnvironment,
} from '../../_lib/security.ts';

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

function resolveSafeOrigin(req: ApiRequest, bodyOrigin: unknown): string {
  const candidates = [
    typeof bodyOrigin === 'string' ? bodyOrigin.trim() : '',
    typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '',
    process.env.APP_URL?.trim() || '',
    'https://unilife-rosy.vercel.app',
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed origin candidate
    }
  }
  return 'https://unilife-rosy.vercel.app';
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

    const rate = checkApiRateLimit(req, 'fiesta-checkout', 20, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      sendJson(res, 429, {
        success: false,
        error: 'Demasiadas solicitudes de pago seguidas. Espera un momento.',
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
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(fiestaId)) {
      sendJson(res, 400, { success: false, error: 'Identificador de fiesta inválido.' });
      return;
    }

    const fiestaUrl = `${firestoreBaseUrl}/fiestasUniversitarias/${encodeURIComponent(fiestaId)}`;
    const fiestaRes = await fetch(fiestaUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (fiestaRes.status === 404) {
      sendJson(res, 404, { success: false, error: 'No existe la fiesta universitaria solicitada.' });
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
    const creadorRol = parseFirestoreString(fields.creadorRol);
    const estado = parseFirestoreString(fields.estado);
    const tasaPagada = parseFirestoreBoolean(fields.tasaPagada);
    const titulo = (parseFirestoreString(fields.titulo) || 'Fiesta Universitaria').slice(0, 120);
    const discoteca = (parseFirestoreString(fields.discoteca) || 'Campus Algeciras').slice(0, 100);
    const tasaParsed = parseFirestoreNumber(fields.tasaAplicada);
    const tasaAplicada =
      tasaParsed !== null ? Math.round(Math.max(0, Math.min(9999, tasaParsed)) * 100) / 100 : 19.99;
    const amountCents = Math.round(tasaAplicada * 100);

    if (creadorId !== uid) {
      sendJson(res, 403, { success: false, error: 'No eres el propietario de esta fiesta.' });
      return;
    }
    if (creadorRol !== 'empresario') {
      sendJson(res, 400, { success: false, error: 'Solo las solicitudes de empresario requieren pago.' });
      return;
    }

    if (estado === 'publicada' && tasaPagada) {
      sendJson(res, 200, {
        success: true,
        alreadyPublished: true,
        fiestaId,
        status: 'publicada',
      });
      return;
    }

    if (estado !== 'aprobada_pendiente_pago') {
      sendJson(res, 400, {
        success: false,
        error: `La fiesta no está aprobada para pago (estado actual: ${estado}).`,
      });
      return;
    }

    // Zero-fee promotional grant -> publish immediately without Stripe redirect
    if (amountCents === 0) {
      const freeSessionId = `free_fiesta_${Date.now()}`;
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
              stripeSessionId: { stringValue: freeSessionId },
            },
          }),
        }
      );
      if (!patchRes.ok) {
        const patchErr = await patchRes.text().catch(() => '');
        throw Object.assign(
          new Error(`No se pudo activar la fiesta gratuita en Firestore: ${patchErr}`),
          { statusCode: patchRes.status === 403 ? 403 : 500 }
        );
      }
      sendJson(res, 200, {
        success: true,
        freeTariff: true,
        fiestaId,
        status: 'publicada',
        sessionId: freeSessionId,
        amountEur: 0,
      });
      return;
    }

    const rawSecret = process.env.STRIPE_SECRET_KEY?.trim() || '';
    const hasValidStripeKey = /^(sk|rk)_(test|live)_[a-zA-Z0-9]+/.test(rawSecret);
    const mode: 'TEST' | 'PRODUCTION' = isLivePaymentEnvironment() ? 'PRODUCTION' : 'TEST';

    if (body.simulateTestCheckout === true) {
      if (mode === 'PRODUCTION' || process.env.NODE_ENV === 'production') {
        sendJson(res, 403, {
          success: false,
          error: 'La simulación de pago no está permitida en producción.',
        });
        return;
      }
      const simSessionId = `cs_test_sim_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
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
              stripeSessionId: { stringValue: simSessionId },
            },
          }),
        }
      );
      if (!patchRes.ok) {
        const patchErr = await patchRes.text().catch(() => '');
        throw Object.assign(
          new Error(`Error activando fiesta en modo TEST: ${patchErr}`),
          { statusCode: patchRes.status === 403 ? 403 : 500 }
        );
      }
      sendJson(res, 200, {
        success: true,
        simulatedTest: true,
        fiestaId,
        status: 'publicada',
        sessionId: simSessionId,
        amountEur: tasaAplicada,
        mode,
      });
      return;
    }

    if (!hasValidStripeKey) {
      sendJson(res, 503, {
        success: false,
        stripeNotConfigured: true,
        canSimulateTest: mode === 'TEST',
        mode,
        amountEur: tasaAplicada,
        error:
          'Stripe Checkout no está configurado en el servidor (falta STRIPE_SECRET_KEY).',
      });
      return;
    }

    const { default: Stripe } = await import('stripe');
    const stripe = new Stripe(rawSecret, {
      appInfo: { name: 'UniLife Algeciras', url: 'https://unilife-rosy.vercel.app' },
    });

    const paymentMode = body.paymentMode === 'elements' ? 'elements' : 'checkout';

    if (paymentMode === 'elements') {
      const rawAttempt =
        typeof body.attemptKey === 'string'
          ? body.attemptKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
          : '';
      const idempotencyKey = rawAttempt
        ? `unilife_fiesta_pi_${uid}_${fiestaId}_${amountCents}_${rawAttempt}`
        : undefined;

      const paymentIntent = await stripe.paymentIntents.create(
        {
          amount: amountCents,
          currency: 'eur',
          automatic_payment_methods: { enabled: true },
          description: `UniLife Algeciras - Promoción Fiesta Universitaria: ${titulo} (${discoteca}) · IVA incluido`,
          metadata: {
            tipo: 'fiesta_universitaria',
            fiestaId,
            creadorId: uid,
            tasaEur: tasaAplicada.toFixed(2),
            environment: mode,
          },
        },
        idempotencyKey ? { idempotencyKey } : undefined
      );

      // Save pending PaymentIntent ID on draft document so owner/moderator can track it
      await fetch(`${fiestaUrl}?updateMask.fieldPaths=stripeSessionId`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            stripeSessionId: { stringValue: paymentIntent.id },
          },
        }),
      }).catch(() => undefined);

      sendJson(res, 200, {
        success: true,
        paymentMode: 'elements',
        fiestaId,
        paymentIntentId: paymentIntent.id,
        clientSecret: paymentIntent.client_secret,
        amountEur: tasaAplicada,
        currency: 'EUR',
        mode,
      });
      return;
    }

    const appOrigin = resolveSafeOrigin(req, body.origin);
    const successUrl = `${appOrigin}/?fiesta_checkout=success&fiestaId=${encodeURIComponent(
      fiestaId
    )}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${appOrigin}/?fiesta_checkout=cancel&fiestaId=${encodeURIComponent(
      fiestaId
    )}`;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'eur',
            unit_amount: amountCents,
            tax_behavior: 'inclusive',
            product_data: {
              name: `Promoción Fiesta Universitaria: ${titulo}`,
              description: `${discoteca} · Publicación destacada en UniLife Algeciras (IVA incluido)`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        tipo: 'fiesta_universitaria',
        fiestaId,
        creadorId: uid,
        tasaEur: tasaAplicada.toFixed(2),
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    // Save stripeSessionId on draft document so moderator/owner can track pending checkout
    await fetch(`${fiestaUrl}?updateMask.fieldPaths=stripeSessionId`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          stripeSessionId: { stringValue: session.id },
        },
      }),
    }).catch(() => undefined);

    sendJson(res, 200, {
      success: true,
      paymentMode: 'checkout',
      fiestaId,
      sessionId: session.id,
      url: session.url,
      amountEur: tasaAplicada,
      mode,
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
    console.error('[/api/payments/stripe/create-fiesta-checkout] Error:', errObj.message);
    sendJson(res, statusCode, {
      success: false,
      error:
        statusCode >= 500
          ? 'No se pudo iniciar la sesión de pago en Stripe. Inténtalo de nuevo.'
          : errObj.message || 'Error creando sesión de Stripe Checkout para la fiesta.',
    });
  }
}
