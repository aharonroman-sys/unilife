import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import Stripe from 'stripe';

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const FALLBACK_FIREBASE_CONFIG: FirebaseAppletConfig = {
  projectId: 'unilife-algeciras',
  firestoreDatabaseId: 'ai-studio-5866850f-264a-4e9d-a0fd-cbb281a85a0a',
};

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const candidates = [path.resolve(process.cwd(), 'firebase-applet-config.json')];
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.resolve(currentDir, '../../firebase-applet-config.json'));
  } catch {
    // Ignore when bundled into non-URL runtime
  }
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Partial<FirebaseAppletConfig>;
        if (parsed.projectId) {
          return {
            projectId: parsed.projectId,
            firestoreDatabaseId: parsed.firestoreDatabaseId || FALLBACK_FIREBASE_CONFIG.firestoreDatabaseId,
          };
        }
      }
    } catch {
      // Fallback to embedded project metadata if runtime bundler excludes JSON file
    }
  }
  return FALLBACK_FIREBASE_CONFIG;
}

const firebaseConfig = loadFirebaseAppletConfig();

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

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const chained = res.status(statusCode);
    if (typeof chained.json === 'function') {
      chained.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export async function readRawBuffer(req: ApiRequest): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return Buffer.from(req.body, 'utf8');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function parseJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const buf = await readRawBuffer(req);
  const raw = buf.toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!secretKey || !/^(sk|rk)_(test|live)_[a-zA-Z0-9]+/.test(secretKey)) {
    return null;
  }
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

export function getGooglePayEnvironment(): 'TEST' | 'PRODUCTION' {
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
    throw Object.assign(new Error('No se pudo consultar la tarifa vigente en Firestore.'), {
      statusCode: 503,
      details: err instanceof Error ? err.message : 'FIRESTORE_SETTINGS_ERROR',
    });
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
    throw Object.assign(new Error('El anuncio borrador no existe en la base de datos.'), {
      statusCode: 404,
      details: `Firestore ${collectionName}/${listingId} -> 404`,
    });
  }
  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    throw Object.assign(new Error(`Error leyendo el anuncio en Firestore (HTTP ${res.status}).`), {
      statusCode: res.status === 403 ? 403 : 502,
      details: bodyText.slice(0, 240) || `LISTING_READ_ERROR_${res.status}`,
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
    const stripeErr = err as { code?: string; message?: string };
    const msg = (stripeErr?.message || '').toLowerCase();
    if (
      getGooglePayEnvironment() === 'TEST' ||
      msg.includes('stripe tax') ||
      msg.includes('registration') ||
      msg.includes('tax calculation') ||
      msg.includes('customer_tax_location_invalid') ||
      stripeErr?.code === 'stripe_tax_inactive'
    ) {
      console.warn('[Stripe Tax] Usando fallback IVA España (ES 21%):', stripeErr?.message || err);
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
      statusCode: res.status === 403 ? 403 : 500,
      details: `Firestore :commit HTTP ${res.status}: ${errText.slice(0, 260)}`,
    });
  }
}

