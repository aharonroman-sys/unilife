import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_AVATAR_CONFIG,
  normalizeAvatarConfig,
  sanitizeAvatarConfigForCredits,
} from '../data/avatarCatalog';
import { saveUserAvatarConfig } from '../services/firestoreService';
import type {
  AvatarConfig,
  AvatarUsuario,
  GestoDesbloqueado,
  UserProfile,
} from '../types/unilife';

const STORAGE_PREFIX = 'unilife_avatar_config_v1_';

function readStoredAvatar(uid?: string | null): AvatarConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const key = uid ? `${STORAGE_PREFIX}${uid}` : `${STORAGE_PREFIX}guest`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return normalizeAvatarConfig(parsed);
  } catch {
    return null;
  }
}

function writeStoredAvatar(uid: string | null | undefined, config: AvatarConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = normalizeAvatarConfig(config);
    const serialized = JSON.stringify(clean);
    if (uid) {
      window.localStorage.setItem(`${STORAGE_PREFIX}${uid}`, serialized);
    }
    window.localStorage.setItem(`${STORAGE_PREFIX}active`, serialized);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

interface AvatarContextValue {
  avatarConfig: AvatarConfig;
  avatarsByUid: Record<string, AvatarUsuario>;
  unlockedGestures: GestoDesbloqueado[];
  savingAvatar: boolean;
  applyAvatarLocally: (nextConfig: AvatarConfig) => AvatarConfig;
  saveAvatar: (nextConfig: AvatarConfig) => Promise<AvatarConfig>;
}

const AvatarContext = createContext<AvatarContextValue | null>(null);

interface AvatarProviderProps {
  uid: string | null;
  userProfile: UserProfile | null;
  userAvatar: AvatarUsuario | null;
  avatarsByUid: Record<string, AvatarUsuario>;
  unlockedGestures: GestoDesbloqueado[];
  displayCredits: number;
  onSyncAppAvatarState?: (cleanConfig: AvatarConfig) => void;
  children: React.ReactNode;
}

export function AvatarProvider({
  uid,
  userProfile,
  userAvatar,
  avatarsByUid,
  unlockedGestures,
  displayCredits,
  onSyncAppAvatarState,
  children,
}: AvatarProviderProps) {
  const [localAvatarConfig, setLocalAvatarConfig] = useState<AvatarConfig>(() => {
    const stored = readStoredAvatar(uid);
    return normalizeAvatarConfig(
      userAvatar?.avatarConfig || userProfile?.avatarConfig || stored || DEFAULT_AVATAR_CONFIG
    );
  });
  const [savingAvatar, setSavingAvatar] = useState(false);
  const lastLocalCommitAtRef = useRef<number>(0);

  // Sync from localStorage on user change
  useEffect(() => {
    const stored = readStoredAvatar(uid);
    if (userAvatar?.avatarConfig) {
      const clean = normalizeAvatarConfig(userAvatar.avatarConfig);
      setLocalAvatarConfig(clean);
      writeStoredAvatar(uid, clean);
    } else if (userProfile?.avatarConfig) {
      const clean = normalizeAvatarConfig(userProfile.avatarConfig);
      setLocalAvatarConfig(clean);
      writeStoredAvatar(uid, clean);
    } else if (stored) {
      setLocalAvatarConfig(stored);
    } else {
      setLocalAvatarConfig(normalizeAvatarConfig(DEFAULT_AVATAR_CONFIG));
    }
    // Reset local guard when switching accounts
    lastLocalCommitAtRef.current = 0;
  }, [uid]);

  // Keep reactive state aligned with incoming Firestore updates (without reverting recent local saves)
  useEffect(() => {
    const remoteSource = userAvatar?.avatarConfig || userProfile?.avatarConfig;
    if (!remoteSource) return;
    const msSinceCommit = Date.now() - lastLocalCommitAtRef.current;
    if (msSinceCommit < 6000) {
      return;
    }
    const clean = normalizeAvatarConfig(remoteSource);
    setLocalAvatarConfig(clean);
    writeStoredAvatar(uid, clean);
  }, [uid, userAvatar?.avatarConfig, userProfile?.avatarConfig]);

  const applyAvatarLocally = useCallback(
    (nextConfig: AvatarConfig): AvatarConfig => {
      const clean = normalizeAvatarConfig(nextConfig);
      lastLocalCommitAtRef.current = Date.now();
      setLocalAvatarConfig(clean);
      writeStoredAvatar(uid, clean);
      onSyncAppAvatarState?.(clean);
      return clean;
    },
    [uid, onSyncAppAvatarState]
  );

  const saveAvatar = useCallback(
    async (nextConfig: AvatarConfig): Promise<AvatarConfig> => {
      const previous = localAvatarConfig;
      const clean = sanitizeAvatarConfigForCredits(nextConfig, displayCredits);
      if (!uid) {
        return applyAvatarLocally(clean);
      }
      setSavingAvatar(true);
      try {
        const persisted = await saveUserAvatarConfig(uid, clean, displayCredits);
        lastLocalCommitAtRef.current = Date.now();
        setLocalAvatarConfig(persisted);
        writeStoredAvatar(uid, persisted);
        onSyncAppAvatarState?.(persisted);
        return persisted;
      } catch (err) {
        // Revert optimistic state if server/Firestore rejected the avatar
        setLocalAvatarConfig(previous);
        writeStoredAvatar(uid, previous);
        throw err;
      } finally {
        setSavingAvatar(false);
      }
    },
    [uid, displayCredits, localAvatarConfig, applyAvatarLocally, onSyncAppAvatarState]
  );

  const mergedAvatarsByUid = useMemo(() => {
    if (!uid) return avatarsByUid;
    return {
      ...avatarsByUid,
      [uid]: {
        ...(avatarsByUid[uid] || {
          usuarioId: uid,
          puntosUnilife: displayCredits,
        }),
        usuarioId: uid,
        avatarConfig: localAvatarConfig,
        puntosUnilife: avatarsByUid[uid]?.puntosUnilife ?? displayCredits,
      },
    };
  }, [avatarsByUid, uid, localAvatarConfig, displayCredits]);

  const value = useMemo<AvatarContextValue>(
    () => ({
      avatarConfig: localAvatarConfig,
      avatarsByUid: mergedAvatarsByUid,
      unlockedGestures,
      savingAvatar,
      applyAvatarLocally,
      saveAvatar,
    }),
    [
      localAvatarConfig,
      mergedAvatarsByUid,
      unlockedGestures,
      savingAvatar,
      applyAvatarLocally,
      saveAvatar,
    ]
  );

  return <AvatarContext.Provider value={value}>{children}</AvatarContext.Provider>;
}

export function useAvatar(): AvatarContextValue {
  const ctx = useContext(AvatarContext);
  if (!ctx) {
    throw new Error('useAvatar must be used within an AvatarProvider');
  }
  return ctx;
}

export function useOptionalAvatar(): AvatarContextValue | null {
  return useContext(AvatarContext);
}
