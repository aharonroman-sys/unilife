import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const firebaseAdminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(firebaseAdminApp);

const FIRESTORE_DATABASE_ID =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId.trim()
    ? firebaseConfig.firestoreDatabaseId.trim()
    : '(default)';

const DEFAULT_PUBLICATION_FEES = {
  precio_publicacion_pisos: 9.99,
  precio_publicacion_guia: 14.99,
};

function getGooglePayEnvironment(): 'TEST' | 'PRODUCTION' {
  return process.env.GOOGLE_PAY_ENVIRONMENT === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';
}

function getFirestoreBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents`;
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

function roundEur(value: number): number {
  return Math.round(Math.max(0, Math.min(9999, value)) * 100) / 100;
}

async function fetchAuthoritativePublicationFees(
  idToken?: string
): Promise<{ precio_publicacion_pisos: number; precio_publicacion_guia: number }> {
  const url = `${getFirestoreBaseUrl()}/appSettings/publicationFees`;
  try {
    const res = await fetch(url, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
    });
    if (res.status === 404) {
      return { ...DEFAULT_PUBLICATION_FEES };
    }
    if (!res.ok) {
      throw new Error(`Firestore settings HTTP ${res.status}`);
    }
    const docData = (await res.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    const fields = docData.fields || {};
    const pisos = parseFirestoreNumber(fields.precio_publicacion_pisos);
    const guia = parseFirestoreNumber(fields.precio_publicacion_guia);
    return {
      precio_publicacion_pisos:
        pisos !== null ? roundEur(pisos) : DEFAULT_PUBLICATION_FEES.precio_publicacion_pisos,
      precio_publicacion_guia:
        guia !== null ? roundEur(guia) : DEFAULT_PUBLICATION_FEES.precio_publicacion_guia,
    };
  } catch (err) {
    console.error('Error fetching authoritative publication fees:', err);
    throw err;
  }
}

async function fetchListingDocument(
  collectionName: 'housing' | 'spots',
  listingId: string,
  idToken: string
): Promise<{
  userId: string;
  authorRole: string;
  status: string;
  title: string;
  businessName: string;
}> {
  const url = `${getFirestoreBaseUrl()}/${collectionName}/${encodeURIComponent(listingId)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404) {
    throw Object.assign(new Error('LISTING_NOT_FOUND'), { statusCode: 404 });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`LISTING_READ_ERROR_${res.status}`), {
      statusCode: res.status === 403 ? 403 : 502,
    });
  }
  const docData = (await res.json()) as {
    fields?: Record<string, Record<string, unknown>>;
  };
  const fields = docData.fields || {};
  const fallbackTitle =
    collectionName === 'housing'
      ? parseFirestoreString(fields.title) || parseFirestoreString(fields.barrio) || 'Piso en alquiler'
      : parseFirestoreString(fields.name) || 'Local en Guía Estudiantil';
  return {
    userId: parseFirestoreString(fields.userId),
    authorRole: parseFirestoreString(fields.authorRole),
    status: parseFirestoreString(fields.status),
    title: fallbackTitle.slice(0, 160),
    businessName: parseFirestoreString(fields.businessName).slice(0, 120),
  };
}