async function verifyAuthenticatedBusinessListing(params: {
  req: ApiRequest;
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
  const authHeader = String(params.req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    throw Object.assign(new Error('Falta el token de autenticación Firebase.'), {
      statusCode: 401,
      details: 'Missing Authorization: Bearer <idToken>',
    });
  }

  let uid = '';
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (err) {
    throw Object.assign(new Error('Sesión Firebase inválida o caducada. Inicia sesión de nuevo.'), {
      statusCode: 401,
      details: err instanceof Error ? err.message : 'verifyIdToken failed',
    });
  }

  if (params.sectionRaw !== 'pisos' && params.sectionRaw !== 'guia') {
    throw Object.assign(new Error('Sección de publicación inválida.'), {
      statusCode: 400,
      details: `Invalid section: ${String(params.sectionRaw)}`,
    });
  }
  if (
    typeof params.listingIdRaw !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(params.listingIdRaw)
  ) {
    throw Object.assign(new Error('Identificador de publicación inválido.'), {
      statusCode: 400,
      details: `Invalid listingId: ${String(params.listingIdRaw)}`,
    });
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
    throw Object.assign(new Error('No eres el propietario de esta publicación.'), {
      statusCode: 403,
      details: `Owner mismatch (${listing.userId} !== ${uid})`,
    });
  }
  if (listing.authorRole !== 'business') {
    throw Object.assign(new Error('Solo las cuentas de empresario requieren pago.'), {
      statusCode: 400,
      details: `authorRole=${listing.authorRole}`,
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

function formatErrorPayload(err: unknown, fallbackMsg: string): {
  statusCode: number;
  body: { error: string; details?: string };
} {
  const statusCode =
    typeof err === 'object' &&
    err !== null &&
    'statusCode' in err &&
    typeof (err as { statusCode?: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500;
  const message = err instanceof Error ? err.message : fallbackMsg;
  const details =
    typeof err === 'object' &&
    err !== null &&
    'details' in err &&
    typeof (err as { details?: unknown }).details === 'string'
      ? (err as { details: string }).details
      : undefined;

  return {
    statusCode,
    body: {
      error: message,
      ...(details ? { details } : {}),
    },
  };
}

export async function handlePaymentsConfig(_req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const fees = await fetchAuthoritativePublicationFees();
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const stripePublishableConfigured = Boolean(
      process.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim()
    );
    sendJson(res, 200, {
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
  } catch (err) {
    const formatted = formatErrorPayload(
      err,
      'No se pudo consultar la configuración de tarifas en la base de datos.'
    );
    sendJson(res, formatted.statusCode === 500 ? 503 : formatted.statusCode, formatted.body);
  }
}

export async function handleStripeTaxPreview(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      sendJson(res, 401, { error: 'Falta el token de autenticación Firebase.' });
      return;
    }
    await adminAuth.verifyIdToken(idToken);

    const body = await parseJsonBody(req);
    if (body.section !== 'pisos' && body.section !== 'guia') {
      sendJson(res, 400, { error: 'Sección de publicación inválida.' });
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

    sendJson(res, 200, {
      currency: 'EUR',
      ...breakdown,
    });
  } catch (err) {
    const formatted = formatErrorPayload(err, 'No se pudo calcular el desglose fiscal de IVA.');
    sendJson(res, formatted.statusCode, formatted.body);
  }
}

export async function handleStripeCreateIntent(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const stripe = getStripeClient();
    if (!stripe) {
      sendJson(res, 503, {
        error:
          'Stripe no está configurado en el servidor (falta STRIPE_SECRET_KEY en Settings → Secrets).',
      });
      return;
    }

    const body = await parseJsonBody(req);
    const ctx = await verifyAuthenticatedBusinessListing({
      req,
      sectionRaw: body.section,
      listingIdRaw: body.listingId,
    });

    if (ctx.listing.status === 'active') {
      sendJson(res, 409, { error: 'Esta publicación ya está activa y pagada.' });
      return;
    }
    if (ctx.listing.status !== 'pendiente_pago') {
      sendJson(res, 400, { error: 'La publicación no está en estado pendiente de pago.' });
      return;
    }

    const billing = sanitizeBillingDetails(body.billingDetails);

    if (ctx.amountCents === 0) {
      sendJson(res, 200, {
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

    sendJson(res, 200, {
      freeTariff: false,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      ...breakdown,
    });
  } catch (err) {
    const formatted = formatErrorPayload(err, 'No se pudo iniciar la sesión de pago con Stripe.');
    sendJson(res, formatted.statusCode, formatted.body);
  }
}

export async function handleStripeConfirmListing(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const stripe = getStripeClient();
    if (!stripe) {
      sendJson(res, 503, {
        error: 'Stripe no está configurado en el servidor (falta STRIPE_SECRET_KEY).',
      });
      return;
    }

    const body = await parseJsonBody(req);
    if (
      typeof body.paymentIntentId !== 'string' ||
      !/^pi_[a-zA-Z0-9_]{6,120}$/.test(body.paymentIntentId)
    ) {
      sendJson(res, 400, { error: 'Identificador de PaymentIntent inválido.' });
      return;
    }

    const ctx = await verifyAuthenticatedBusinessListing({
      req,
      sectionRaw: body.section,
      listingIdRaw: body.listingId,
    });

    if (ctx.listing.status === 'active') {
      sendJson(res, 200, {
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
      sendJson(res, 400, { error: 'La publicación no está en estado pendiente de pago.' });
      return;
    }

    const pi = await stripe.paymentIntents.retrieve(body.paymentIntentId);
    if (pi.status !== 'succeeded') {
      sendJson(res, 402, {
        error: `El pago todavía no se ha confirmado (estado: ${pi.status}).`,
      });
      return;
    }
    if (pi.currency !== 'eur' || pi.amount_received < ctx.amountCents) {
      sendJson(res, 402, {
        error: 'El importe confirmado por Stripe no coincide con la tarifa vigente.',
      });
      return;
    }
    if (
      pi.metadata?.uid !== ctx.uid ||
      pi.metadata?.listingId !== ctx.listingId ||
      pi.metadata?.section !== ctx.section
    ) {
      sendJson(res, 403, {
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

    sendJson(res, 200, {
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
  } catch (err) {
    const formatted = formatErrorPayload(err, 'Error confirmando el pago con Stripe.');
    sendJson(res, formatted.statusCode, formatted.body);
  }
}

export async function handleGooglePayProcess(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const body = await parseJsonBody(req);
    const ctx = await verifyAuthenticatedBusinessListing({
      req,
      sectionRaw: body.section,
      listingIdRaw: body.listingId,
    });

    if (ctx.listing.status === 'active') {
      sendJson(res, 200, {
        success: true,
        alreadyActive: true,
        transactionId: `tx_existing_${ctx.listingId}`,
        listingId: ctx.listingId,
        section: ctx.section,
        status: 'active',
        amountEur: ctx.authoritativeAmountEur,
        currency: 'EUR',
        environment: getGooglePayEnvironment(),
        gateway: 'existing',
        gatewayTransactionId: ctx.listingId,
      });
      return;
    }
    if (ctx.listing.status !== 'pendiente_pago') {
      sendJson(res, 400, {
        error: 'La publicación no está en estado pendiente de pago.',
        details: `Current listing status: ${ctx.listing.status}`,
      });
      return;
    }

    // Integer-cent consistency check (supports expectedAmountCents or expectedAmountEur like 9.99)
    let clientExpectedCents: number | null = null;
    if (typeof body.expectedAmountCents === 'number' && Number.isFinite(body.expectedAmountCents)) {
      clientExpectedCents = Math.round(body.expectedAmountCents);
    } else if (typeof body.expectedAmountEur === 'number' && Number.isFinite(body.expectedAmountEur)) {
      clientExpectedCents = Math.round(body.expectedAmountEur * 100);
    } else if (typeof body.expectedAmountEur === 'string' && body.expectedAmountEur.trim()) {
      const normalized = Number(body.expectedAmountEur.trim().replace(',', '.'));
      if (Number.isFinite(normalized)) {
        clientExpectedCents = Math.round(normalized * 100);
      }
    }

    if (clientExpectedCents !== null && clientExpectedCents !== ctx.amountCents) {
      sendJson(res, 409, {
        error: `La tarifa actualizada (${ctx.authoritativeAmountEur.toFixed(2)} €) difiere del importe mostrado.`,
        details: `expectedAmountCents=${clientExpectedCents}, authoritativeCents=${ctx.amountCents}`,
      });
      return;
    }

    const env = getGooglePayEnvironment();
    const stripe = getStripeClient();
    const isSimulatedTest = env === 'TEST' && body.simulatedTest === true;
    const billing = sanitizeBillingDetails(body.billingDetails);
    const breakdown = await computePublicationTaxBreakdown({
      stripe: isSimulatedTest ? null : stripe,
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
      .update(rawGooglePayToken || `test:${ctx.uid}:${ctx.listingId}:${Date.now()}`)
      .digest('hex');

    if (ctx.amountCents === 0) {
      effectivePaymentMethod = 'free_tariff';
      gateway = 'zero-fee-tariff';
      gatewayTransactionId = `free_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    } else if (requestedMethod === 'google_pay') {
      if (!rawGooglePayToken && !isSimulatedTest) {
        sendJson(res, 400, {
          error: 'No se recibió un token de pago válido desde Google Pay / Google Wallet.',
          details: 'paymentData.paymentMethodData.tokenizationData.token vacío o ausente',
        });
        return;
      }

      const tokenSeed =
        rawGooglePayToken ||
        `simulated_test_${ctx.uid}_${ctx.listingId}_${ctx.amountCents}_${Date.now()}`;
      tokenDigest = crypto.createHash('sha256').update(tokenSeed).digest('hex');
      const stripeTokenId = isSimulatedTest ? null : extractStripeTokenFromGooglePay(body.paymentData);

      if (stripe && stripeTokenId && !isSimulatedTest) {
        try {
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
            sendJson(res, 402, {
              error: `El cargo en Stripe quedó en estado "${pi.status}" (${pi.amount} vs ${ctx.amountCents} céntimos).`,
              details: `PaymentIntent ${pi.id} status=${pi.status}`,
            });
            return;
          }

          gateway = 'stripe';
          gatewayTransactionId = pi.id;
        } catch (stripeErr) {
          const stripeMsg =
            stripeErr instanceof Error ? stripeErr.message : 'Error rechazado por Stripe';
          sendJson(res, 402, {
            error: `Stripe rechazó el token de Google Pay: ${stripeMsg}`,
            details: stripeMsg,
          });
          return;
        }
      } else if (env === 'PRODUCTION') {
        sendJson(res, stripe ? 400 : 503, {
          error: stripe
            ? 'El token de Google Pay en producción debe incluir un token Stripe válido (tok_...).'
            : 'Pasarela de cobro en producción pendiente de configurar (STRIPE_SECRET_KEY en el servidor).',
          details: stripe ? 'Missing tok_ in Google Pay token' : 'Missing STRIPE_SECRET_KEY',
        });
        return;
      } else {
        // TEST mode without Stripe dependency (either no STRIPE_SECRET_KEY, gateway='example', or simulated fallback)
        gateway = isSimulatedTest ? 'google-pay-test-simulation' : 'google-pay-test-sandbox';
        gatewayTransactionId = `gptest_${ctx.amountCents}_${crypto
          .randomUUID()
          .replace(/-/g, '')
          .slice(0, 14)}`;
      }
    } else {
      if (env === 'PRODUCTION') {
        sendJson(res, 400, {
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
        sendJson(res, 400, {
          error: 'Introduce los 4 dígitos de tarjeta de prueba válidos para continuar.',
        });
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

    sendJson(res, 200, {
      success: true,
      transactionId,
      listingId: ctx.listingId,
      section: ctx.section,
      status: 'active',
      amountEur: ctx.authoritativeAmountEur,
      amountCents: ctx.amountCents,
      subtotalEur: breakdown.subtotalEur,
      taxAmountEur: breakdown.taxAmountEur,
      taxRatePercent: breakdown.taxRatePercent,
      taxCountry: breakdown.taxCountry,
      currency: 'EUR',
      environment: env,
      gateway,
      gatewayTransactionId,
    });
  } catch (err) {
    const formatted = formatErrorPayload(err, 'Error interno procesando el pago con Google Pay.');
    sendJson(res, formatted.statusCode, formatted.body);
  }
}

export async function handleStripeWebhook(
  req: ApiRequest,
  res: ApiResponse,
  rawBody: Buffer
): Promise<void> {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
  const signature = req.headers['stripe-signature'];

  if (!stripe || !webhookSecret) {
    sendJson(res, 503, {
      error: 'Stripe Webhook no configurado (faltan STRIPE_SECRET_KEY o STRIPE_WEBHOOK_SECRET).',
    });
    return;
  }
  if (typeof signature !== 'string' || !Buffer.isBuffer(rawBody)) {
    sendJson(res, 400, { error: 'Firma de webhook ausente o cuerpo inválido.' });
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Firma inválida';
    sendJson(res, 400, { error: `Webhook signature verification failed: ${msg}` });
    return;
  }

  if (processedWebhookEventIds.has(event.id)) {
    sendJson(res, 200, { received: true, duplicate: true });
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

  sendJson(res, 200, { received: true });
}
