import type { IncomingMessage, ServerResponse } from 'node:http';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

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

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      sendJson(res, 200, { success: true });
      return;
    }
    if (req.method !== 'GET') {
      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    const projectId =
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      'unilife-algeciras';
    const firestoreDatabaseId =
      process.env.FIREBASE_DATABASE_ID?.trim() ||
      process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
      'ai-studio-5866850f-264a-4e9d-a0fd-cbb281a85a0a';

    let pisos = 9.99;
    let guia = 14.99;
    let fiesta = 19.99;
    try {
      const settingsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/appSettings/publicationFees`;
      const settingsRes = await fetch(settingsUrl);
      if (settingsRes.ok) {
        const json = (await settingsRes.json()) as {
          fields?: Record<string, Record<string, unknown>>;
        };
        const fields = json.fields || {};
        const p = parseFirestoreNumber(fields.precio_publicacion_pisos);
        const g = parseFirestoreNumber(fields.precio_publicacion_guia);
        const f = parseFirestoreNumber(fields.precio_publicacion_fiesta);
        if (p !== null) pisos = Math.round(Math.max(0, p) * 100) / 100;
        if (g !== null) guia = Math.round(Math.max(0, g) * 100) / 100;
        if (f !== null) fiesta = Math.round(Math.max(0, f) * 100) / 100;
      }
    } catch {
      // Non-fatal: defaults 9.99 / 14.99 / 19.99 remain intact
    }

    const rawSecret = process.env.STRIPE_SECRET_KEY?.trim() || '';
    const stripeConfigured = /^(sk|rk)_(test|live)_[a-zA-Z0-9]+/.test(rawSecret);
    const rawPub = process.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim() || '';
    const stripePublishableConfigured = /^pk_(test|live)_[a-zA-Z0-9]+$/.test(rawPub);
    const environment: 'TEST' | 'PRODUCTION' =
      process.env.GOOGLE_PAY_ENVIRONMENT?.trim() === 'PRODUCTION' && rawSecret.startsWith('sk_live_')
        ? 'PRODUCTION'
        : 'TEST';

    sendJson(res, 200, {
      success: true,
      environment,
      currency: 'EUR',
      countryCode: 'ES',
      gateway: process.env.VITE_GOOGLE_PAY_GATEWAY || 'stripe',
      stripeConfigured,
      stripePublishableConfigured,
      stripeElementsReady: stripeConfigured && stripePublishableConfigured,
      taxBehavior: 'inclusive',
      taxCode: process.env.STRIPE_TAX_CODE_LISTING?.trim() || 'txcd_10701000',
      fees: {
        precio_publicacion_pisos: pisos,
        precio_publicacion_guia: guia,
        precio_publicacion_fiesta: fiesta,
      },
    });
  } catch (error: unknown) {
    const errObj = error instanceof Error ? error : new Error(String(error));
    sendJson(res, 500, {
      success: false,
      error: errObj.message || 'Error consultando configuración de pagos',
      stack: errObj.stack,
    });
  }
}
