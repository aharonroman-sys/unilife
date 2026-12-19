import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, firebaseConfig } from '../lib/firebase';
import type { PresenceRole, PresenceSession } from '../types/unilife';

export const PRESENCE_COLLECTION = 'presence';
const GUEST_STORAGE_KEY = 'unilife_presence_session_id';
const VISIBLE_TABS_KEY = 'unilife_presence_visible_tabs_v2';

// Heartbeat every 20s while visible; expire sessions after 75s without heartbeat.
export const HEARTBEAT_INTERVAL_MS = 20_000;
export const PRESENCE_TTL_MS = 75_000;
export const EXPIRY_SWEEP_INTERVAL_MS = 10_000;
const TAB_STALE_MS = 45_000;
const STALE_GUEST_CLEANUP_MS = 5 * 60 * 1000;
const MAX_STALE_GUEST_DELETES_PER_SNAPSHOT = 10;

export interface NormalizedPresenceDoc {
  docId: string;
  uid?: string;
  displayName?: string;
  role: PresenceRole;
  isOnline: boolean;
  lastSeen: unknown;
  lastSeenMs: number;
  isGuest: boolean;
}

export interface OnlinePresenceSummary {
  totalOnline: number;
  registeredOnline: number;
  guestOnline: number;
  onlineUids: Set<string>;
  latestByUid: Record<string, NormalizedPresenceDoc>;
}

export interface UseOnlineUsersOptions {
  user: User | null;
  authReady: boolean;
  role: PresenceRole;
  displayName?: string;
}

const VALID_GUEST_PATTERN = /^guest_[a-zA-Z0-9_-]{6,64}$/;

