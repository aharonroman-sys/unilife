import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { FieldValue, getAdminFirestore } from '../_lib/firebaseAdmin.ts';
import { verifyIdToken } from '../notifications/send-topic-push.ts';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

const MODERATOR_EMAIL = 'aharonroman@gmail.com';
const DEFAULT_TICKET_POINTS = 50;
const MAX_TICKET_POINTS = 1000;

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

function buildPurchaseId(fiestaId: string, normalizedOrderId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${fiestaId}:${normalizedOrderId.toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
  return `tp-${hash}`;
}

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizePoints(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_TICKET_POINTS;
  return Math.min(MAX_TICKET_POINTS, Math.max(0, Math.round(num)));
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

    const webhookSecretEnv = process.env.TICKET_PURCHASE_WEBHOOK_SECRET?.trim() || '';
    const webhookHeader = String(req.headers['x-ticket-webhook-secret'] || '').trim();
    const isWebhookAuth = webhookSecretEnv && timingSafeSecretMatch(webhookHeader, webhookSecretEnv);

    let callerUid = 'webhook';
    let source: 'moderator_confirmed' | 'webhook' = 'webhook';
    let callerIsBootstrappedMod = false;

    if (!isWebhookAuth) {
      const authHeader = String(req.headers.authorization || '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        sendJson(res, 401, {
          success: false,
          error: 'Se requiere sesión de moderador o firma webhook válida.',
        });
        return;
      }
      const caller = await verifyIdToken(idToken, projectId);
      callerUid = caller.uid;
      source = 'moderator_confirmed';
      callerIsBootstrappedMod = caller.email === MODERATOR_EMAIL && caller.emailVerified;
    }

    const body = await readBodySafe(req);
    const fiestaId = typeof body.fiestaId === 'string' ? body.fiestaId.trim() : '';
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim().slice(0, 120) : '';

    if (!/^[a-zA-Z0-9_-]{2,128}$/.test(fiestaId)) {
      sendJson(res, 400, { success: false, error: 'Fiesta o pub inválido.' });
      return;
    }
    if (!/^[a-zA-Z0-9_-]{2,128}$/.test(userId)) {
      sendJson(res, 400, { success: false, error: 'Estudiante inválido.' });
      return;
    }
    if (orderId.length < 3) {
      sendJson(res, 400, {
        success: false,
        error: 'Introduce el identificador de compra o pedido (mínimo 3 caracteres).',
      });
      return;
    }

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      sendJson(res, 503, {
        success: false,
        fallbackRequired: true,
        reason: 'admin_not_configured',
        error: 'Servidor sin credenciales de administración configuradas.',
      });
      return;
    }

    // Authorize moderator caller when not using webhook secret
    if (!isWebhookAuth && !callerIsBootstrappedMod) {
      const adminSnap = await adminDb.collection('admins').doc(callerUid).get();
      if (!adminSnap.exists) {
        sendJson(res, 403, {
          success: false,
          error: 'Solo un moderador puede confirmar compras de entradas.',
        });
        return;
      }
    }

    const purchaseId = buildPurchaseId(fiestaId, orderId);
    const purchaseRef = adminDb.collection('ticketPurchases').doc(purchaseId);
    const fiestaRef = adminDb.collection('fiestasUniversitarias').doc(fiestaId);
    const userRef = adminDb.collection('users').doc(userId);
    const lbRef = adminDb.collection('leaderboard').doc(userId);

    const outcome = await adminDb.runTransaction(async (tx) => {
      const existingPurchase = await tx.get(purchaseRef);
      if (existingPurchase.exists) {
        const existingData = existingPurchase.data() || {};
        return {
          alreadyProcessed: true,
          purchaseId,
          puntosAplicados: sanitizePoints(existingData.puntosAplicados),
          fiestaTitulo: String(existingData.fiestaTitulo || ''),
          userName: String(existingData.userName || ''),
        };
      }

      const [fiestaSnap, userSnap, lbSnap] = await Promise.all([
        tx.get(fiestaRef),
        tx.get(userRef),
        tx.get(lbRef),
      ]);

      if (!fiestaSnap.exists) {
        throw Object.assign(new Error('No se encontró la fiesta o pub seleccionado.'), {
          statusCode: 404,
        });
      }
      if (!userSnap.exists) {
        throw Object.assign(new Error('No se encontró la cuenta del estudiante.'), {
          statusCode: 404,
        });
      }

      const fData = fiestaSnap.data() || {};
      const uData = userSnap.data() || {};
      if (uData.role === 'business') {
        throw Object.assign(
          new Error('Los puntos por compra de entrada solo aplican a estudiantes.'),
          { statusCode: 400 }
        );
      }

      const puntosAplicados = sanitizePoints(fData.puntosEntrada);
      const fiestaTitulo = String(fData.titulo || 'Fiesta universitaria').slice(0, 140);
      const discoteca = String(fData.discoteca || 'Campus Algeciras').slice(0, 120);
      const userName = String(uData.name || 'Estudiante').slice(0, 80);
      const faculty = String(uData.faculty || 'Campus Bahía de Algeciras').slice(0, 120);
      const prevCredits = Number.isFinite(Number(uData.credits))
        ? Math.max(0, Math.round(Number(uData.credits)))
        : 0;
      const nextCredits = Math.min(100000, prevCredits + puntosAplicados);

      tx.set(purchaseRef, {
        id: purchaseId,
        fiestaId,
        fiestaTitulo,
        discoteca,
        orderId,
        userId,
        userName,
        puntosAplicados,
        status: 'confirmed',
        source,
        confirmedByUid: callerUid,
        createdAt: FieldValue.serverTimestamp(),
      });

      if (puntosAplicados > 0) {
        tx.update(userRef, {
          credits: nextCredits,
          updatedAt: FieldValue.serverTimestamp(),
        });

        if (lbSnap.exists) {
          tx.update(lbRef, {
            credits: nextCredits,
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else if (uData.isBanned !== true) {
          const lbDoc: Record<string, unknown> = {
            uid: userId,
            name: userName.length >= 2 ? userName : 'Estudiante',
            faculty: faculty.length >= 2 ? faculty : 'Campus Bahía de Algeciras',
            credits: nextCredits,
            status: 'active',
            updatedAt: FieldValue.serverTimestamp(),
          };
          if (typeof uData.careerStartAcademicYear === 'number') {
            lbDoc.careerStartAcademicYear = uData.careerStartAcademicYear;
          }
          tx.set(lbRef, lbDoc);
        }
      }

      return {
        alreadyProcessed: false,
        purchaseId,
        puntosAplicados,
        nextCredits,
        fiestaTitulo,
        userName,
      };
    });

    sendJson(res, 200, {
      success: true,
      ...outcome,
    });
  } catch (error: unknown) {
    const statusCode =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    console.error(
      '[/api/fiestas/confirm-ticket-purchase] Error:',
      error instanceof Error ? error.message : String(error)
    );
    sendJson(res, statusCode, {
      success: false,
      error:
        statusCode >= 500
          ? 'No se pudo confirmar la compra de entrada.'
          : (error as Error).message,
    });
  }
}
