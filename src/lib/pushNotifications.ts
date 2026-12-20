import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteToken, getMessaging, getToken, isSupported, onMessage, type Messaging } from 'firebase/messaging';
import { auth, db, firebaseConfig } from './firebase';

export type PushTopic = 'quedadas' | 'fiestas';

export type PushStatus =
  | 'loading'
  | 'unsupported'
  | 'not_configured'
  | 'denied'
  | 'default'
  | 'enabled'
  | 'disabled';

export interface PushPrefs {
  enabled: boolean;
  topics: PushTopic[];
  tokenDocId?: string;
}

const PREFS_STORAGE_PREFIX = 'unilife_push_prefs_';
const DEFAULT_TOPICS: PushTopic[] = ['quedadas', 'fiestas'];

function getVapidKey(): string {
  return String(import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
}

export function isPushVapidConfigured(): boolean {
  return getVapidKey().length > 20;
}

function getPrefsKey(uid: string): string {
  return `${PREFS_STORAGE_PREFIX}${uid}`;
}

export function loadLocalPushPrefs(uid: string): PushPrefs {
  try {
    const raw = localStorage.getItem(getPrefsKey(uid));
    if (!raw) return { enabled: false, topics: [...DEFAULT_TOPICS] };
    const parsed = JSON.parse(raw) as Partial<PushPrefs>;
    const topics = Array.isArray(parsed.topics)
      ? parsed.topics.filter((t): t is PushTopic => t === 'quedadas' || t === 'fiestas')
      : [...DEFAULT_TOPICS];
    return {
      enabled: parsed.enabled === true,
      topics: topics.length > 0 ? topics : [...DEFAULT_TOPICS],
      tokenDocId: typeof parsed.tokenDocId === 'string' ? parsed.tokenDocId : undefined,
    };
  } catch {
    return { enabled: false, topics: [...DEFAULT_TOPICS] };
  }
}

function saveLocalPushPrefs(uid: string, prefs: PushPrefs): void {
  try {
    localStorage.setItem(getPrefsKey(uid), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

async function computeTokenDocId(uid: string, token: string): Promise<string> {
  const input = `${uid}:${token}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `pt-${hex.slice(0, 40)}`;
  }
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return `pt-${Math.abs(hash).toString(36)}-${uid.slice(0, 12)}`;
}

async function getMessagingInstance(): Promise<Messaging | null> {
  try {
    const supported = await isSupported();
    if (!supported) return null;
    // Reuse default app created in src/lib/firebase.ts
    const { getApp, getApps, initializeApp } = await import('firebase/app');
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    return getMessaging(app);
  } catch {
    return null;
  }
}

export async function getPushStatus(uid: string): Promise<{ status: PushStatus; prefs: PushPrefs }> {
  const prefs = loadLocalPushPrefs(uid);

  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return { status: 'unsupported', prefs };
  }

  if (!isPushVapidConfigured()) {
    return { status: 'not_configured', prefs };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return { status: 'unsupported', prefs };
  }

  if (Notification.permission === 'denied') {
    return { status: 'denied', prefs: { ...prefs, enabled: false } };
  }

  if (Notification.permission === 'granted' && prefs.enabled) {
    return { status: 'enabled', prefs };
  }

  if (Notification.permission === 'granted' && !prefs.enabled) {
    return { status: 'disabled', prefs };
  }

  return { status: 'default', prefs };
}

export async function enablePushNotifications(
  uid: string,
  topics: PushTopic[] = DEFAULT_TOPICS
): Promise<{ status: PushStatus; message: string; prefs: PushPrefs }> {
  const cleanTopics: PushTopic[] =
    topics.length > 0 ? Array.from(new Set(topics)) : [...DEFAULT_TOPICS];

  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return {
      status: 'unsupported',
      message: 'Tu navegador no permite notificaciones push en este dispositivo.',
      prefs: { enabled: false, topics: cleanTopics },
    };
  }

  const vapidKey = getVapidKey();
  if (!vapidKey) {
    return {
      status: 'not_configured',
      message:
        'Los avisos push del dispositivo se están configurando. Mientras tanto recibirás las novedades dentro de la app.',
      prefs: { enabled: false, topics: cleanTopics },
    };
  }

  const permission = await Notification.requestPermission();
  if (permission === 'denied') {
    const nextPrefs: PushPrefs = { enabled: false, topics: cleanTopics };
    saveLocalPushPrefs(uid, nextPrefs);
    return {
      status: 'denied',
      message:
        'Permiso de notificaciones bloqueado. Puedes volver a activarlo en los ajustes de tu navegador.',
      prefs: nextPrefs,
    };
  }
  if (permission !== 'granted') {
    const nextPrefs: PushPrefs = { enabled: false, topics: cleanTopics };
    saveLocalPushPrefs(uid, nextPrefs);
    return {
      status: 'default',
      message: 'No se activaron las notificaciones push.',
      prefs: nextPrefs,
    };
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    return {
      status: 'unsupported',
      message: 'Tu navegador no admite notificaciones push en este momento.',
      prefs: { enabled: false, topics: cleanTopics },
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/',
    });
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return {
        status: 'disabled',
        message: 'No se pudo activar el aviso en este dispositivo. Inténtalo más tarde.',
        prefs: { enabled: false, topics: cleanTopics },
      };
    }

    const tokenDocId = await computeTokenDocId(uid, token);
    const ref = doc(db, 'pushTokens', tokenDocId);
    const existing = await getDoc(ref).catch(() => null);

    await setDoc(ref, {
      id: tokenDocId,
      userId: uid,
      token,
      platform: 'web',
      enabled: true,
      topics: cleanTopics,
      createdAt: existing?.exists() ? existing.data()?.createdAt || serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nextPrefs: PushPrefs = { enabled: true, topics: cleanTopics, tokenDocId };
    saveLocalPushPrefs(uid, nextPrefs);
    return {
      status: 'enabled',
      message: 'Avisos push activados para quedadas y fiestas.',
      prefs: nextPrefs,
    };
  } catch {
    return {
      status: 'disabled',
      message: 'No se pudieron activar las notificaciones ahora mismo. Inténtalo de nuevo más tarde.',
      prefs: { enabled: false, topics: cleanTopics },
    };
  }
}

export async function updatePushTopics(uid: string, topics: PushTopic[]): Promise<PushPrefs> {
  const current = loadLocalPushPrefs(uid);
  const cleanTopics: PushTopic[] =
    topics.length > 0 ? Array.from(new Set(topics)) : [...DEFAULT_TOPICS];
  const next: PushPrefs = { ...current, topics: cleanTopics };
  saveLocalPushPrefs(uid, next);

  if (current.enabled && current.tokenDocId) {
    try {
      const ref = doc(db, 'pushTokens', current.tokenDocId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        await setDoc(ref, {
          ...data,
          topics: cleanTopics,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore silent sync failures
    }
  }
  return next;
}

export async function disablePushNotifications(uid: string): Promise<{ status: PushStatus; prefs: PushPrefs }> {
  const current = loadLocalPushPrefs(uid);
  if (current.tokenDocId) {
    await deleteDoc(doc(db, 'pushTokens', current.tokenDocId)).catch(() => undefined);
  }
  const messaging = await getMessagingInstance();
  if (messaging) {
    await deleteToken(messaging).catch(() => undefined);
  }
  const nextPrefs: PushPrefs = { enabled: false, topics: current.topics };
  saveLocalPushPrefs(uid, nextPrefs);
  return { status: 'disabled', prefs: nextPrefs };
}

export function subscribeForegroundPush(
  onMessageReceived: (payload: { title: string; body: string; url?: string }) => void
): () => void {
  if (typeof window === 'undefined' || !isPushVapidConfigured()) {
    return () => undefined;
  }

  let cancelled = false;
  let unsub: (() => void) | null = null;

  void (async () => {
    const messaging = await getMessagingInstance();
    if (!messaging || cancelled) return;
    try {
      unsub = onMessage(messaging, (payload) => {
        const title = payload.notification?.title || payload.data?.title || 'UniLife Algeciras';
        const body = payload.notification?.body || payload.data?.body || '';
        const url = typeof payload.data?.url === 'string' ? payload.data.url : undefined;
        if (title || body) {
          onMessageReceived({ title, body, url });
        }
      });
    } catch {
      // Degrade silently
    }
  })();

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}

/**
 * Best-effort fire-and-forget call to send topic push notifications.
 * Never throws or surfaces errors to users when Admin SDK is unavailable.
 */
export function triggerTopicPushNotification(topic: PushTopic, targetId: string): void {
  if (!auth.currentUser || !targetId) return;
  void (async () => {
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) return;
      await fetch('/api/notifications/send-topic-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ topic, targetId }),
      });
    } catch {
      // Graceful no-op
    }
  })();
}