function extractStripeTokenFromGooglePay(paymentData: unknown): string | null {
  if (!paymentData || typeof paymentData !== 'object') return null;
  const methodData = (paymentData as Record<string, unknown>).paymentMethodData;
  if (!methodData || typeof methodData !== 'object') return null;
  const tokenizationData = (methodData as Record<string, unknown>).tokenizationData;
  if (!tokenizationData || typeof tokenizationData !== 'object') return null;
  const rawToken = (tokenizationData as Record<string, unknown>).token;
  if (typeof rawToken !== 'string' || !rawToken.trim()) return null;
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

function extractRawGooglePayToken(paymentData: unknown): string | null {
  if (!paymentData || typeof paymentData !== 'object') return null;
  const methodData = (paymentData as Record<string, unknown>).paymentMethodData;
  if (!methodData || typeof methodData !== 'object') return null;
  const tokenizationData = (methodData as Record<string, unknown>).tokenizationData;
  if (!tokenizationData || typeof tokenizationData !== 'object') return null;
  const rawToken = (tokenizationData as Record<string, unknown>).token;
  return typeof rawToken === 'string' && rawToken.trim().length > 0 ? rawToken : null;
}

async function chargeWithStripePaymentIntent(params: {
  stripeSecretKey: string;
  amountCents: number;
  stripeTokenId: string;
  description: string;
  metadata: Record<string, string>;
}): Promise<{ gatewayTransactionId: string }> {
  const body = new URLSearchParams();
  body.set('amount', String(params.amountCents));
  body.set('currency', 'eur');
  body.set('confirm', 'true');
  body.set('automatic_payment_methods[enabled]', 'true');
  body.set('automatic_payment_methods[allow_redirects]', 'never');
  body.set('payment_method_data[type]', 'card');
  body.set('payment_method_data[card][token]', params.stripeTokenId);
  body.set('description', params.description);
  for (const [k, v] of Object.entries(params.metadata)) {
    body.set(`metadata[${k}]`, v);
  }

  const res = await fetch('https://api.stripe.com/v1/payment_intents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.stripeSecretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  const json = (await res.json()) as {
    id?: string;
    status?: string;
    amount?: number;
    error?: { message?: string };
  };

  if (!res.ok || json.status !== 'succeeded' || json.amount !== params.amountCents || !json.id) {
    throw Object.assign(
      new Error(json.error?.message || 'El proveedor de pagos rechazó el cargo.'),
      { statusCode: 402 }
    );
  }

  return { gatewayTransactionId: json.id };
}

function toFirestoreNumber(value: number): { integerValue: string } | { doubleValue: number } {
  return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
}

async function commitPaidListingTransaction(params: {
  idToken: string;
  collectionName: 'housing' | 'spots';
  listingId: string;
  listingTitle: string;
  section: 'pisos' | 'guia';
  uid: string;
  businessName: string;
  amountEur: number;
  transactionId: string;
  paymentMethod: 'google_pay' | 'card_fallback' | 'free_tariff';
  environment: 'TEST' | 'PRODUCTION';
  gateway: string;
  gatewayTransactionId: string;
  tokenDigest: string;
}): Promise<void> {
  const docPrefix = `projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents`;
  const listingPath = `${docPrefix}/${params.collectionName}/${params.listingId}`;
  const txPath = `${docPrefix}/paymentTransactions/${params.transactionId}`;

  const txFields: Record<string, Record<string, unknown>> = {
    id: { stringValue: params.transactionId },
    userId: { stringValue: params.uid },
    section: { stringValue: params.section },
    listingId: { stringValue: params.listingId },
    listingTitle: { stringValue: params.listingTitle },
    amountEur: toFirestoreNumber(params.amountEur),
    currency: { stringValue: 'EUR' },
    paymentStatus: { stringValue: 'succeeded' },
    paymentMethod: { stringValue: params.paymentMethod },
    environment: { stringValue: params.environment },
    gateway: { stringValue: params.gateway },
    gatewayTransactionId: { stringValue: params.gatewayTransactionId },
    tokenDigest: { stringValue: params.tokenDigest },
  };
  if (params.businessName) {
    txFields.businessName = { stringValue: params.businessName };
  }

  const commitBody = {
    writes: [
      {
        currentDocument: { exists: false },
        update: {
          name: txPath,
          fields: txFields,
        },
        updateTransforms: [
          {
            fieldPath: 'createdAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
      {
        currentDocument: { exists: true },
        update: {
          name: listingPath,
          fields: {
            status: { stringValue: 'active' },
            paymentTransactionId: { stringValue: params.transactionId },
            paidAmountEur: toFirestoreNumber(params.amountEur),
          },
        },
        updateMask: {
          fieldPaths: ['status', 'paymentTransactionId', 'paidAmountEur'],
        },
        updateTransforms: [
          {
            fieldPath: 'paidAt',
            setToServerValue: 'REQUEST_TIME',
          },
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };

  const commitUrl = `${getFirestoreBaseUrl()}:commit`;
  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commitBody),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error('Firestore atomic payment commit failed:', res.status, errText);
    throw Object.assign(new Error('No se pudo activar la publicación tras validar el pago.'), {
      statusCode: 500,
    });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/payments/config', async (_req: Request, res: Response) => {
    try {
      const fees = await fetchAuthoritativePublicationFees();
      res.json({
        environment: getGooglePayEnvironment(),
        currency: 'EUR',
        countryCode: 'ES',
        gateway: process.env.VITE_GOOGLE_PAY_GATEWAY || 'stripe',
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
        fees,
      });
    } catch {
      res.status(503).json({
        error: 'No se pudo consultar la configuración de tarifas en la base de datos.',
      });
    }
  });

  app.post('/api/payments/google-pay', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Falta el token de autenticación Firebase.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(idToken);
      const uid = decoded.uid;

      const body = req.body as {
        section?: unknown;
        listingId?: unknown;
        paymentMethod?: unknown;
        paymentData?: unknown;
        fallbackCardLast4?: unknown;
      };

      if (body.section !== 'pisos' && body.section !== 'guia') {
        res.status(400).json({ error: 'Sección de publicación inválida.' });
        return;
      }
      if (
        typeof body.listingId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(body.listingId)
      ) {
        res.status(400).json({ error: 'Identificador de publicación inválido.' });
        return;
      }

      const section = body.section;
      const listingId = body.listingId;
      const collectionName = section === 'pisos' ? 'housing' : 'spots';

      // 1. Server-side authoritative tariff lookup (never trust client price)
      const fees = await fetchAuthoritativePublicationFees(idToken);
      const authoritativeAmountEur =
        section === 'pisos' ? fees.precio_publicacion_pisos : fees.precio_publicacion_guia;
      const amountCents = Math.round(authoritativeAmountEur * 100);

      // 2. Verify listing ownership, role, and pendiente_pago state
      const listing = await fetchListingDocument(collectionName, listingId, idToken);
      if (listing.userId !== uid) {
        res.status(403).json({ error: 'No eres el propietario de esta publicación.' });
        return;
      }
      if (listing.authorRole !== 'business') {
        res.status(400).json({ error: 'Solo las cuentas de empresario requieren pago.' });
        return;
      }
      if (listing.status === 'active') {
        res.status(409).json({ error: 'Esta publicación ya está activa y pagada.' });
        return;
      }
      if (listing.status !== 'pendiente_pago') {
        res.status(400).json({ error: 'La publicación no está en estado pendiente de pago.' });
        return;
      }

      const env = getGooglePayEnvironment();
      const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
      const rawGooglePayToken = extractRawGooglePayToken(body.paymentData);
      const requestedMethod =
        body.paymentMethod === 'card_fallback' ? 'card_fallback' : 'google_pay';

      let effectivePaymentMethod: 'google_pay' | 'card_fallback' | 'free_tariff' = requestedMethod;
      let gateway = 'google-pay-test-sandbox';
      let gatewayTransactionId = `gptest_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      let tokenDigest = crypto
        .createHash('sha256')
        .update(rawGooglePayToken || `${uid}:${listingId}:${Date.now()}`)
        .digest('hex');

      if (amountCents === 0) {
        effectivePaymentMethod = 'free_tariff';
        gateway = 'zero-fee-tariff';
        gatewayTransactionId = `free_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      } else if (requestedMethod === 'google_pay') {
        if (!rawGooglePayToken) {
          res.status(400).json({
            error: 'No se recibió un token de pago válido desde Google Pay / Google Wallet.',
          });
          return;
        }
        tokenDigest = crypto.createHash('sha256').update(rawGooglePayToken).digest('hex');

        if (stripeSecretKey) {
          const stripeTokenId = extractStripeTokenFromGooglePay(body.paymentData);
          if (!stripeTokenId) {
            res.status(400).json({
              error:
                'El token de Google Pay no contiene un token Stripe válido (tok_...). Verifica la configuración de gateway.',
            });
            return;
          }
          const chargeResult = await chargeWithStripePaymentIntent({
            stripeSecretKey,
            amountCents,
            stripeTokenId,
            description: `UniLife Algeciras - Publicación en ${section === 'pisos' ? 'Pisos' : 'Guía'} (${listingId})`,
            metadata: {
              uid,
              section,
              listingId,
              environment: env,
            },
          });
          gateway = 'stripe';
          gatewayTransactionId = chargeResult.gatewayTransactionId;
        } else if (env === 'PRODUCTION') {
          res.status(503).json({
            error:
              'Pasarela de cobro en producción pendiente de configurar (STRIPE_SECRET_KEY en el servidor).',
          });
          return;
        }
      } else {
        // Fallback card flow when browser/device does not support Google Pay
        if (env === 'PRODUCTION') {
          res.status(400).json({
            error:
              'En modo producción utiliza un navegador o dispositivo compatible con Google Pay / Google Wallet.',
          });
          return;
        }
        const cleanLast4 =
          typeof body.fallbackCardLast4 === 'string' ? body.fallbackCardLast4.replace(/\D/g, '') : '';
        if (cleanLast4.length !== 4) {
          res.status(400).json({ error: 'Introduce los datos de tarjeta válidos para continuar.' });
          return;
        }
        gateway = 'card-fallback-test-sandbox';
        gatewayTransactionId = `cardtest_${cleanLast4}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      }

      const transactionId = `tx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      await commitPaidListingTransaction({
        idToken,
        collectionName,
        listingId,
        listingTitle: listing.title,
        section,
        uid,
        businessName: listing.businessName,
        amountEur: authoritativeAmountEur,
        transactionId,
        paymentMethod: effectivePaymentMethod,
        environment: env,
        gateway,
        gatewayTransactionId,
        tokenDigest,
      });

      res.json({
        success: true,
        transactionId,
        listingId,
        section,
        status: 'active',
        amountEur: authoritativeAmountEur,
        currency: 'EUR',
        environment: env,
        gateway,
        gatewayTransactionId,
      });
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' &&
        err !== null &&
        'statusCode' in err &&
        typeof (err as { statusCode?: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        err instanceof Error ? err.message : 'Error interno procesando el pago con Google Pay.';
      res.status(statusCode).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/.well-known/') || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`UniLife Algeciras server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
