import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUpDown,
  Ban,
  Building2,
  History,
  Mail,
  Shield,
  Skull,
  UserCheck,
  Users,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import {
  EXPIRY_SWEEP_INTERVAL_MS,
  extractPresenceTimestampMillis,
  isPresenceDocOnline,
  PRESENCE_COLLECTION,
  summarizeOnlinePresence,
  type NormalizedPresenceDoc,
} from '../hooks/useOnlineUsers';
import { db } from '../lib/firebase';
import {
  setUserBanStatus,
  setUserModeratorRole,
  subscribeAllUsers,
} from '../services/firestoreService';
import type {
  PresenceSession,
  UserCreditNotification,
  UserPrivateInfo,
  UserProfile,
} from '../types/unilife';
import { RankBadge } from './RankBadge';

type LivePresenceRecord = NormalizedPresenceDoc;

interface ModerationUsersTabProps {
  currentUser: User;
  isModerator: boolean;
  initialUsers: UserProfile[];
  penaltiesByUid: Record<string, UserCreditNotification[]>;
  effectiveCreditsByUid: Map<string, number>;
  penaltyStats: {
    totalCount: number;
    totalCredits: number;
    penalizedUsersCount: number;
  };
  onOpenPenaltyHistory: (target: UserProfile) => void;
  onOpenPenaltyModal: (target: UserProfile) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

function formatRelativeLastSeen(lastSeenMs: number, nowMs: number): string {
  if (!lastSeenMs) return 'Desconectado';
  const diffMs = Math.max(0, nowMs - lastSeenMs);
  if (diffMs < 60_000) return 'Hace un momento';
  if (diffMs < 3_600_000) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return `Hace ${mins} min`;
  }

  const nowDate = new Date(nowMs);
  const seenDate = new Date(lastSeenMs);
  const todayStart = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const seenDayStart = new Date(
    seenDate.getFullYear(),
    seenDate.getMonth(),
    seenDate.getDate()
  ).getTime();
  const dayDiff = Math.round((todayStart - seenDayStart) / 86_400_000);

  if (dayDiff === 0) {
    const hours = Math.max(1, Math.floor(diffMs / 3_600_000));
    return `Hace ${hours} h`;
  }
  if (dayDiff === 1) return 'Ayer';
  if (dayDiff < 7) return `Hace ${dayDiff} días`;
  return seenDate.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}

