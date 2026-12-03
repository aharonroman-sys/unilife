import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import Stripe from 'stripe';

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

const DEFAULT_TAX_CODE = process.env.STRIPE_TAX_CODE_LISTING?.trim() || 'txcd_10701000';
const DEFAULT_TAX_BEHAVIOR: 'inclusive' = 'inclusive';
const DEFAULT_SPAIN_VAT_RATE = 21;

const processedWebhookEventIds = new Set<string>();
const webhookVerifiedIntents = new Map<
  string,
  { status: string; amountReceived: number; currency: string; updatedAt: number }
>();

let cachedStripeKey = '';
let cachedStripeClient: Stripe | null = null;

function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!secretKey) return null;
  if (cachedStripeClient && cachedStripeKey === secretKey) {
    return cachedStripeClient;
  }
  cachedStripeKey = secretKey;
  cachedStripeClient = new Stripe(secretKey, {
    appInfo: {
      name: 'UniLife Algeciras',
      url: 'https://unilife-rosy.vercel.app',
    },
  });
  return cachedStripeClient;
}

function getGooglePayEnvironment(): 'TEST' | 'PRODUCTION' {
  if (process.env.GOOGLE_PAY_ENVIRONMENT === 'PRODUCTION') {
    return 'PRODUCTION';
  }
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (secretKey.startsWith('sk_live_')) {
    return 'PRODUCTION';
  }
  return 'TEST';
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

function centsToEur(cents: number): number {
  return Math.round(cents) / 100;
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

interface BillingDetailsInput {
  country: string;
  postalCode?: string;
  city?: string;
  line1?: string;
  taxId?: string;
}

function sanitizeBillingDetails(raw: unknown): BillingDetailsInput {
  if (!raw || typeof raw !== 'object') {
    return { country: 'ES', postalCode: '11201', city: 'Algeciras' };
  }
  const obj = raw as Record<string, unknown>;
  const rawCountry =
    typeof obj.country === 'string' ? obj.country.trim().toUpperCase() : 'ES';
  const country = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'ES';
  const postalCode =
    typeof obj.postalCode === 'string' ? obj.postalCode.trim().slice(0, 16) : '';
  const city = typeof obj.city === 'string' ? obj.city.trim().slice(0, 80) : '';
  const line1 = typeof obj.line1 === 'string' ? obj.line1.trim().slice(0, 120) : '';
  const taxId =
    typeof obj.taxId === 'string'
      ? obj.taxId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24)
      : '';

  return {
    country,
    postalCode: postalCode || (country === 'ES' ? '11201' : undefined),
    city: city || (country === 'ES' ? 'Algeciras' : undefined),
    line1: line1 || undefined,
    taxId: taxId || undefined,
  };
}

function resolveStripeTaxIdParam(
  country: string,
  taxId?: string
): Stripe.Tax.CalculationCreateParams.CustomerDetails.TaxId | undefined {
  if (!taxId) return undefined;
  if (/^[A-Z]{2}[A-Z0-9]{7,13}$/.test(taxId)) {
    return { type: 'eu_vat', value: taxId };
  }
  if (country === 'ES' && /^[A-Z0-9]{8,9}$/.test(taxId)) {
    return { type: 'es_cif', value: taxId };
  }
  return undefined;
}

interface TaxBreakdownResult {
  amountEur: number;
  subtotalEur: number;
  taxAmountEur: number;
  taxRatePercent: number;
  taxBehavior: 'inclusive';
  taxCountry: string;
  stripeCalculationId: string | null;
  taxSource: 'stripe_tax' | 'es_iva_inclusive' | 'zero_fee';
}

function buildFallbackInclusiveBreakdown(
  amountCents: number,
  country: string
): TaxBreakdownResult {
  if (amountCents <= 0) {
    return {
      amountEur: 0,
      subtotalEur: 0,
      taxAmountEur: 0,
      taxRatePercent: 0,
      taxBehavior: 'inclusive',
      taxCountry: country || 'ES',
      stripeCalculationId: null,
      taxSource: 'zero_fee',
    };
  }
  const subtotalCents = Math.round(amountCents / (1 + DEFAULT_SPAIN_VAT_RATE / 100));
  const taxCents = Math.max(0, amountCents - subtotalCents);
  return {
    amountEur: centsToEur(amountCents),
    subtotalEur: centsToEur(subtotalCents),
    taxAmountEur: centsToEur(taxCents),
    taxRatePercent: DEFAULT_SPAIN_VAT_RATE,
    taxBehavior: 'inclusive',
    taxCountry: country || 'ES',
    stripeCalculationId: null,
    taxSource: 'es_iva_inclusive',
  };
}

async function computePublicationTaxBreakdown(params: {
  stripe: Stripe | null;
  amountCents: number;
  section: 'pisos' | 'guia';
  billing: BillingDetailsInput;
}): Promise<TaxBreakdownResult> {
  const { stripe, amountCents, section, billing } = params;
  if (amountCents <= 0) {
    return buildFallbackInclusiveBreakdown(0, billing.country);
  }
  if (!stripe) {
    return buildFallbackInclusiveBreakdown(amountCents, billing.country);
  }

  const stripeTaxId = resolveStripeTaxIdParam(billing.country, billing.taxId);

  try {
    const address: Stripe.Tax.CalculationCreateParams.CustomerDetails.Address = {
      country: billing.country,
      ...(billing.postalCode ? { postal_code: billing.postalCode } : {}),
      ...(billing.city ? { city: billing.city } : {}),
      ...(billing.line1 ? { line1: billing.line1 } : {}),
    };

    const calculation = await stripe.tax.calculations.create({
      currency: 'eur',
      line_items: [
        {
          amount: amountCents,
          reference: `unilife_${section}_listing`,
          tax_behavior: DEFAULT_TAX_BEHAVIOR,
          tax_code: DEFAULT_TAX_CODE,
        },
      ],
      customer_details: {
        address,
        address_source: 'billing',
        ...(stripeTaxId ? { tax_ids: [stripeTaxId] } : {}),
      },
      expand: ['line_items'],
    });

    // Authoritative gross amount remains the moderator's IVA-inclusive tariff
    // to keep Firestore rule guarantees invariant across Spain/EU billing entries.
    const totalCents =
      calculation.amount_total === amountCents ? calculation.amount_total : amountCents;
    const taxCents =
      calculation.amount_total === amountCents
        ? calculation.tax_amount_inclusive
        : Math.max(0, totalCents - Math.round(totalCents / (1 + DEFAULT_SPAIN_VAT_RATE / 100)));
    const subtotalCents = Math.max(0, totalCents - taxCents);
    const rateRaw = calculation.tax_breakdown?.[0]?.tax_rate_details?.percentage_decimal;
    const rateParsed = rateRaw ? Number(rateRaw) : DEFAULT_SPAIN_VAT_RATE;

    return {
      amountEur: centsToEur(totalCents),
      subtotalEur: centsToEur(subtotalCents),
      taxAmountEur: centsToEur(taxCents),
      taxRatePercent: Number.isFinite(rateParsed) ? rateParsed : DEFAULT_SPAIN_VAT_RATE,
      taxBehavior: 'inclusive',
      taxCountry: calculation.customer_details?.address?.country || billing.country,
      stripeCalculationId: calculation.amount_total === amountCents ? calculation.id : null,
      taxSource: 'stripe_tax',
    };
  } catch (err: unknown) {
    const stripeErr = err as { code?: string; message?: string; type?: string };
    const msg = (stripeErr?.message || '').toLowerCase();
    // If Stripe Tax is not yet activated in the user's Stripe Dashboard, keep checkout operational
    // using the exact Spanish 21% IVA-inclusive breakdown instead of blocking listings.
    if (
      msg.includes('stripe tax') ||
      msg.includes('registration') ||
      msg.includes('tax calculation') ||
      msg.includes('customer_tax_location_invalid') ||
      stripeErr?.code === 'stripe_tax_inactive'
    ) {
      return buildFallbackInclusiveBreakdown(amountCents, billing.country);
    }
    throw err;
  }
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
  subtotalEur?: number;
  taxAmountEur?: number;
  taxBehavior?: 'inclusive' | 'exclusive';
  taxRatePercent?: number;
  taxCountry?: string;
  stripeCalculationId?: string | null;
  transactionId: string;
  paymentMethod: 'google_pay' | 'stripe_element' | 'card_fallback' | 'free_tariff';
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
  if (typeof params.subtotalEur === 'number') {
    txFields.subtotalEur = toFirestoreNumber(roundEur(params.subtotalEur));
  }
  if (typeof params.taxAmountEur === 'number') {
    txFields.taxAmountEur = toFirestoreNumber(roundEur(params.taxAmountEur));
  }
  if (params.taxBehavior) {
    txFields.taxBehavior = { stringValue: params.taxBehavior };
  }
  if (typeof params.taxRatePercent === 'number') {
    txFields.taxRatePercent = toFirestoreNumber(Math.round(params.taxRatePercent * 100) / 100);
  }
  if (params.taxCountry) {
    txFields.taxCountry = { stringValue: params.taxCountry.slice(0, 8) };
  }
  if (params.stripeCalculationId) {
    txFields.stripeCalculationId = { stringValue: params.stripeCalculationId.slice(0, 128) };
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

async function verifyAuthenticatedBusinessListing(params: {
  req: Request;
  sectionRaw: unknown;
  listingIdRaw: unknown;
}): Promise<{
  uid: string;
  idToken: string;
  section: 'pisos' | 'guia';
  listingId: string;
  collectionName: 'housing' | 'spots';
  listing: {
    userId: string;
    authorRole: string;
    status: string;
    title: string;
    businessName: string;
  };
  authoritativeAmountEur: number;
  amountCents: number;
}> {
  const authHeader = params.req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    throw Object.assign(new Error('Falta el token de autenticación Firebase.'), { statusCode: 401 });
  }

  const decoded = await adminAuth.verifyIdToken(idToken);
  const uid = decoded.uid;

  if (params.sectionRaw !== 'pisos' && params.sectionRaw !== 'guia') {
    throw Object.assign(new Error('Sección de publicación inválida.'), { statusCode: 400 });
  }
  if (
    typeof params.listingIdRaw !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(params.listingIdRaw)
  ) {
    throw Object.assign(new Error('Identificador de publicación inválido.'), { statusCode: 400 });
  }

  const section = params.sectionRaw;
  const listingId = params.listingIdRaw;
  const collectionName = section === 'pisos' ? 'housing' : 'spots';

  const fees = await fetchAuthoritativePublicationFees(idToken);
  const authoritativeAmountEur =
    section === 'pisos' ? fees.precio_publicacion_pisos : fees.precio_publicacion_guia;
  const amountCents = Math.round(authoritativeAmountEur * 100);

  const listing = await fetchListingDocument(collectionName, listingId, idToken);
  if (listing.userId !== uid) {
    throw Object.assign(new Error('No eres el propietario de esta publicación.'), { statusCode: 403 });
  }
  if (listing.authorRole !== 'business') {
    throw Object.assign(new Error('Solo las cuentas de empresario requieren pago.'), {
      statusCode: 400,
    });
  }

  return {
    uid,
    idToken,
    section,
    listingId,
    collectionName,
    listing,
    authoritativeAmountEur,
    amountCents,
  };
}

async function startServer() {
  const app = express();

  // Stripe Webhook MUST receive raw Buffer body before express.json() parses requests
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
      const signature = req.headers['stripe-signature'];

      if (!stripe || !webhookSecret) {
        res.status(503).json({
          error: 'Stripe Webhook no configurado (faltan STRIPE_SECRET_KEY o STRIPE_WEBHOOK_SECRET).',
        });
        return;
      }
      if (typeof signature !== 'string' || !Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Firma de webhook ausente o cuerpo inválido.' });
        return;
      }

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Firma inválida';
        res.status(400).json({ error: `Webhook signature verification failed: ${msg}` });
        return;
      }

      if (processedWebhookEventIds.has(event.id)) {
        res.json({ received: true, duplicate: true });
        return;
      }

      if (processedWebhookEventIds.size >= 1000) {
        const oldest = processedWebhookEventIds.values().next().value;
        if (oldest) processedWebhookEventIds.delete(oldest);
      }
      processedWebhookEventIds.add(event.id);

      if (
        event.type === 'payment_intent.succeeded' ||
        event.type === 'payment_intent.payment_failed'
      ) {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (webhookVerifiedIntents.size >= 1000) {
          const oldestPi = webhookVerifiedIntents.keys().next().value;
          if (oldestPi) webhookVerifiedIntents.delete(oldestPi);
        }
        webhookVerifiedIntents.set(pi.id, {
          status: pi.status,
          amountReceived: pi.amount_received,
          currency: pi.currency,
          updatedAt: Date.now(),
        });
      }

      res.json({ received: true });
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/payments/config', async (_req: Request, res: Response) => {
    try {
      const fees = await fetchAuthoritativePublicationFees();
      const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
      const stripePublishableConfigured = Boolean(
        process.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim()
      );
      res.json({
        environment: getGooglePayEnvironment(),
        currency: 'EUR',
        countryCode: 'ES',
        gateway: process.env.VITE_GOOGLE_PAY_GATEWAY || 'stripe',
        stripeConfigured,
        stripePublishableConfigured,
        stripeElementsReady: stripeConfigured && stripePublishableConfigured,
        taxBehavior: DEFAULT_TAX_BEHAVIOR,
        taxCode: DEFAULT_TAX_CODE,
        fees,
      });
    } catch {
      res.status(503).json({
        error: 'No se pudo consultar la configuración de tarifas en la base de datos.',
      });
    }
  });

  app.post('/api/payments/stripe/tax-preview', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Falta el token de autenticación Firebase.' });
        return;
      }
      await adminAuth.verifyIdToken(idToken);

      const body = req.body as {
        section?: unknown;
        billingDetails?: unknown;
      };
      if (body.section !== 'pisos' && body.section !== 'guia') {
        res.status(400).json({ error: 'Sección de publicación inválida.' });
        return;
      }

      const fees = await fetchAuthoritativePublicationFees(idToken);
      const authoritativeAmountEur =
        body.section === 'pisos' ? fees.precio_publicacion_pisos : fees.precio_publicacion_guia;
      const amountCents = Math.round(authoritativeAmountEur * 100);
      const billing = sanitizeBillingDetails(body.billingDetails);
      const stripe = getStripeClient();

      const breakdown = await computePublicationTaxBreakdown({
        stripe,
        amountCents,
        section: body.section,
        billing,
      });

      res.json({
        currency: 'EUR',
        ...breakdown,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'No se pudo calcular el desglose fiscal de IVA.';
      res.status(400).json({ error: message });
    }
  });

  app.post(
    '/api/payments/stripe/create-payment-intent',
    async (req: Request, res: Response) => {
      try {
        const stripe = getStripeClient();
        if (!stripe) {
          res.status(503).json({
            error:
              'Stripe no está configurado en el servidor (falta STRIPE_SECRET_KEY en Settings → Secrets).',
          });
          return;
        }

        const body = req.body as {
          section?: unknown;
          listingId?: unknown;
          billingDetails?: unknown;
          attemptId?: unknown;
        };

        const ctx = await verifyAuthenticatedBusinessListing({
          req,
          sectionRaw: body.section,
          listingIdRaw: body.listingId,
        });

        if (ctx.listing.status === 'active') {
          res.status(409).json({ error: 'Esta publicación ya está activa y pagada.' });
          return;
        }
        if (ctx.listing.status !== 'pendiente_pago') {
          res.status(400).json({ error: 'La publicación no está en estado pendiente de pago.' });
          return;
        }

        const billing = sanitizeBillingDetails(body.billingDetails);

        if (ctx.amountCents === 0) {
          res.json({
            freeTariff: true,
            amountEur: 0,
            subtotalEur: 0,
            taxAmountEur: 0,
            taxRatePercent: 0,
            taxBehavior: 'inclusive',
            taxCountry: billing.country,
            taxSource: 'zero_fee',
          });
          return;
        }

        const breakdown = await computePublicationTaxBreakdown({
          stripe,
          amountCents: ctx.amountCents,
          section: ctx.section,
          billing,
        });

        const cleanAttempt =
          typeof body.attemptId === 'string'
            ? body.attemptId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
            : '';
        const idempotencyKey = cleanAttempt
          ? `unilife_pi_${ctx.uid}_${ctx.listingId}_${ctx.amountCents}_${cleanAttempt}`
          : undefined;

        const paymentIntentParams: Stripe.PaymentIntentCreateParams = {
          amount: Math.round(breakdown.amountEur * 100),
          currency: 'eur',
          automatic_payment_methods: { enabled: true },
          description: `UniLife Algeciras - Publicación en ${
            ctx.section === 'pisos' ? 'Pisos' : 'Guía'
          } (${ctx.listingId}) · IVA incluido`,
          metadata: {
            uid: ctx.uid,
            section: ctx.section,
            listingId: ctx.listingId,
            environment: getGooglePayEnvironment(),
            taxBehavior: 'inclusive',
            taxRatePercent: String(breakdown.taxRatePercent),
            subtotalEur: breakdown.subtotalEur.toFixed(2),
            taxAmountEur: breakdown.taxAmountEur.toFixed(2),
            taxCountry: breakdown.taxCountry,
            taxSource: breakdown.taxSource,
            ...(breakdown.stripeCalculationId
              ? { stripeCalculationId: breakdown.stripeCalculationId }
              : {}),
          },
          ...(breakdown.stripeCalculationId
            ? {
                hooks: {
                  inputs: {
                    tax: {
                      calculation: breakdown.stripeCalculationId,
                    },
                  },
                },
              }
            : {}),
        };

        const paymentIntent = await stripe.paymentIntents.create(
          paymentIntentParams,
          idempotencyKey ? { idempotencyKey } : undefined
        );

        res.json({
          freeTariff: false,
          clientSecret: paymentIntent.client_secret,
          paymentIntentId: paymentIntent.id,
          ...breakdown,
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
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar la sesión de pago con Stripe.';
        res.status(statusCode).json({ error: message });
      }
    }
  );

  app.post('/api/payments/stripe/confirm-listing', async (req: Request, res: Response) => {
    try {
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({
          error: 'Stripe no está configurado en el servidor (falta STRIPE_SECRET_KEY).',
        });
        return;
      }

      const body = req.body as {
        section?: unknown;
        listingId?: unknown;
        paymentIntentId?: unknown;
      };

      if (
        typeof body.paymentIntentId !== 'string' ||
        !/^pi_[a-zA-Z0-9_]{6,120}$/.test(body.paymentIntentId)
      ) {
        res.status(400).json({ error: 'Identificador de PaymentIntent inválido.' });
        return;
      }

      const ctx = await verifyAuthenticatedBusinessListing({
        req,
        sectionRaw: body.section,
        listingIdRaw: body.listingId,
      });

      if (ctx.listing.status === 'active') {
        res.json({
          success: true,
          alreadyActive: true,
          listingId: ctx.listingId,
          section: ctx.section,
          status: 'active',
          amountEur: ctx.authoritativeAmountEur,
          currency: 'EUR',
          environment: getGooglePayEnvironment(),
          gateway: 'stripe',
          gatewayTransactionId: body.paymentIntentId,
        });
        return;
      }
      if (ctx.listing.status !== 'pendiente_pago') {
        res.status(400).json({ error: 'La publicación no está en estado pendiente de pago.' });
        return;
      }

      const pi = await stripe.paymentIntents.retrieve(body.paymentIntentId);
      if (pi.status !== 'succeeded') {
        res.status(402).json({
          error: `El pago todavía no se ha confirmado (estado: ${pi.status}).`,
        });
        return;
      }
      if (pi.currency !== 'eur' || pi.amount_received < ctx.amountCents) {
        res.status(402).json({
          error: 'El importe confirmado por Stripe no coincide con la tarifa vigente.',
        });
        return;
      }
      if (
        pi.metadata?.uid !== ctx.uid ||
        pi.metadata?.listingId !== ctx.listingId ||
        pi.metadata?.section !== ctx.section
      ) {
        res.status(403).json({
          error: 'El PaymentIntent no corresponde a esta publicación o cuenta.',
        });
        return;
      }

      const subtotalEur = roundEur(
        Number(pi.metadata?.subtotalEur || ctx.authoritativeAmountEur / 1.21)
      );
      const taxAmountEur = roundEur(
        Number(pi.metadata?.taxAmountEur || ctx.authoritativeAmountEur - subtotalEur)
      );
      const taxRatePercent = Number(pi.metadata?.taxRatePercent || DEFAULT_SPAIN_VAT_RATE);
      const taxCountry = (pi.metadata?.taxCountry || 'ES').slice(0, 8);
      const stripeCalculationId = pi.metadata?.stripeCalculationId || null;

      const env = getGooglePayEnvironment();
      const transactionId = `tx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const tokenDigest = crypto.createHash('sha256').update(pi.id).digest('hex');

      await commitPaidListingTransaction({
        idToken: ctx.idToken,
        collectionName: ctx.collectionName,
        listingId: ctx.listingId,
        listingTitle: ctx.listing.title,
        section: ctx.section,
        uid: ctx.uid,
        businessName: ctx.listing.businessName,
        amountEur: ctx.authoritativeAmountEur,
        subtotalEur,
        taxAmountEur,
        taxBehavior: 'inclusive',
        taxRatePercent: Number.isFinite(taxRatePercent)
          ? taxRatePercent
          : DEFAULT_SPAIN_VAT_RATE,
        taxCountry,
        stripeCalculationId,
        transactionId,
        paymentMethod: 'stripe_element',
        environment: env,
        gateway: 'stripe',
        gatewayTransactionId: pi.id,
        tokenDigest,
      });

      res.json({
        success: true,
        transactionId,
        listingId: ctx.listingId,
        section: ctx.section,
        status: 'active',
        amountEur: ctx.authoritativeAmountEur,
        subtotalEur,
        taxAmountEur,
        taxRatePercent,
        taxCountry,
        currency: 'EUR',
        environment: env,
        gateway: 'stripe',
        gatewayTransactionId: pi.id,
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
        err instanceof Error ? err.message : 'Error confirmando el pago con Stripe.';
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/payments/google-pay', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        section?: unknown;
        listingId?: unknown;
        paymentMethod?: unknown;
        paymentData?: unknown;
        fallbackCardLast4?: unknown;
        billingDetails?: unknown;
      };

      const ctx = await verifyAuthenticatedBusinessListing({
        req,
        sectionRaw: body.section,
        listingIdRaw: body.listingId,
      });

      if (ctx.listing.status === 'active') {
        res.status(409).json({ error: 'Esta publicación ya está activa y pagada.' });
        return;
      }
      if (ctx.listing.status !== 'pendiente_pago') {
        res.status(400).json({ error: 'La publicación no está en estado pendiente de pago.' });
        return;
      }

      const env = getGooglePayEnvironment();
      const stripe = getStripeClient();
      const billing = sanitizeBillingDetails(body.billingDetails);
      const breakdown = await computePublicationTaxBreakdown({
        stripe,
        amountCents: ctx.amountCents,
        section: ctx.section,
        billing,
      });

      const rawGooglePayToken = extractRawGooglePayToken(body.paymentData);
      const requestedMethod =
        body.paymentMethod === 'card_fallback' ? 'card_fallback' : 'google_pay';

      let effectivePaymentMethod: 'google_pay' | 'card_fallback' | 'free_tariff' = requestedMethod;
      let gateway = 'google-pay-test-sandbox';
      let gatewayTransactionId = `gptest_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      let tokenDigest = crypto
        .createHash('sha256')
        .update(rawGooglePayToken || `${ctx.uid}:${ctx.listingId}:${Date.now()}`)
        .digest('hex');

      if (ctx.amountCents === 0) {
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

        if (stripe) {
          const stripeTokenId = extractStripeTokenFromGooglePay(body.paymentData);
          if (!stripeTokenId) {
            res.status(400).json({
              error:
                'El token de Google Pay no contiene un token Stripe válido (tok_...). Verifica la configuración de gateway.',
            });
            return;
          }

          const pi = await stripe.paymentIntents.create(
            {
              amount: ctx.amountCents,
              currency: 'eur',
              confirm: true,
              automatic_payment_methods: {
                enabled: true,
                allow_redirects: 'never',
              },
              payment_method_data: {
                type: 'card',
                card: {
                  token: stripeTokenId,
                },
              } as Stripe.PaymentIntentCreateParams.PaymentMethodData,
              description: `UniLife Algeciras - Publicación en ${
                ctx.section === 'pisos' ? 'Pisos' : 'Guía'
              } (${ctx.listingId}) · IVA incluido`,
              metadata: {
                uid: ctx.uid,
                section: ctx.section,
                listingId: ctx.listingId,
                environment: env,
                taxBehavior: 'inclusive',
                taxRatePercent: String(breakdown.taxRatePercent),
                subtotalEur: breakdown.subtotalEur.toFixed(2),
                taxAmountEur: breakdown.taxAmountEur.toFixed(2),
                taxCountry: breakdown.taxCountry,
                taxSource: breakdown.taxSource,
                ...(breakdown.stripeCalculationId
                  ? { stripeCalculationId: breakdown.stripeCalculationId }
                  : {}),
              },
              ...(breakdown.stripeCalculationId
                ? {
                    hooks: {
                      inputs: {
                        tax: {
                          calculation: breakdown.stripeCalculationId,
                        },
                      },
                    },
                  }
                : {}),
            },
            {
              idempotencyKey: `unilife_gpay_${ctx.uid}_${ctx.listingId}_${tokenDigest.slice(0, 24)}`,
            }
          );

          if (pi.status !== 'succeeded' || pi.amount !== ctx.amountCents) {
            res.status(402).json({
              error: 'El proveedor de pagos rechazó o dejó incompleto el cargo.',
            });
            return;
          }

          gateway = 'stripe';
          gatewayTransactionId = pi.id;
        } else if (env === 'PRODUCTION') {
          res.status(503).json({
            error:
              'Pasarela de cobro en producción pendiente de configurar (STRIPE_SECRET_KEY en el servidor).',
          });
          return;
        }
      } else {
        if (env === 'PRODUCTION') {
          res.status(400).json({
            error:
              'En modo producción utiliza un navegador o dispositivo compatible con Google Pay / Google Wallet o Stripe.',
          });
          return;
        }
        const cleanLast4 =
          typeof body.fallbackCardLast4 === 'string'
            ? body.fallbackCardLast4.replace(/\D/g, '')
            : '';
        if (cleanLast4.length !== 4) {
          res.status(400).json({ error: 'Introduce los datos de tarjeta válidos para continuar.' });
          return;
        }
        gateway = 'card-fallback-test-sandbox';
        gatewayTransactionId = `cardtest_${cleanLast4}_${crypto
          .randomUUID()
          .replace(/-/g, '')
          .slice(0, 14)}`;
      }

      const transactionId = `tx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      await commitPaidListingTransaction({
        idToken: ctx.idToken,
        collectionName: ctx.collectionName,
        listingId: ctx.listingId,
        listingTitle: ctx.listing.title,
        section: ctx.section,
        uid: ctx.uid,
        businessName: ctx.listing.businessName,
        amountEur: ctx.authoritativeAmountEur,
        subtotalEur: breakdown.subtotalEur,
        taxAmountEur: breakdown.taxAmountEur,
        taxBehavior: 'inclusive',
        taxRatePercent: breakdown.taxRatePercent,
        taxCountry: breakdown.taxCountry,
        stripeCalculationId: breakdown.stripeCalculationId,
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
        listingId: ctx.listingId,
        section: ctx.section,
        status: 'active',
        amountEur: ctx.authoritativeAmountEur,
        subtotalEur: breakdown.subtotalEur,
        taxAmountEur: breakdown.taxAmountEur,
        taxRatePercent: breakdown.taxRatePercent,
        taxCountry: breakdown.taxCountry,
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
        err instanceof Error ? err.message : 'Error interno procesando el pago.';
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
