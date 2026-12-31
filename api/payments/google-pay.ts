import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type Stripe from 'stripe';
import {
  FieldValue,
  buildAdminModeratorNotificationDoc,
  getAdminFirestore,
  getAdminStatusDiag,
} from '../_lib/firebaseAdmin.ts';
import {
  applyApiSecurityHeaders,
  checkApiRateLimit,
  isLivePaymentEnvironment,
} from '../_lib/security.ts';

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
  cachedGoogleCerts = {
    certs,
    expiresAt: now + ttlMs,
  };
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
    throw Object.assign(new Error('Token de autenticación Firebase con formato inválido.'), {
      statusCode: 401,
    });
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
  }>(parts[1]);

  if (header.alg !== 'RS256' || !header.kid) {
    throw Object.assign(new Error('Algoritmo o kid del token Firebase inválido.'), {
      statusCode: 401,
    });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.sub || payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw Object.assign(new Error('El token Firebase no corresponde a este proyecto.'), {
      statusCode: 401,
    });
  }
  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 60) {
    throw Object.assign(new Error('Tu sesión Firebase ha caducado. Inicia sesión de nuevo.'), {
      statusCode: 401,
    });
  }

  const certs = await fetchGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    cachedGoogleCerts = null;
    const refreshedCerts = await fetchGoogleSecureTokenCerts();
    const retryCertPem = refreshedCerts[header.kid];
    if (!retryCertPem) {
      throw Object.assign(new Error('Certificado de firma Firebase no encontrado.'), {
        statusCode: 401,
      });
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    const valid = verifier.verify(retryCertPem, Buffer.from(parts[2], 'base64url'));
    if (!valid) {
      throw Object.assign(new Error('Firma de sesión Firebase inválida.'), { statusCode: 401 });
    }
    return { uid: payload.sub };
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

function parseFirestoreString(field: Record<string, unknown> | undefined): string {
  return typeof field?.stringValue === 'string' ? field.stringValue : '';
}

function toFirestoreNumber(value: number): { integerValue: string } | { doubleValue: number } {
  return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
}

function roundEur(value: number): number {
  return Math.round(Math.max(0, Math.min(9999, value)) * 100) / 100;
}

function parseReceivedAmountToCents(
  body: Record<string, unknown>,
  authoritativeCents: number
): number | null {
  if (typeof body.expectedAmountCents === 'number' && Number.isFinite(body.expectedAmountCents)) {
    return Math.round(body.expectedAmountCents);
  }
  const rawCandidate = body.amount ?? body.totalPrice ?? body.expectedAmountEur;
  if (rawCandidate === undefined || rawCandidate === null || rawCandidate === '') {
    return null;
  }
  const parsed =
    typeof rawCandidate === 'number'
      ? rawCandidate
      : Number(String(rawCandidate).trim().replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw Object.assign(new Error(`Importe recibido inválido: ${String(rawCandidate)}`), {
      statusCode: 400,
    });
  }
  const asEurCents = Math.round(parsed * 100);
  const asDirectCents = Math.round(parsed);
  if (Math.abs(asDirectCents - authoritativeCents) <= 1 && parsed >= 100 && Number.isInteger(parsed)) {
    return asDirectCents;
  }
  return asEurCents;
}

function extractRawGooglePayToken(paymentData: unknown): string | null {
  if (!paymentData || typeof paymentData !== 'object') return null;
  const methodData = (paymentData as Record<string, unknown>).paymentMethodData;
  if (!methodData || typeof methodData !== 'object') return null;
  const tokenizationData = (methodData as Record<string, unknown>).tokenizationData;
  if (!tokenizationData || typeof tokenizationData !== 'object') return null;
  const rawToken = (tokenizationData as Record<string, unknown>).token;
  return typeof rawToken === 'string' && rawToken.trim().length > 0 ? rawToken : null;
}

function extractStripeTokenFromGooglePay(paymentData: unknown): string | null {
  const rawToken = extractRawGooglePayToken(paymentData);
  if (!rawToken) return null;
  try {
    const parsed = JSON.parse(rawToken) as { id?: unknown };
    if (typeof parsed.id === 'string' && parsed.id.startsWith('tok_')) {
      return parsed.id;
    }
  } catch {
    if (rawToken.startsWith('tok_')) {
      return rawToken;
    }
  }
  return null;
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

    const rate = checkApiRateLimit(req, 'google-pay', 20, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      sendJson(res, 429, {
        success: false,
        error: 'Demasiadas solicitudes de pago seguidas. Espera un momento e inténtalo de nuevo.',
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
        error: 'Falta el token de autenticación Firebase (Authorization: Bearer).',
      });
      return;
    }

    const { uid } = await verifyFirebaseIdTokenNative(idToken, projectId);

    const listingIdRaw = body.listingId;
    if (typeof listingIdRaw !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(listingIdRaw)) {
      sendJson(res, 400, {
        success: false,
        error: `Identificador de publicación inválido: ${String(listingIdRaw)}`,
      });
      return;
    }
    const listingId = listingIdRaw;
    const section: 'pisos' | 'guia' = body.section === 'guia' ? 'guia' : 'pisos';
    const collectionName: 'housing' | 'spots' = section === 'pisos' ? 'housing' : 'spots';

    // Load authoritative tariff from Firestore (fallback to defaults 9.99 / 14.99 if doc does not exist)
    let authoritativeAmountEur = section === 'pisos' ? 9.99 : 14.99;
    const settingsRes = await fetch(`${firestoreBaseUrl}/appSettings/publicationFees`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (settingsRes.ok) {
      const settingsJson = (await settingsRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      const fields = settingsJson.fields || {};
      const feeNum = parseFirestoreNumber(
        section === 'pisos' ? fields.precio_publicacion_pisos : fields.precio_publicacion_guia
      );
      if (feeNum !== null) {
        authoritativeAmountEur = roundEur(feeNum);
      }
    } else if (settingsRes.status !== 404) {
      const errText = await settingsRes.text().catch(() => '');
      throw Object.assign(
        new Error(`Error leyendo tarifas de Firestore (HTTP ${settingsRes.status}): ${errText}`),
        { statusCode: 502 }
      );
    }

    const authoritativeCents = Math.round(authoritativeAmountEur * 100);
    const receivedCents = parseReceivedAmountToCents(body, authoritativeCents);
    if (receivedCents !== null && Math.abs(receivedCents - authoritativeCents) > 1) {
      sendJson(res, 409, {
        success: false,
        error: `El importe recibido (${(receivedCents / 100).toFixed(2)} €) no coincide con la tarifa vigente (${authoritativeAmountEur.toFixed(2)} €).`,
      });
      return;
    }

    // Verify listing ownership and current draft status
    const listingRes = await fetch(
      `${firestoreBaseUrl}/${collectionName}/${encodeURIComponent(listingId)}`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (listingRes.status === 404) {
      sendJson(res, 404, {
        success: false,
        error: `No existe la publicación ${collectionName}/${listingId} en Firestore.`,
      });
      return;
    }
    if (!listingRes.ok) {
      const errText = await listingRes.text().catch(() => '');
      throw Object.assign(
        new Error(`Error leyendo publicación en Firestore (HTTP ${listingRes.status}): ${errText}`),
        { statusCode: listingRes.status === 403 ? 403 : 502 }
      );
    }

    const listingJson = (await listingRes.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    const listingFields = listingJson.fields || {};
    const ownerUid = parseFirestoreString(listingFields.userId);
    const authorRole = parseFirestoreString(listingFields.authorRole);
    const listingStatus = parseFirestoreString(listingFields.status);
    const businessName = parseFirestoreString(listingFields.businessName).slice(0, 120);
    const listingTitle = (
      section === 'pisos'
        ? parseFirestoreString(listingFields.title) ||
          parseFirestoreString(listingFields.barrio) ||
          'Piso en alquiler'
        : parseFirestoreString(listingFields.name) || 'Local en Guía Estudiantil'
    ).slice(0, 160);

    if (ownerUid !== uid) {
      sendJson(res, 403, {
        success: false,
        error: 'No eres el propietario de esta publicación.',
      });
      return;
    }
    if (authorRole !== 'business') {
      sendJson(res, 400, {
        success: false,
        error: `Solo las cuentas de empresario requieren pago (authorRole=${authorRole}).`,
      });
      return;
    }

    const rawStripeSecret = process.env.STRIPE_SECRET_KEY?.trim() || '';
    const hasValidStripeKey = /^(sk|rk)_(test|live)_[a-zA-Z0-9]+/.test(rawStripeSecret);
    const isProductionEnv = isLivePaymentEnvironment();
    const mode: 'TEST' | 'PRODUCTION' = isProductionEnv ? 'PRODUCTION' : 'TEST';

    if (listingStatus === 'active') {
      sendJson(res, 200, {
        success: true,
        alreadyActive: true,
        mode,
        environment: mode,
        transactionId: `test_${Date.now()}`,
        listingId,
        section,
        status: 'active',
        amountEur: authoritativeAmountEur,
        amountCents: authoritativeCents,
        currency: 'EUR',
        gateway: 'existing',
        gatewayTransactionId: listingId,
      });
      return;
    }

    if (listingStatus !== 'pendiente_pago') {
      sendJson(res, 400, {
        success: false,
        error: `La publicación no está pendiente de pago (estado actual: ${listingStatus}).`,
      });
      return;
    }

    const subtotalEur =
      authoritativeCents === 0 ? 0 : roundEur(Math.round(authoritativeCents / 1.21) / 100);
    const taxAmountEur =
      authoritativeCents === 0 ? 0 : roundEur(authoritativeAmountEur - subtotalEur);
    const requestedMethod: 'google_pay' | 'card_fallback' | 'free_tariff' =
      authoritativeCents === 0
        ? 'free_tariff'
        : body.paymentMethod === 'card_fallback'
          ? 'card_fallback'
          : 'google_pay';

    const rawGooglePayToken = extractRawGooglePayToken(body.paymentData);
    const stripeTokenId = extractStripeTokenFromGooglePay(body.paymentData);
    const tokenDigest = crypto
      .createHash('sha256')
      .update(
        rawGooglePayToken || `${mode}:${uid}:${listingId}:${authoritativeCents}:${Date.now()}`
      )
      .digest('hex');

    let gateway = 'google-pay-test';
    let gatewayTransactionId = `gptest_${authoritativeCents}_${crypto
      .randomUUID()
      .replace(/-/g, '')
      .slice(0, 12)}`;

    if (authoritativeCents === 0) {
      gateway = 'zero-fee-tariff';
      gatewayTransactionId = `free_${Date.now()}`;
    } else if (mode === 'PRODUCTION') {
      if (!hasValidStripeKey) {
        sendJson(res, 503, {
          success: false,
          error: 'Falta STRIPE_SECRET_KEY en el servidor para pagos en producción.',
        });
        return;
      }
      if (!stripeTokenId) {
        sendJson(res, 400, {
          success: false,
          error: 'El token de Google Pay en producción debe incluir un token Stripe válido (tok_...).',
        });
        return;
      }
      const { default: Stripe } = await import('stripe');
      const stripe = new Stripe(rawStripeSecret, {
        appInfo: { name: 'UniLife Algeciras', url: 'https://unilife-rosy.vercel.app' },
      });
      const pi = await stripe.paymentIntents.create(
        {
          amount: authoritativeCents,
          currency: 'eur',
          confirm: true,
          automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
          payment_method_data: {
            type: 'card',
            card: { token: stripeTokenId },
          } as Stripe.PaymentIntentCreateParams.PaymentMethodData,
          description: `UniLife Algeciras - Publicación en ${section} (${listingId}) · IVA incluido`,
          metadata: { uid, section, listingId, environment: 'PRODUCTION' },
        },
        { idempotencyKey: `unilife_gpay_${uid}_${listingId}_${tokenDigest.slice(0, 24)}` }
      );
      if (pi.status !== 'succeeded' || pi.amount !== authoritativeCents) {
        sendJson(res, 402, {
          success: false,
          error: `Pago rechazado por Stripe (estado: ${pi.status}).`,
        });
        return;
      }
      gateway = 'stripe';
      gatewayTransactionId = pi.id;
    }

    const transactionId = `${mode === 'TEST' ? 'test' : 'tx'}_${Date.now()}`;
    const docPrefix = `projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
    const txPath = `${docPrefix}/paymentTransactions/${transactionId}`;
    const listingPath = `${docPrefix}/${collectionName}/${listingId}`;

    const txFields: Record<string, Record<string, unknown>> = {
      id: { stringValue: transactionId },
      userId: { stringValue: uid },
      section: { stringValue: section },
      listingId: { stringValue: listingId },
      listingTitle: { stringValue: listingTitle },
      amountEur: toFirestoreNumber(authoritativeAmountEur),
      subtotalEur: toFirestoreNumber(subtotalEur),
      taxAmountEur: toFirestoreNumber(taxAmountEur),
      taxBehavior: { stringValue: 'inclusive' },
      taxRatePercent: toFirestoreNumber(authoritativeCents === 0 ? 0 : 21),
      taxCountry: { stringValue: 'ES' },
      currency: { stringValue: 'EUR' },
      paymentStatus: { stringValue: 'succeeded' },
      paymentMethod: { stringValue: requestedMethod },
      environment: { stringValue: mode },
      gateway: { stringValue: gateway },
      gatewayTransactionId: { stringValue: gatewayTransactionId },
      tokenDigest: { stringValue: tokenDigest },
    };
    if (businessName) {
      txFields.businessName = { stringValue: businessName };
    }

    const adminDb = getAdminFirestore();
    if (adminDb) {
      const txRef = adminDb.collection('paymentTransactions').doc(transactionId);
      const listingRef = adminDb.collection(collectionName).doc(listingId);
      const notifId = `mn-paid-${section}-${listingId}-${Date.now()}`.slice(0, 120);
      const notifRef = adminDb.collection('moderatorNotifications').doc(notifId);
      const sectionLabel = section === 'pisos' ? 'Pisos' : 'Guía Estudiantil';

      const adminTxDoc: Record<string, unknown> = {
        id: transactionId,
        userId: uid,
        section,
        listingId,
        listingTitle,
        amountEur: authoritativeAmountEur,
        subtotalEur,
        taxAmountEur,
        taxBehavior: 'inclusive',
        taxRatePercent: authoritativeCents === 0 ? 0 : 21,
        taxCountry: 'ES',
        currency: 'EUR',
        paymentStatus: 'succeeded',
        paymentMethod: requestedMethod,
        environment: mode,
        gateway,
        gatewayTransactionId,
        tokenDigest,
        createdAt: FieldValue.serverTimestamp(),
      };
      if (businessName) {
        adminTxDoc.businessName = businessName;
      }

      const notifDoc = buildAdminModeratorNotificationDoc({
        notificationId: notifId,
        type: 'publication_paid',
        section,
        targetId: listingId,
        targetTitle: listingTitle,
        actorUid: uid,
        businessName,
        amountEur: authoritativeAmountEur,
        targetStatus: 'active',
        message: `${businessName || 'Un empresario'} ha pagado ${authoritativeAmountEur.toFixed(2)} € y publicado «${listingTitle}» en ${sectionLabel}.`,
      });

      await adminDb.runTransaction(async (tx) => {
        const listingSnap = await tx.get(listingRef);
        if (!listingSnap.exists) {
          throw Object.assign(new Error('El anuncio borrador no existe.'), { statusCode: 404 });
        }
        const data = listingSnap.data() || {};
        if (data.userId !== uid) {
          throw Object.assign(new Error('No eres el propietario de este anuncio.'), { statusCode: 403 });
        }
        if (data.authorRole !== 'business') {
          throw Object.assign(new Error('Solo cuentas de empresario requieren pago.'), { statusCode: 403 });
        }
        if (data.status === 'active') return;
        if (data.status !== 'pendiente_pago') {
          throw Object.assign(new Error('La publicación no está pendiente de pago.'), { statusCode: 400 });
        }
        tx.set(txRef, adminTxDoc);
        tx.update(listingRef, {
          status: 'active',
          paymentTransactionId: transactionId,
          paidAmountEur: authoritativeAmountEur,
          paidAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(notifRef, notifDoc);
      });
    } else {
      const commitRes = await fetch(`${firestoreBaseUrl}:commit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              currentDocument: { exists: false },
              update: { name: txPath, fields: txFields },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            },
            {
              currentDocument: { exists: true },
              update: {
                name: listingPath,
                fields: {
                  status: { stringValue: 'active' },
                  paymentTransactionId: { stringValue: transactionId },
                  paidAmountEur: toFirestoreNumber(authoritativeAmountEur),
                },
              },
              updateMask: {
                fieldPaths: ['status', 'paymentTransactionId', 'paidAmountEur'],
              },
              updateTransforms: [
                { fieldPath: 'paidAt', setToServerValue: 'REQUEST_TIME' },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          ],
        }),
      });

      if (!commitRes.ok) {
        const commitErrText = await commitRes.text().catch(() => '');
        throw Object.assign(
          new Error(`Firestore :commit falló (HTTP ${commitRes.status}, admin=${getAdminStatusDiag()}): ${commitErrText}`),
          { statusCode: commitRes.status === 403 ? 403 : 500 }
        );
      }
    }

    sendJson(res, 200, {
      success: true,
      mode,
      environment: mode,
      transactionId,
      listingId,
      section,
      status: 'active',
      amountEur: authoritativeAmountEur,
      amountCents: authoritativeCents,
      subtotalEur,
      taxAmountEur,
      taxRatePercent: authoritativeCents === 0 ? 0 : 21,
      taxCountry: 'ES',
      currency: 'EUR',
      gateway,
      gatewayTransactionId,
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
    console.error('[/api/payments/google-pay] Error:', errObj.message);
    sendJson(res, statusCode, {
      success: false,
      error:
        statusCode >= 500
          ? 'Error interno procesando el pago. Inténtalo de nuevo.'
          : errObj.message || 'Error procesando el pago.',
    });
  }
}