export function ModerationUsersTab({
  currentUser,
  isModerator,
  initialUsers,
  penaltiesByUid,
  effectiveCreditsByUid,
  penaltyStats,
  onOpenPenaltyHistory,
  onOpenPenaltyModal,
  onNotify,
}: ModerationUsersTabProps) {
  const [liveUsers, setLiveUsers] = useState<UserProfile[]>(initialUsers);
  const [presenceDocs, setPresenceDocs] = useState<LivePresenceRecord[]>([]);
  const [emailsByUid, setEmailsByUid] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [userSearch, setUserSearch] = useState('');
  const [onlineFilter, setOnlineFilter] = useState<'all' | 'online'>('all');
  const [onlyPenalizedUsers, setOnlyPenalizedUsers] = useState(false);
  const [prioritizeOnline, setPrioritizeOnline] = useState(true);

  useEffect(() => {
    setLiveUsers((prev) => (prev.length === 0 && initialUsers.length > 0 ? initialUsers : prev));
  }, [initialUsers]);

  // 1. Live subscription to registered users collection (cleaned up on subtab unmount)
  useEffect(() => {
    if (!isModerator) return;
    const unsubscribe = subscribeAllUsers((usersList) => {
      setLiveUsers(usersList);
    });
    return () => {
      unsubscribe();
    };
  }, [isModerator]);

  // 2. Live subscription to presence collection (cleaned up on subtab unmount)
  useEffect(() => {
    if (!isModerator) return;
    const q = query(collection(db, PRESENCE_COLLECTION), limit(500));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const nextDocs: LivePresenceRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data({ serverTimestamps: 'estimate' }) as Partial<PresenceSession>;
          const isGuest = docSnap.id.startsWith('guest_');
          const key = !isGuest && typeof data.uid === 'string' && data.uid ? data.uid : docSnap.id;
          const lastSeenMs = extractPresenceTimestampMillis(
            data.lastSeen,
            docSnap.metadata.hasPendingWrites
          );
          nextDocs.push({
            docId: docSnap.id,
            uid: isGuest ? undefined : key,
            displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
            role: data.role || (isGuest ? 'guest' : 'student'),
            isOnline: data.isOnline === true,
            lastSeen: data.lastSeen,
            lastSeenMs,
            isGuest,
          });
        });
        setPresenceDocs(nextDocs);
        setNowMs(Date.now());
      },
      (err) => {
        console.warn('Moderation presence listener error:', err);
      }
    );
    return () => {
      unsubscribe();
    };
  }, [isModerator]);

  const activeUsers = useMemo(
    () => liveUsers.filter((u) => !u.isBanned),
    [liveUsers]
  );

  // 3. Moderator-only live email lookup via isolated users/{uid}/private/info docs
  const userUidsKey = useMemo(
    () =>
      activeUsers
        .map((u) => u.uid)
        .sort()
        .join(','),
    [activeUsers]
  );

  useEffect(() => {
    if (!isModerator || !userUidsKey) {
      setEmailsByUid({});
      return;
    }

    const uids = userUidsKey.split(',').filter(Boolean);
    const unsubs = uids.map((uid) =>
      onSnapshot(
        doc(db, 'users', uid, 'private', 'info'),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<UserPrivateInfo>;
          if (typeof data.email === 'string' && data.email.trim()) {
            const cleanEmail = data.email.trim();
            setEmailsByUid((prev) =>
              prev[uid] === cleanEmail ? prev : { ...prev, [uid]: cleanEmail }
            );
          }
        },
        () => {
          // Ignore individual permission/missing private docs silently
        }
      )
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [isModerator, userUidsKey]);

  // 4. Reactive clock tick synced with Header so relative times & online TTL expire together
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, EXPIRY_SWEEP_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const presenceSummary = useMemo(
    () => summarizeOnlinePresence(presenceDocs, nowMs),
    [presenceDocs, nowMs]
  );
  const presenceByUid = presenceSummary.latestByUid;

  const isUserOnline = (uid: string): boolean => isPresenceDocOnline(presenceByUid[uid], nowMs);

  const onlineRegisteredCount = useMemo(() => {
    let count = 0;
    for (const u of activeUsers) {
      if (isPresenceDocOnline(presenceByUid[u.uid], nowMs)) count += 1;
    }
    return count;
  }, [activeUsers, presenceByUid, nowMs]);

  const activePenalizedUsersCount = useMemo(
    () => activeUsers.filter((u) => (penaltiesByUid[u.uid] || []).length > 0).length,
    [activeUsers, penaltiesByUid]
  );

  const filteredAndSortedUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = activeUsers.filter((u) => {
      const online = isUserOnline(u.uid);
      if (onlineFilter === 'online' && !online) return false;

      const userPenalties = penaltiesByUid[u.uid] || [];
      if (onlyPenalizedUsers && userPenalties.length === 0) return false;

      if (q) {
        const email = (emailsByUid[u.uid] || '').toLowerCase();
        const presenceName = (presenceByUid[u.uid]?.displayName || '').toLowerCase();
        const matchesName = u.name.toLowerCase().includes(q);
        const matchesBusiness = (u.businessName || '').toLowerCase().includes(q);
        const matchesEmail = email.includes(q);
        const matchesPresenceName = presenceName.includes(q);
        const matchesFaculty = u.faculty.toLowerCase().includes(q);
        const matchesUid = u.uid.toLowerCase().includes(q);
        const matchesReason = userPenalties.some((p) => p.reason.toLowerCase().includes(q));
        return (
          matchesName ||
          matchesBusiness ||
          matchesEmail ||
          matchesPresenceName ||
          matchesFaculty ||
          matchesUid ||
          matchesReason
        );
      }

      return true;
    });

    if (!prioritizeOnline) {
      return list;
    }

    return [...list].sort((a, b) => {
      const aOnline = isUserOnline(a.uid) ? 1 : 0;
      const bOnline = isUserOnline(b.uid) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;

      const aSeen = presenceByUid[a.uid]?.lastSeenMs || 0;
      const bSeen = presenceByUid[b.uid]?.lastSeenMs || 0;
      if (aSeen !== bSeen) return bSeen - aSeen;

      return a.name.localeCompare(b.name, 'es');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeUsers,
    presenceByUid,
    emailsByUid,
    penaltiesByUid,
    userSearch,
    onlineFilter,
    onlyPenalizedUsers,
    prioritizeOnline,
    nowMs,
  ]);

  return (
    <div className="space-y-4">
      {/* Live Summary & Quick Filters Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Primary Counters: Total registrados | En línea ahora */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 font-bold tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Total registrados: {activeUsers.length}</span>
            </span>

            <span
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-bold tabular-nums"
              title={`Registrados en línea: ${presenceSummary.registeredOnline} · Invitados en línea: ${presenceSummary.guestOnline} · Total: ${presenceSummary.totalOnline}`}
            >
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22c55e]" />
              </span>
              <span>
                En línea ahora: {onlineRegisteredCount}
                {presenceSummary.guestOnline > 0
                  ? ` (+${presenceSummary.guestOnline} inv. · ${presenceSummary.totalOnline} total)`
                  : ''}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
              <Skull className="w-3.5 h-3.5" />
              {penaltyStats.totalCount}{' '}
              {penaltyStats.totalCount === 1 ? 'penalización' : 'penalizaciones'} (-
              {penaltyStats.totalCredits} pts)
            </span>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full lg:w-auto">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Buscar por nombre, correo o motivo..."
              className="w-full sm:w-64 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setPrioritizeOnline((v) => !v)}
              className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                prioritizeOnline
                  ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-300 border-[#2563EB]/30'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>{prioritizeOnline ? 'En línea primero' : 'Orden por defecto'}</span>
            </button>
          </div>
        </div>

        {/* Quick Filter Pills: Todos / Solo en línea / Solo con penalizaciones */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="inline-flex p-0.5 rounded-xl border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setOnlineFilter('all')}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                onlineFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos ({activeUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlineFilter('online')}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                onlineFilter === 'online'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  onlineFilter === 'online' ? 'bg-white' : 'bg-[#22c55e]'
                }`}
              />
              <span>Solo en línea ({onlineRegisteredCount})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOnlyPenalizedUsers((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              onlyPenalizedUsers
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {onlyPenalizedUsers
              ? `Solo penalizados (${activePenalizedUsersCount})`
              : `Solo con penalizaciones (${activePenalizedUsersCount})`}
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
              <th className="py-3 px-4">Usuario</th>
              <th className="py-3 px-4">Conexión</th>
              <th className="py-3 px-4">Rango</th>
              <th className="py-3 px-4">Facultad / Barrio</th>
              <th className="py-3 px-4">pts UniLife</th>
              <th className="py-3 px-4">Penalizaciones</th>
              <th className="py-3 px-4">Rol</th>
              <th className="py-3 px-4">Cuenta</th>
              <th className="py-3 px-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredAndSortedUsers.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-500 text-sm">
                  {onlineFilter === 'online'
                    ? 'No hay usuarios registrados conectados en este momento con ese filtro.'
                    : 'No hay usuarios que coincidan con ese filtro.'}
                </td>
              </tr>
            ) : (
              filteredAndSortedUsers.map((u) => {
                const isSelf = u.uid === currentUser.uid;
                const presence = presenceByUid[u.uid];
                const online = isUserOnline(u.uid);
                const lastSeenText = online
                  ? 'En línea'
                  : formatRelativeLastSeen(presence?.lastSeenMs || 0, nowMs);

                const userEmail = emailsByUid[u.uid];
                const userPenalties = penaltiesByUid[u.uid] || [];
                const penaltyCount = userPenalties.length;
                const totalDeducted = userPenalties.reduce(
                  (sum, p) => sum + (p.creditsDeducted || 0),
                  0
                );
                const latestPenalty = userPenalties[0];

                return (
                  <tr
                    key={u.uid}
                    className={`align-top transition-colors ${
                      online
                        ? 'bg-emerald-50/35 dark:bg-emerald-500/5 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/10'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-3 px-4 min-w-[190px]">
                      <p className="font-semibold text-slate-900">
                        {u.role === 'business' && u.businessName ? u.businessName : u.name}
                        {isSelf && (
                          <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                            (Tú)
                          </span>
                        )}
                      </p>
                      {userEmail && (
                        <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5 break-all">
                          <Mail className="w-3 h-3 shrink-0 text-slate-400" />
                          <span>{userEmail}</span>
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {u.uid.slice(0, 12)}...
                      </p>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {online ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/12 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-bold">
                          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22c55e]" />
                          </span>
                          <span>En línea</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-xs font-medium">
                          <span
                            className="w-2 h-2 rounded-full bg-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{lastSeenText}</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {u.role === 'business' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 text-xs font-bold">
                          <Building2 className="w-3 h-3" />
                          Cuenta Empresarial
                        </span>
                      ) : u.careerStartAcademicYear ? (
                        <RankBadge careerStartAcademicYear={u.careerStartAcademicYear} size="sm" />
                      ) : (
                        <span className="text-xs text-slate-400">Sin configurar</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-xs text-slate-600">
                      {u.role === 'business'
                        ? `${
                            u.businessCategory === 'housing'
                              ? 'Inmobiliaria / Pisos'
                              : 'Local / Guía Estudiantil'
                          }${u.businessPhone ? ` · ${u.businessPhone}` : ''}`
                        : `${u.faculty} · ${u.barrio}`}
                    </td>

                    <td className="py-3 px-4 text-xs font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      {u.role === 'business'
                        ? '—'
                        : `${effectiveCreditsByUid.get(u.uid) ?? u.credits ?? 0} pts`}
                    </td>

                    <td className="py-3 px-4 text-xs max-w-[250px]">
                      {penaltyCount === 0 ? (
                        <span className="text-slate-400">0 veces</span>
                      ) : (
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => onOpenPenaltyHistory(u)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Skull className="w-3.5 h-3.5 text-rose-500" />
                            <span>
                              {penaltyCount} {penaltyCount === 1 ? 'vez' : 'veces'} · -
                              {totalDeducted} pts
                            </span>
                          </button>
                          {latestPenalty && (
                            <p
                              className="text-[11px] text-slate-600 leading-snug line-clamp-2"
                              title={`-${latestPenalty.creditsDeducted} pts: ${latestPenalty.reason}`}
                            >
                              <span className="font-semibold text-rose-700">
                                -{latestPenalty.creditsDeducted} pts:
                              </span>{' '}
                              {latestPenalty.reason}
                            </p>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          u.role === 'moderator'
                            ? 'text-[#2563EB]'
                            : u.role === 'business'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }
                      >
                        {u.role === 'moderator'
                          ? 'Moderador'
                          : u.role === 'business'
                          ? 'Empresario'
                          : u.role === 'student'
                          ? 'Estudiante'
                          : 'Cliente'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span className={u.isBanned ? 'text-rose-600' : 'text-emerald-600'}>
                        {u.isBanned ? 'Suspendido' : 'Activo'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      {penaltyCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenPenaltyHistory(u)}
                          className="text-xs font-semibold text-slate-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          Historial ({penaltyCount})
                        </button>
                      )}
                      {u.role !== 'business' && (
                        <button
                          type="button"
                          onClick={() => onOpenPenaltyModal(u)}
                          className="text-xs font-semibold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Skull className="w-3.5 h-3.5" />
                          Restar pts
                        </button>
                      )}
                      {!isSelf && (
                        <>
                          {u.role !== 'business' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await setUserModeratorRole(u.uid, '', u.role !== 'moderator');
                                onNotify(
                                  u.role === 'moderator'
                                    ? 'Rol cambiado a Cliente'
                                    : 'Usuario promovido a Moderador'
                                );
                              }}
                              className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              {u.role === 'moderator' ? 'Hacer Cliente' : 'Hacer Moderador'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await setUserBanStatus(u.uid, !u.isBanned);
                              onNotify(
                                u.isBanned ? 'Cuenta reactivada' : 'Cuenta suspendida',
                                'info'
                              );
                            }}
                            className={`text-xs font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${
                              u.isBanned ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {u.isBanned ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" /> Reactivar
                              </>
                            ) : (
                              <>
                                <Ban className="w-3.5 h-3.5" /> Suspender
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
