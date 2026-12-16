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
import { db } from '../lib/firebase';
import type { PresenceRole, PresenceSession } from '../types/unilife';

export const PRESENCE_COLLECTION = 'presence';
const GUEST_STORAGE_KEY = 'unilife_presence_session_id';
const HEARTBEAT_INTERVAL_MS = 45_000;
export const PRESENCE_TTL_MS = 2 * 60 * 1000;
const EXPIRY_SWEEP_INTERVAL_MS = 15_000;

interface PresenceEntry {
  id: string;
  lastSeenMs: number;
}

export interface UseOnlineUsersOptions {
  user: User | null;
  authReady: boolean;
  role: PresenceRole;
  displayName?: string;
}

function getOrCreateGuestSessionId(): string {
  const validPattern = /^guest_[a-zA-Z0-9_-]{6,64}$/;
  try {
    const existing = window.sessionStorage.getItem(GUEST_STORAGE_KEY);
    if (existing && validPattern.test(existing)) {
      return existing;
    }
  } catch {
    // sessionStorage unavailable (e.g., restricted privacy mode)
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
    window.sessionStorage.setItem(GUEST_STORAGE_KEY, nextId);
  } catch {
    // Ignore storage quota / privacy errors
  }
  return nextId;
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

export function useOnlineUsers({ user, authReady, role, displayName }: UseOnlineUsersOptions): {
  onlineCount: number;
  sessionId: string | null;
} {
  const [entries, setEntries] = useState<PresenceEntry[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const guestSessionIdRef = useRef<string | null>(null);
  const previousSessionRef = useRef<{ sessionId: string; wasGuest: boolean } | null>(null);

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
        const nextEntries: PresenceEntry[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data({ serverTimestamps: 'estimate' }) as Partial<PresenceSession>;
          if (data.isOnline !== true) return;
          const lastSeenMs = extractPresenceTimestampMillis(
            data.lastSeen,
            docSnap.metadata.hasPendingWrites
          );
          if (lastSeenMs > 0) {
            nextEntries.push({ id: docSnap.id, lastSeenMs });
          }
        });
        setEntries(nextEntries);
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

  // 2. Periodic sweep so ghost sessions older than 2 minutes expire cleanly on client
  useEffect(() => {
    const sweepTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, EXPIRY_SWEEP_INTERVAL_MS);
    return () => {
      window.clearInterval(sweepTimer);
    };
  }, []);

  // 3. Heartbeat writer + visibility/unload cleanup
  useEffect(() => {
    if (!authReady || !sessionId) return;

    const prev = previousSessionRef.current;
    if (prev && prev.sessionId !== sessionId && prev.wasGuest) {
      // Clean up guest session immediately when transitioning to an authenticated UID
      deleteDoc(doc(db, PRESENCE_COLLECTION, prev.sessionId)).catch(() => undefined);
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
      if (disposed) return;
      setDoc(presenceRef, buildPayload(true)).catch(() => undefined);
    };

    const markOffline = () => {
      setDoc(presenceRef, buildPayload(false)).catch(() => undefined);
    };

    const handlePageExit = () => {
      if (isAuthenticatedSession) {
        // Keep authenticated presence/{uid} with isOnline: false so moderators see exact lastSeen
        markOffline();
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
        markOffline();
      }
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
      handlePageExit();
    };
  }, [authReady, sessionId, effectiveRole, safeDisplayName, user?.uid]);

  const activeCount = useMemo(() => {
    const cutoff = nowMs - PRESENCE_TTL_MS;
    let count = 0;
    for (const entry of entries) {
      if (entry.lastSeenMs >= cutoff) {
        count += 1;
      }
    }
    return Math.max(1, count);
  }, [entries, nowMs]);

  return {
    onlineCount: activeCount,
    sessionId,
  };
}
