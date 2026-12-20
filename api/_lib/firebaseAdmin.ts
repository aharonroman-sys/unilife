import { cert, getApp, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

export { FieldValue };

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;
let cachedMessaging: Messaging | null = null;
let cachedKeyFingerprint = '';
let cachedDiag = 'FIREBASE_SERVICE_ACCOUNT_JSON_not_set';

function resolveProjectConfig(): { projectId: string; firestoreDatabaseId: string } {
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

function parseServiceAccountJson(rawInput: string): {
  serviceAccount: ServiceAccount;
  projectId: string;
} {
  let candidate = rawInput.trim();
  if (!candidate.startsWith('{')) {
    const decoded = Buffer.from(candidate, 'base64').toString('utf8').trim();
    if (!decoded.startsWith('{')) {
      throw new Error('el valor no es JSON válido ni JSON codificado en base64');
    }
    candidate = decoded;
  }

  const parsed = JSON.parse(candidate) as Record<string, unknown>;
  if (parsed.type !== 'service_account') {
    throw new Error('el campo "type" debe ser "service_account"');
  }
  const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
  const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
  const rawPrivateKey = typeof parsed.private_key === 'string' ? parsed.private_key : '';

  if (!projectId || !clientEmail || !rawPrivateKey) {
    throw new Error('faltan campos obligatorios (project_id, client_email o private_key)');
  }

  const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
  if (!privateKey.includes('BEGIN PRIVATE KEY')) {
    throw new Error('private_key no tiene formato PEM válido');
  }

  return {
    projectId,
    serviceAccount: {
      projectId,
      clientEmail,
      privateKey,
    },
  };
}

export function getAdminFirestore(): Firestore | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  if (!raw) {
    cachedApp = null;
    cachedDb = null;
    cachedMessaging = null;
    cachedKeyFingerprint = '';
    cachedDiag = 'FIREBASE_SERVICE_ACCOUNT_JSON_not_set';
    return null;
  }

  const fingerprint = `${raw.length}:${raw.slice(0, 12)}:${raw.slice(-12)}`;
  if (cachedDb && cachedKeyFingerprint === fingerprint) {
    return cachedDb;
  }

  try {
    const { serviceAccount, projectId: saProjectId } = parseServiceAccountJson(raw);
    const cfg = resolveProjectConfig();
    const effectiveProjectId = saProjectId || cfg.projectId;
    const appName = 'unilife-admin-server';

    const existingApp = getApps().find((a) => a.name === appName);
    const app =
      existingApp ??
      initializeApp(
        {
          credential: cert(serviceAccount),
          projectId: effectiveProjectId,
        },
        appName
      );

    const db =
      cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== '(default)'
        ? getFirestore(app, cfg.firestoreDatabaseId)
        : getFirestore(app);

    cachedApp = app;
    cachedDb = db;
    cachedMessaging = getMessaging(app);
    cachedKeyFingerprint = fingerprint;
    cachedDiag = `admin_ready(project=${effectiveProjectId},db=${cfg.firestoreDatabaseId || '(default)'})`;
    return db;
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 120) : 'parse_error';
    cachedApp = null;
    cachedDb = null;
    cachedMessaging = null;
    cachedKeyFingerprint = '';
    cachedDiag = `FIREBASE_SERVICE_ACCOUNT_JSON_invalid(${reason})`;
    console.error('Firebase Admin initialization error (no secrets logged):', cachedDiag);
    return null;
  }
}

export function getAdminMessaging(): Messaging | null {
  getAdminFirestore();
  return cachedMessaging;
}

export function getAdminApp(): App | null {
  getAdminFirestore();
  return cachedApp;
}

export function getAdminStatusDiag(): string {
  getAdminFirestore();
  return cachedDiag;
}

export function getExistingDefaultAppSafe() {
  return getApps().length ? getApp() : null;
}

export function buildAdminModeratorNotificationDoc(params: {
  notificationId: string;
  type: 'publication_paid';
  section: 'pisos' | 'guia' | 'fiestas';
  targetId: string;
  targetTitle: string;
  actorUid: string;
  businessName?: string;
  amountEur: number;
  targetStatus: 'active' | 'publicada';
  message: string;
}): Record<string, unknown> {
  const safeSectionLabel =
    params.section === 'pisos'
      ? 'Pisos'
      : params.section === 'guia'
      ? 'Guía Estudiantil'
      : 'Fiestas Universitarias';
  const docData: Record<string, unknown> = {
    id: params.notificationId,
    type: params.type,
    section: params.section,
    targetId: params.targetId,
    targetTitle: (params.targetTitle || safeSectionLabel).trim().slice(0, 160),
    actorUid: params.actorUid,
    targetStatus: params.targetStatus,
    amountEur: Math.round(Math.max(0, Math.min(9999, params.amountEur)) * 100) / 100,
    message: params.message.trim().slice(0, 300),
    read: false,
    createdAt: FieldValue.serverTimestamp(),
  };
  const cleanBiz = (params.businessName || '').trim().slice(0, 120);
  if (cleanBiz) {
    docData.businessName = cleanBiz;
  }
  return docData;
}