function createTabId(): string {
  try {
    if (typeof window.crypto?.randomUUID === 'function') {
      return `t_${window.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    }
  } catch {
    // Fallback below
  }
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// Share one guest ID across tabs of the SAME browser via localStorage (fallback to sessionStorage)
// so opening multiple tabs as a guest counts as 1 visitor instead of N.
function getOrCreateGuestSessionId(): string {
  try {
    const existingLocal = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (existingLocal && VALID_GUEST_PATTERN.test(existingLocal)) {
      return existingLocal;
    }
  } catch {
    // localStorage unavailable
  }

  try {
    const existingSession = window.sessionStorage.getItem(GUEST_STORAGE_KEY);
    if (existingSession && VALID_GUEST_PATTERN.test(existingSession)) {
      try {
        window.localStorage.setItem(GUEST_STORAGE_KEY, existingSession);
      } catch {
        // Ignore
      }
      return existingSession;
    }
  } catch {
    // sessionStorage unavailable
  }

  let randomSuffix = '';
  try {
    if (typeof window.crypto?.randomUUID === 'function') {
      randomSuffix = window.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    }
  } catch {
    // Fallback below
  }
  if (!randomSuffix) {
    randomSuffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  const nextId = `guest_${randomSuffix}`;
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, nextId);
  } catch {
    try {
      window.sessionStorage.setItem(GUEST_STORAGE_KEY, nextId);
    } catch {
      // Ignore storage errors
    }
  }
  return nextId;
}

type VisibleTabsRegistry = Record<string, Record<string, number>>;

function readVisibleTabs(): VisibleTabsRegistry {
  try {
    const raw = window.localStorage.getItem(VISIBLE_TABS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as VisibleTabsRegistry) : {};
  } catch {
    return {};
  }
}

function writeVisibleTabs(registry: VisibleTabsRegistry): void {
  try {
    window.localStorage.setItem(VISIBLE_TABS_KEY, JSON.stringify(registry));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function markTabVisible(sessionId: string, tabId: string): void {
  const now = Date.now();
  const reg = readVisibleTabs();
  const bucket: Record<string, number> = {};
  const existing = reg[sessionId] || {};
  for (const [id, ts] of Object.entries(existing)) {
    if (typeof ts === 'number' && now - ts < TAB_STALE_MS) {
      bucket[id] = ts;
    }
  }
  bucket[tabId] = now;
  reg[sessionId] = bucket;
  writeVisibleTabs(reg);
}

// Removes this tab and returns true if another tab for the SAME sessionId is still visibly open.
function markTabHiddenAndHasOtherVisible(sessionId: string, tabId: string): boolean {
  const now = Date.now();
  const reg = readVisibleTabs();
  const existing = reg[sessionId] || {};
  const remaining: Record<string, number> = {};
  for (const [id, ts] of Object.entries(existing)) {
    if (id !== tabId && typeof ts === 'number' && now - ts < TAB_STALE_MS) {
      remaining[id] = ts;
    }
  }
  if (Object.keys(remaining).length === 0) {
    delete reg[sessionId];
    writeVisibleTabs(reg);
    return false;
  }
  reg[sessionId] = remaining;
  writeVisibleTabs(reg);
  return true;
}

export function extractPresenceTimestampMillis(
  raw: unknown,
  hasPendingWrites: boolean = false
): number {
  if (raw instanceof Date) return raw.getTime();
  if (raw && typeof raw === 'object') {
    const ts = raw as { toMillis?: () => number; seconds?: number };
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return hasPendingWrites ? Date.now() : 0;
}

export function isPresenceDocOnline(
  docItem: Pick<NormalizedPresenceDoc, 'isOnline' | 'lastSeenMs'> | undefined,
  nowMs: number,
  ttlMs: number = PRESENCE_TTL_MS
): boolean {
  if (!docItem || !docItem.isOnline || !docItem.lastSeenMs) return false;
  return nowMs - docItem.lastSeenMs < ttlMs;
}

// Single authoritative deduplication & TTL calculation shared by Header and ModerationUsersTab.
export function summarizeOnlinePresence(
  docs: NormalizedPresenceDoc[],
  nowMs: number,
  ttlMs: number = PRESENCE_TTL_MS
): OnlinePresenceSummary {
  const latestByUid: Record<string, NormalizedPresenceDoc> = {};
  const onlineUids = new Set<string>();
  const onlineGuests = new Set<string>();

  for (const item of docs) {
    if (item.isGuest) {
      if (isPresenceDocOnline(item, nowMs, ttlMs)) {
        onlineGuests.add(item.docId);
      }
      continue;
    }

    const uidKey = item.uid || item.docId;
    const prev = latestByUid[uidKey];
    const itemOnline = isPresenceDocOnline(item, nowMs, ttlMs);
    const prevOnline = isPresenceDocOnline(prev, nowMs, ttlMs);

    // Prefer an active online record over an offline record; otherwise keep the freshest lastSeen.
    if (
      !prev ||
      (itemOnline && !prevOnline) ||
      (itemOnline === prevOnline && item.lastSeenMs >= prev.lastSeenMs)
    ) {
      latestByUid[uidKey] = item;
    }

    if (itemOnline) {
      onlineUids.add(uidKey);
    }
  }

  return {
    totalOnline: onlineUids.size + onlineGuests.size,
    registeredOnline: onlineUids.size,
    guestOnline: onlineGuests.size,
    onlineUids,
    latestByUid,
  };
}

function getFirestoreRestBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;
}

// Keepalive REST call so closing/reloading a tab reliably marks the user offline or deletes the guest doc.
function sendOfflineKeepalive(params: {
  sessionId: string;
  isAuthenticated: boolean;
  idToken: string | null;
}): void {
  if (typeof fetch !== 'function') return;
  const baseUrl = getFirestoreRestBaseUrl();

  if (!params.isAuthenticated) {
    const url = `${baseUrl}/${PRESENCE_COLLECTION}/${encodeURIComponent(params.sessionId)}`;
    fetch(url, { method: 'DELETE', keepalive: true }).catch(() => undefined);
    return;
  }

  if (!params.idToken) return;
  const docPath = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/${PRESENCE_COLLECTION}/${params.sessionId}`;
  const commitUrl = `${baseUrl}:commit`;
  fetch(commitUrl, {
    method: 'POST',
    keepalive: true,
    headers: {
      Authorization: `Bearer ${params.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          currentDocument: { exists: true },
          update: {
            name: docPath,
            fields: {
              isOnline: { booleanValue: false },
            },
          },
          updateMask: {
            fieldPaths: ['isOnline'],
          },
          updateTransforms: [
            {
              fieldPath: 'lastSeen',
              setToServerValue: 'REQUEST_TIME',
            },
          ],
        },
      ],
    }),
  }).catch(() => undefined);
}

export function useOnlineUsers({ user, authReady, role, displayName }: UseOnlineUsersOptions): {
  onlineCount: number;
  registeredOnlineCount: number;
  guestOnlineCount: number;
  sessionId: string | null;
} {
  const [docs, setDocs] = useState<NormalizedPresenceDoc[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const guestSessionIdRef = useRef<string | null>(null);
  const tabIdRef = useRef<string | null>(null);
  const idTokenRef = useRef<string | null>(null);
  const cleanedGuestIdsRef = useRef<Set<string>>(new Set());
  const previousSessionRef = useRef<{ sessionId: string; wasGuest: boolean } | null>(null);

  if (!tabIdRef.current && typeof window !== 'undefined') {
    tabIdRef.current = createTabId();
  }

  const sessionId = useMemo(() => {
    if (!authReady) return null;
    if (user?.uid) return user.uid;
    if (!guestSessionIdRef.current) {
      guestSessionIdRef.current = getOrCreateGuestSessionId();
    }
    return guestSessionIdRef.current;
  }, [authReady, user?.uid]);

  const effectiveRole: PresenceRole = user?.uid ? (role === 'guest' ? 'student' : role) : 'guest';
  const safeDisplayName = useMemo(() => {
    if (!user?.uid) return undefined;
    const raw = (displayName || user.displayName || user.email?.split('@')[0] || 'Usuario')
      .trim()
      .slice(0, 80);
    return raw || 'Usuario';
  }, [user?.uid, user?.displayName, user?.email, displayName]);

  // Keep a fresh Firebase ID token cached for synchronous keepalive offline commits on tab close.
  useEffect(() => {
    let active = true;
    if (!user) {
      idTokenRef.current = null;
      return;
    }
    const refreshToken = () => {
      user
        .getIdToken()
        .then((token) => {
          if (active) idTokenRef.current = token;
        })
        .catch(() => undefined);
    };
    refreshToken();
    const tokenTimer = window.setInterval(refreshToken, 10 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(tokenTimer);
    };
  }, [user]);

  // 1. Live Firestore listener for active presence sessions (works for all roles & guests)
  useEffect(() => {
    if (!authReady) return;

    const q = query(
      collection(db, PRESENCE_COLLECTION),
      where('isOnline', '==', true),
      limit(500)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const currentNow = Date.now();
        const nextDocs: NormalizedPresenceDoc[] = [];
        let staleGuestDeletes = 0;

        snapshot.forEach((docSnap) => {
          const data = docSnap.data({ serverTimestamps: 'estimate' }) as Partial<PresenceSession>;
          if (data.isOnline !== true) return;
          const lastSeenMs = extractPresenceTimestampMillis(
            data.lastSeen,
            docSnap.metadata.hasPendingWrites
          );
          const isGuest = docSnap.id.startsWith('guest_');
          if (lastSeenMs > 0) {
            nextDocs.push({
              docId: docSnap.id,
              uid: !isGuest ? (typeof data.uid === 'string' && data.uid ? data.uid : docSnap.id) : undefined,
              displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
              role: data.role || (isGuest ? 'guest' : 'student'),
              isOnline: true,
              lastSeen: data.lastSeen,
              lastSeenMs,
              isGuest,
            });
          }

          // Opportunistically clean up abandoned guest docs older than 5 min (allowed by firestore.rules).
          if (
            isGuest &&
            lastSeenMs > 0 &&
            currentNow - lastSeenMs > STALE_GUEST_CLEANUP_MS &&
            docSnap.id !== guestSessionIdRef.current &&
            !cleanedGuestIdsRef.current.has(docSnap.id) &&
            staleGuestDeletes < MAX_STALE_GUEST_DELETES_PER_SNAPSHOT
          ) {
            cleanedGuestIdsRef.current.add(docSnap.id);
            staleGuestDeletes += 1;
            deleteDoc(doc(db, PRESENCE_COLLECTION, docSnap.id)).catch(() => undefined);
          }
        });

        setDocs(nextDocs);
        setNowMs(currentNow);
      },
      (error) => {
        console.warn('Presence listener error:', error);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [authReady]);

  // 2. Periodic sweep so ghost sessions older than PRESENCE_TTL_MS expire promptly on client
  useEffect(() => {
    const sweepTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, EXPIRY_SWEEP_INTERVAL_MS);
    return () => {
      window.clearInterval(sweepTimer);
    };
  }, []);

  // 3. Heartbeat writer + multi-tab-safe visibility/unload cleanup with keepalive fallback
  useEffect(() => {
    if (!authReady || !sessionId || !tabIdRef.current) return;
    const tabId = tabIdRef.current;

    const prev = previousSessionRef.current;
    if (prev && prev.sessionId !== sessionId && prev.wasGuest) {
      // Remove guest session immediately when transitioning to an authenticated UID
      deleteDoc(doc(db, PRESENCE_COLLECTION, prev.sessionId)).catch(() => undefined);
      sendOfflineKeepalive({
        sessionId: prev.sessionId,
        isAuthenticated: false,
        idToken: null,
      });
    }
    previousSessionRef.current = {
      sessionId,
      wasGuest: !user?.uid,
    };

    const presenceRef = doc(db, PRESENCE_COLLECTION, sessionId);
    const isAuthenticatedSession = Boolean(user?.uid);
    let disposed = false;

    const buildPayload = (isOnline: boolean): PresenceSession =>
      isAuthenticatedSession && user?.uid
        ? {
            uid: user.uid,
            displayName: safeDisplayName || 'Usuario',
            role: effectiveRole,
            isOnline,
            lastSeen: serverTimestamp(),
          }
        : {
            role: 'guest',
            isOnline,
            lastSeen: serverTimestamp(),
          };

    const sendHeartbeat = () => {
      if (disposed || document.visibilityState !== 'visible') return;
      markTabVisible(sessionId, tabId);
      setDoc(presenceRef, buildPayload(true)).catch(() => undefined);
    };

    const goOfflineIfLastVisibleTab = (useKeepalive: boolean) => {
      const otherVisible = markTabHiddenAndHasOtherVisible(sessionId, tabId);
      if (otherVisible) return;

      if (useKeepalive) {
        sendOfflineKeepalive({
          sessionId,
          isAuthenticated: isAuthenticatedSession,
          idToken: idTokenRef.current,
        });
      }

      if (isAuthenticatedSession) {
        // Keep authenticated presence/{uid} with isOnline: false so moderators see exact lastSeen
        setDoc(presenceRef, buildPayload(false)).catch(() => undefined);
      } else {
        deleteDoc(presenceRef).catch(() => undefined);
      }
    };

    if (document.visibilityState === 'visible') {
      sendHeartbeat();
    }

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      } else {
        goOfflineIfLastVisibleTab(true);
      }
    };

    const handlePageExit = () => {
      goOfflineIfLastVisibleTab(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handlePageExit);
    window.addEventListener('pagehide', handlePageExit);

    return () => {
      disposed = true;
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handlePageExit);
      window.removeEventListener('pagehide', handlePageExit);
      // Only mark offline if this tab is actually hidden/unloading — avoid flapping when role/name updates.
      if (document.visibilityState !== 'visible') {
        markTabHiddenAndHasOtherVisible(sessionId, tabId);
      }
    };
  }, [authReady, sessionId, effectiveRole, safeDisplayName, user?.uid]);

  const summary = useMemo(() => summarizeOnlinePresence(docs, nowMs), [docs, nowMs]);

  return {
    onlineCount: summary.totalOnline,
    registeredOnlineCount: summary.registeredOnline,
    guestOnlineCount: summary.guestOnline,
    sessionId,
  };
}
