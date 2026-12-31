import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Flag,
  Globe,
  Info,
  Lock,
  MapPin,
  Search,
  Shield,
  ShieldPlus,
  Trophy,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  buildHermandadRanking,
  clearPendingHermandadInvite,
  formatHermandadDate,
  getHermandadRoleMeta,
  getPendingHermandadInvite,
  getSelectionProcessLabel,
  isSafeImageSrc,
  sortHermandadMembers,
  timestampToMillis,
} from '../lib/hermandadUtils';
import { buildTabPath } from '../lib/routing';
import {
  DEFAULT_HERMANDADES_CONFIG,
  cancelJoinRequest,
  fetchMembersForHermandades,
  subscribeApprovedHermandades,
  subscribeHermandadMembers,
  subscribeHermandadWall,
  subscribeHermandadesConfig,
  subscribeMyCreatedHermandades,
  subscribeMyHermandadMembership,
  subscribeMyJoinRequest,
  submitJoinRequest,
} from '../services/hermandadesService';
import type {
  AppFocusMode,
  DeepLinkFocusTarget,
  Hermandad,
  HermandadJoinRequest,
  HermandadMember,
  HermandadMembership,
  HermandadWallPost,
  HermandadesConfig,
  LeaderboardEntry,
  Meetup,
  ReportTargetCollection,
  UserProfile,
} from '../types/unilife';
import { FacultyBadge } from './FacultyBadge';
import { HermandadCreateModal } from './HermandadCreateModal';
import { HermandadInternalPanel } from './HermandadInternalPanel';
import { HermandadInvitePage } from './HermandadInvitePage';
import { HermandadCrest } from './HermandadLogoAvatar';
import { Modal } from './Modal';
import { PartyConfettiOverlay } from './PartyConfettiOverlay';
import { getStudyFacultyThemeKey, StudyMotifsOverlay } from './StudyMotifsOverlay';
import { Button, EmptyState, TextareaField } from './ui';

interface HermandadesSectionProps {
  user: User | null;
  userProfile: UserProfile | null;
  displayCredits: number;
  isModerator: boolean;
  isBusinessUser: boolean;
  focusMode: AppFocusMode;
  leaderboard: LeaderboardEntry[];
  users: UserProfile[];
  meetups: Meetup[];
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onToggleMeetupJoin: (meetup: Meetup) => Promise<void>;
  onNavigateAcademia: () => void;
  onNavigateProfile: () => void;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type SortBy = 'points' | 'members' | 'newest';

export function HermandadesSection({
  user,
  userProfile,
  displayCredits,
  isModerator,
  isBusinessUser,
  focusMode,
  leaderboard,
  users,
  meetups,
  focusTarget,
  onConsumeFocusTarget,
  onToggleMeetupJoin,
  onNavigateAcademia,
  onNavigateProfile,
  onRequireAuth,
  onReport,
  onNotify,
}: HermandadesSectionProps) {
  const [config, setConfig] = useState<HermandadesConfig>(DEFAULT_HERMANDADES_CONFIG);
  const [approvedList, setApprovedList] = useState<Hermandad[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [membersByHermandad, setMembersByHermandad] = useState<Record<string, HermandadMember[]>>(
    {}
  );
  const [myMembership, setMyMembership] = useState<HermandadMembership | null>(null);
  const [membershipLoaded, setMembershipLoaded] = useState(false);
  const [myCreatedList, setMyCreatedList] = useState<Hermandad[]>([]);
  const [activeInviteToken, setActiveInviteToken] = useState<string | null>(() => {
    if (focusTarget?.kind === 'hermandad-invite' && focusTarget.id) {
      return focusTarget.id;
    }
    return getPendingHermandadInvite()?.token || null;
  });

  // Directory filters
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('points');
  const [visibleCount, setVisibleCount] = useState(12);

  // Active Ficha / Internal Panel view
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailMode, setDetailMode] = useState<'public' | 'internal'>('public');
  const [activeMembers, setActiveMembers] = useState<HermandadMember[]>([]);
  const [publicWallPosts, setPublicWallPosts] = useState<HermandadWallPost[]>([]);
  const [myJoinRequest, setMyJoinRequest] = useState<HermandadJoinRequest | null>(null);

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');
  const [joiningBusy, setJoiningBusy] = useState(false);
  const [inspectedMember, setInspectedMember] = useState<HermandadMember | null>(null);

  // Subscribe config & approved hermandades
  useEffect(() => {
    const unsubCfg = subscribeHermandadesConfig(setConfig);
    const unsubList = subscribeApprovedHermandades(
      (items) => {
        setApprovedList(items);
        setLoadingList(false);
      },
      () => setLoadingList(false)
    );
    return () => {
      unsubCfg();
      unsubList();
    };
  }, []);

  // Fetch member rosters for all approved hermandades to calculate real ranking sums
  useEffect(() => {
    if (approvedList.length === 0) {
      setMembersByHermandad({});
      return;
    }
    let cancelled = false;
    void fetchMembersForHermandades(approvedList.map((h) => h.id)).then((map) => {
      if (!cancelled) setMembersByHermandad(map);
    });
    return () => {
      cancelled = true;
    };
  }, [approvedList]);

  // Subscribe caller's membership & own creation requests
  useEffect(() => {
    if (!user) {
      setMyMembership(null);
      setMembershipLoaded(true);
      setMyCreatedList([]);
      return;
    }
    setMembershipLoaded(false);
    const unsubMem = subscribeMyHermandadMembership(user.uid, (mem) => {
      setMyMembership(mem);
      setMembershipLoaded(true);
    });
    const unsubCreated = subscribeMyCreatedHermandades(user.uid, setMyCreatedList);
    return () => {
      unsubMem();
      unsubCreated();
    };
  }, [user]);

  // Handle deep-link focus target `/hermandades/:id` and `/hermandades/invitacion/:token`
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.kind === 'hermandad-invite' && focusTarget.id) {
      setActiveInviteToken(focusTarget.id);
      setSelectedId(null);
      setDetailMode('public');
      onConsumeFocusTarget?.();
    } else if (focusTarget.kind === 'hermandad' && focusTarget.id) {
      setActiveInviteToken(null);
      setSelectedId(focusTarget.id);
      setDetailMode('public');
      onConsumeFocusTarget?.();
    }
  }, [focusTarget, onConsumeFocusTarget]);

  // Subscribe detail view's live members, public wall, and caller's join request
  useEffect(() => {
    if (!selectedId) {
      setActiveMembers([]);
      setPublicWallPosts([]);
      setMyJoinRequest(null);
      return;
    }
    const unsubM = subscribeHermandadMembers(selectedId, (mList) => {
      setActiveMembers(mList);
      setMembersByHermandad((prev) => ({ ...prev, [selectedId]: mList }));
    });
    const unsubWall = subscribeHermandadWall(selectedId, true, 12, (posts) => {
      setPublicWallPosts(posts);
    });
    let unsubReq: (() => void) | undefined;
    if (user) {
      unsubReq = subscribeMyJoinRequest(selectedId, user.uid, setMyJoinRequest);
    } else {
      setMyJoinRequest(null);
    }
    return () => {
      unsubM();
      unsubWall();
      unsubReq?.();
    };
  }, [selectedId, user]);

  // Real Unilife points map per UID (merged from leaderboard + users + caller's real displayCredits)
  const pointsByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of users) {
      if (typeof u.credits === 'number') {
        map.set(u.uid, Math.max(0, Math.round(u.credits)));
      }
    }
    for (const lb of leaderboard) {
      const prev = map.get(lb.uid) || 0;
      map.set(lb.uid, Math.max(prev, Math.max(0, Math.round(lb.credits || 0))));
    }
    if (user) {
      const prev = map.get(user.uid) || 0;
      map.set(user.uid, Math.max(prev, Math.max(0, Math.round(displayCredits || 0))));
    }
    return map;
  }, [users, leaderboard, user, displayCredits]);

  const rankedList = useMemo(
    () => buildHermandadRanking(approvedList, membersByHermandad, pointsByUid),
    [approvedList, membersByHermandad, pointsByUid]
  );

  const podiumTop3 = rankedList.slice(0, 3);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rankedList.filter((item) => {
      if (!q) return true;
      const h = item.hermandad;
      return (
        h.name.toLowerCase().includes(q) ||
        h.motto.toLowerCase().includes(q) ||
        h.description.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'members') {
        if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
        return b.totalPoints - a.totalPoints;
      }
      if (sortBy === 'newest') {
        return timestampToMillis(b.hermandad.foundedAt) - timestampToMillis(a.hermandad.foundedAt);
      }
      return a.rank - b.rank;
    });
  }, [rankedList, search, sortBy]);

  const selectedRanked = useMemo(
    () => (selectedId ? rankedList.find((r) => r.hermandad.id === selectedId) || null : null),
    [selectedId, rankedList]
  );

  const myPendingCreation = useMemo(
    () => myCreatedList.find((h) => h.status === 'pending') || null,
    [myCreatedList]
  );
  const myLatestRejected = useMemo(
    () =>
      [...myCreatedList]
        .filter((h) => h.status === 'rejected')
        .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt))[0] || null,
    [myCreatedList]
  );

  const isMemberOfSelected = Boolean(
    user &&
      selectedRanked &&
      myMembership?.status === 'active' &&
      myMembership.hermandadId === selectedRanked.hermandad.id
  );

  // Force back to public view immediately if membership is revoked while viewing internal panel
  useEffect(() => {
    if (detailMode === 'internal' && !isMemberOfSelected) {
      setDetailMode('public');
    }
  }, [detailMode, isMemberOfSelected]);

  const studyFacultyKey = getStudyFacultyThemeKey(userProfile?.faculty);
  const isVerifiedStudent = Boolean(user && !isBusinessUser && (user.emailVerified || isModerator));
  const minPoints = config.minPointsToCreate;
  const userPoints = Math.max(0, Math.round(displayCredits || 0));
  const missingPoints = Math.max(0, minPoints - userPoints);
  const hasEnoughPoints = userPoints >= minPoints;
  const alreadyInHermandad = myMembership?.status === 'active';
  const hasPendingCreation = myMembership?.status === 'pending_creation' || Boolean(myPendingCreation);

  const selectedPublicMeetups = useMemo(() => {
    if (!selectedRanked) return [];
    return meetups.filter(
      (m) => m.status === 'active' && m.hermandadId === selectedRanked.hermandad.id
    );
  }, [meetups, selectedRanked]);

  // ==========================================================================
  // VIEW: DIRECT INVITE LINK PAGE (LOGO, NAME, MOTTO & JOIN BUTTON ONLY)
  // ==========================================================================
  if (activeInviteToken) {
    return (
      <HermandadInvitePage
        token={activeInviteToken}
        user={user}
        userProfile={userProfile}
        isModerator={isModerator}
        isBusinessUser={isBusinessUser}
        myMembership={myMembership}
        membershipLoaded={membershipLoaded}
        onRequireAuth={onRequireAuth}
        onJoinedHermandad={(hid) => {
          setActiveInviteToken(null);
          clearPendingHermandadInvite();
          if (typeof window !== 'undefined' && window.location.pathname !== buildTabPath('hermandades')) {
            window.history.replaceState({}, '', buildTabPath('hermandades'));
          }
          setSelectedId(hid);
          setDetailMode('internal');
        }}
        onExitInvite={() => {
          setActiveInviteToken(null);
          clearPendingHermandadInvite();
          if (typeof window !== 'undefined' && window.location.pathname !== buildTabPath('hermandades')) {
            window.history.replaceState({}, '', buildTabPath('hermandades'));
          }
        }}
        onNotify={onNotify}
      />
    );
  }

  // ==========================================================================
  // VIEW: HERMANDAD DETAIL (FICHA PÚBLICA + PANEL INTERNO PARA MIEMBROS)
  // ==========================================================================
  if (selectedRanked) {
    const h = selectedRanked.hermandad;
    const roster = sortHermandadMembers(
      activeMembers.length > 0 ? activeMembers : selectedRanked.members
    );
    const canRequestJoin =
      Boolean(user) &&
      !isBusinessUser &&
      !alreadyInHermandad &&
      !hasPendingCreation &&
      h.acceptingRequests &&
      myJoinRequest?.status !== 'pending';

    return (
      <section aria-label={`Hermandad ${h.name}`} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setDetailMode('public');
            }}
            className="min-h-[44px] px-2 -ml-2 rounded-[10px] inline-flex items-center gap-2 text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver a Hermandades</span>
          </button>

          {user && !isMemberOfSelected && (
            <button
              type="button"
              onClick={() => onReport('hermandades', h.id, h.name)}
              className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--color-error-soft)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--color-error)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reportar hermandad</span>
            </button>
          )}
        </div>

        {/* Hero Ficha Header */}
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)] overflow-hidden">
          <div
            className="h-4 sm:h-5 w-full"
            style={{
              background: `linear-gradient(90deg, ${h.primaryColor} 0%, ${h.secondaryColor} 100%)`,
            }}
          />

          <div className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <HermandadCrest
                  name={h.name}
                  logo={h.logo}
                  primaryColor={h.primaryColor}
                  secondaryColor={h.secondaryColor}
                  sizeClass="w-18 h-18 sm:w-20 sm:h-20"
                  roundedClass="rounded-[16px]"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[999px] bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-extrabold tabular-nums">
                      <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                      #{selectedRanked.rank} en el ranking
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-[999px] text-xs font-bold ${
                        h.acceptingRequests
                          ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {h.acceptingRequests ? 'Acepta solicitudes' : 'Ingreso cerrado'}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    {h.name}
                  </h1>
                  <p className="text-sm font-semibold text-[var(--text-secondary)]">
                    «{h.motto}»
                  </p>
                </div>
              </div>

              {/* Real Stats */}
              <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 sm:border-l border-[var(--border-subtle)] sm:pl-5 shrink-0">
                <div>
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Puntos</p>
                  <p className="font-display text-lg sm:text-xl font-extrabold text-[var(--accent)] tabular-nums">
                    {selectedRanked.totalPoints}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Miembros</p>
                  <p className="font-display text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                    {roster.length}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Fundada</p>
                  <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] mt-0.5">
                    {formatHermandadDate(h.foundedAt || h.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            {/* Action Bar: Member Switcher OR Join CTA */}
            <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              {isMemberOfSelected ? (
                <div className="inline-flex p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setDetailMode('public')}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-[10px] text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      detailMode === 'public'
                        ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Ficha pública
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailMode('internal')}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-[10px] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      detailMode === 'internal'
                        ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Panel interno</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  {!user ? (
                    <Button variant="primary" onClick={onRequireAuth}>
                      Inicia sesión para solicitar entrada
                    </Button>
                  ) : isBusinessUser ? (
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Las hermandades son exclusivas para estudiantes universitarios.
                    </span>
                  ) : alreadyInHermandad ? (
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Ya perteneces a <strong>{myMembership?.hermandadName}</strong> (solo una hermandad a la vez).
                    </span>
                  ) : myJoinRequest?.status === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-bold">
                        <Clock className="w-4 h-4" aria-hidden="true" />
                        Solicitud enviada · Pendiente de revisión
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await cancelJoinRequest(h.id, user.uid);
                          onNotify('Solicitud cancelada', 'info');
                        }}
                      >
                        Cancelar solicitud
                      </Button>
                    </div>
                  ) : canRequestJoin ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="primary"
                        leftIcon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
                        onClick={() => {
                          if (!isVerifiedStudent) {
                            onNotify('Verifica tu correo universitario antes de solicitar entrada.', 'info');
                            return;
                          }
                          setJoinModalOpen(true);
                        }}
                      >
                        Quiero entrar
                      </Button>
                      {myJoinRequest?.status === 'rejected' && (
                        <span className="text-xs font-semibold text-[var(--color-error)]">
                          Tu solicitud anterior fue rechazada
                          {myJoinRequest.reviewNote ? `: ${myJoinRequest.reviewNote}` : '.'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {!h.acceptingRequests
                        ? 'Esta hermandad no acepta nuevas solicitudes en este momento.'
                        : 'Tienes una creación de hermandad pendiente de aprobación.'}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-full border border-[var(--border-subtle)]"
                  style={{ backgroundColor: h.primaryColor }}
                  title={`Color principal: ${h.primaryColor}`}
                />
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-full border border-[var(--border-subtle)]"
                  style={{ backgroundColor: h.secondaryColor }}
                  title={`Color secundario: ${h.secondaryColor}`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* INTERNAL PANEL (MEMBERS ONLY) OR PUBLIC FICHA */}
        {detailMode === 'internal' && isMemberOfSelected && user && myMembership ? (
          <HermandadInternalPanel
            hermandad={h}
            members={roster}
            publicMeetups={selectedPublicMeetups}
            pointsByUid={pointsByUid}
            currentUid={user.uid}
            currentProfile={userProfile}
            currentRole={myMembership.role}
            onTogglePublicMeetupJoin={onToggleMeetupJoin}
            onNavigateProfile={onNavigateProfile}
            onLeftOrLostAccess={() => {
              setDetailMode('public');
              setSelectedId(null);
            }}
            onNotify={onNotify}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left 2 cols: Info, Rules, Selection, Public Meetups & Public Wall */}
            <div className="lg:col-span-2 space-y-4">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
                <div>
                  <h2 className="font-display font-extrabold text-lg text-[var(--text-primary)] mb-1.5">
                    Sobre la hermandad
                  </h2>
                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {h.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] mb-1.5">
                    Normas de convivencia
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                    {h.rules}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] mb-1">
                    Proceso de selección · {getSelectionProcessLabel(h.selectionProcess)}
                  </h3>
                  {h.selectionDetails ? (
                    <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                      {h.selectionDetails}
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Preséntate en tu solicitud contando tu facultad y qué te gustaría aportar.
                    </p>
                  )}
                </div>
              </div>

              {/* Public Meetups of this Hermandad */}
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                <h2 className="font-display font-extrabold text-lg text-[var(--text-primary)]">
                  Quedadas públicas ({selectedPublicMeetups.length})
                </h2>
                {selectedPublicMeetups.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Esta hermandad aún no tiene quedadas públicas activas.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedPublicMeetups.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-bold">
                            {m.category}
                          </span>
                          <span className="font-bold text-[var(--text-secondary)] tabular-nums">
                            {m.attendeesCount}/{m.maxSpots}
                          </span>
                        </div>
                        <p className="font-display font-extrabold text-sm sm:text-base text-[var(--text-primary)]">
                          {m.title}
                        </p>
                        <div className="flex flex-wrap gap-2.5 text-xs text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                            {m.datetime}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            {m.location}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => void onToggleMeetupJoin(m)}
                        >
                          Apuntarme
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Public Wall Photos & Announcements */}
              {publicWallPosts.length > 0 && (
                <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                  <h2 className="font-display font-extrabold text-lg text-[var(--text-primary)] inline-flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                    <span>Muro público y fotos</span>
                  </h2>
                  <div className="space-y-3">
                    {publicWallPosts.map((post) => {
                      const safePhoto = post.photo && isSafeImageSrc(post.photo) ? post.photo : '';
                      return (
                        <article
                          key={post.id}
                          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="font-bold text-[var(--text-primary)]">{post.authorName}</span>
                            <span>{formatHermandadDate(post.createdAt)}</span>
                          </div>
                          {post.title && (
                            <p className="font-bold text-sm text-[var(--text-primary)]">{post.title}</p>
                          )}
                          <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap">
                            {post.text}
                          </p>
                          {safePhoto && (
                            <img
                              src={safePhoto}
                              alt={post.title || `Foto de ${h.name}`}
                              loading="lazy"
                              className="w-full max-h-[300px] object-cover rounded-[10px] border border-[var(--border-subtle)]"
                            />
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Col: Public Roster with Roles */}
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3 h-fit">
              <h2 className="font-display font-extrabold text-lg text-[var(--text-primary)] inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <span>Integrantes ({roster.length})</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Hermandad mixta entre todas las facultades del Campus de Algeciras.
              </p>

              <div className="space-y-2">
                {roster.map((m) => {
                  const roleMeta = getHermandadRoleMeta(m.role);
                  const pts = pointsByUid.get(m.userId) || 0;
                  const isMe = user?.uid === m.userId;

                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => {
                        if (isMe) onNavigateProfile();
                        else setInspectedMember(m);
                      }}
                      className="w-full min-h-[52px] p-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--accent)] text-left flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      {m.photo && isSafeImageSrc(m.photo) ? (
                        <img
                          src={m.photo}
                          alt=""
                          loading="lazy"
                          className="w-9 h-9 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold flex items-center justify-center shrink-0"
                        >
                          {(m.name || 'E').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                            {m.name} {isMe ? '(Tú)' : ''}
                          </span>
                          <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                            {pts} pts
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span
                            className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${roleMeta.badgeClass}`}
                          >
                            {roleMeta.shortLabel}
                          </span>
                          <FacultyBadge faculty={m.faculty} compact />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* MODAL: JOIN REQUEST */}
        <Modal
          isOpen={joinModalOpen}
          onClose={() => setJoinModalOpen(false)}
          title={`Solicitar entrada en ${h.name}`}
          maxWidthClass="max-w-md"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user || joiningBusy) return;
              setJoiningBusy(true);
              try {
                await submitJoinRequest({
                  hermandadId: h.id,
                  userId: user.uid,
                  userName: userProfile?.name || user.displayName || 'Estudiante UCA',
                  userFaculty: userProfile?.faculty || 'ETSIA (Ingeniería)',
                  userPhoto: userProfile?.photo,
                  message: joinMessage,
                });
                setJoinMessage('');
                setJoinModalOpen(false);
                onNotify('Solicitud enviada a la hermandad. Te avisarán al revisarla.', 'success');
              } catch (err) {
                onNotify(
                  err instanceof Error ? err.message : 'No se pudo enviar tu solicitud.',
                  'error'
                );
              } finally {
                setJoiningBusy(false);
              }
            }}
            className="p-4 sm:p-5 space-y-4"
          >
            <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)] space-y-1">
              <p className="font-bold text-[var(--text-primary)]">
                Proceso: {getSelectionProcessLabel(h.selectionProcess)}
              </p>
              {h.selectionDetails && <p className="whitespace-pre-wrap">{h.selectionDetails}</p>}
            </div>

            <TextareaField
              label="Tu presentación o respuestas"
              required
              minLength={5}
              maxLength={500}
              rows={4}
              value={joinMessage}
              onChange={(e) => setJoinMessage(e.target.value)}
              placeholder="Preséntate brevemente o responde a las preguntas de acceso de la hermandad..."
            />

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setJoinModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={joiningBusy} loadingLabel="Enviando...">
                Enviar solicitud
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL: MEMBER PUBLIC SUMMARY */}
        <Modal
          isOpen={Boolean(inspectedMember)}
          onClose={() => setInspectedMember(null)}
          title="Integrante de la hermandad"
          maxWidthClass="max-w-xs"
        >
          {inspectedMember && (
            <div className="p-5 text-center space-y-3">
              {inspectedMember.photo && isSafeImageSrc(inspectedMember.photo) ? (
                <img
                  src={inspectedMember.photo}
                  alt=""
                  className="w-16 h-16 rounded-full object-cover mx-auto border-2 border-[var(--accent)]"
                />
              ) : (
                <span className="w-16 h-16 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xl font-extrabold flex items-center justify-center mx-auto">
                  {inspectedMember.name.charAt(0).toUpperCase()}
                </span>
              )}
              <div>
                <p className="font-display font-extrabold text-lg text-[var(--text-primary)]">
                  {inspectedMember.name}
                </p>
                <div className="flex items-center justify-center gap-1.5 flex-wrap mt-1">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-xs font-bold ${
                      getHermandadRoleMeta(inspectedMember.role).badgeClass
                    }`}
                  >
                    {getHermandadRoleMeta(inspectedMember.role).label}
                  </span>
                  <FacultyBadge faculty={inspectedMember.faculty} compact />
                </div>
              </div>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                <strong>{pointsByUid.get(inspectedMember.userId) || 0}</strong> puntos Unilife · Miembro desde{' '}
                {formatHermandadDate(inspectedMember.joinedAt)}
              </p>
            </div>
          )}
        </Modal>
      </section>
    );
  }

  // ==========================================================================
  // VIEW: DIRECTORY & RANKING (CAMPUS > HERMANDADES)
  // ==========================================================================
  return (
    <section aria-label="Hermandades del Campus de Algeciras" className="space-y-5 sm:space-y-6">
      {/* Campus Sub-section Switcher */}
      <div className="inline-flex p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={onNavigateAcademia}
          className="min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          <span>Academia y apuntes</span>
        </button>
        <button
          type="button"
          aria-current="page"
          className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Shield className="w-4 h-4" aria-hidden="true" />
          <span>Hermandades</span>
        </button>
      </div>

      {/* Hero Header with Thematic Motifs */}
      <div
        className={`relative overflow-hidden rounded-[16px] border p-4 sm:p-6 ${
          focusMode === 'party' ? 'party-hero-box' : 'theme-card'
        }`}
      >
        {focusMode === 'party' ? (
          <PartyConfettiOverlay variant="hero" burstKey={1} />
        ) : (
          <StudyMotifsOverlay facultyKey={studyFacultyKey} studyKey={1} isHero />
        )}

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">
              Campus Bahía de Algeciras · Mixtas entre facultades
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
              Hermandades de UniLife
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Únete o funda tu propia hermandad universitaria con estudiantes de Ingeniería,
              Enfermería y Derecho. Compartid chat privado, muro, quedadas y competid en el ranking real de puntos.
            </p>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            {!user ? (
              <Button
                variant="primary"
                size="lg"
                leftIcon={<ShieldPlus className="w-5 h-5" aria-hidden="true" />}
                onClick={onRequireAuth}
              >
                Crea tu hermandad
              </Button>
            ) : isBusinessUser ? (
              <span className="px-3.5 py-2.5 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                Solo disponible para estudiantes UCA
              </span>
            ) : alreadyInHermandad && myMembership ? (
              <div className="flex flex-col sm:items-end gap-1.5">
                <Button
                  variant="primary"
                  size="lg"
                  leftIcon={<Shield className="w-5 h-5" aria-hidden="true" />}
                  onClick={() => {
                    setSelectedId(myMembership.hermandadId);
                    setDetailMode('internal');
                  }}
                >
                  Ir a mi hermandad ({myMembership.hermandadName})
                </Button>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Ya perteneces a una hermandad (máximo 1 a la vez).
                </span>
              </div>
            ) : hasPendingCreation ? (
              <div className="px-3.5 py-2.5 rounded-[12px] border border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Tu hermandad está pendiente de aprobación</span>
              </div>
            ) : hasEnoughPoints ? (
              <Button
                variant="primary"
                size="lg"
                leftIcon={<ShieldPlus className="w-5 h-5" aria-hidden="true" />}
                onClick={() => {
                  if (!isVerifiedStudent) {
                    onNotify('Verifica primero tu correo @alum.uca.es para crear una hermandad.', 'info');
                    return;
                  }
                  setCreateModalOpen(true);
                }}
              >
                Crea tu hermandad
              </Button>
            ) : (
              <div className="flex flex-col sm:items-end gap-1.5 max-w-xs">
                <button
                  type="button"
                  disabled
                  className="min-h-[48px] px-5 py-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-sm font-bold inline-flex items-center justify-center gap-2 opacity-80 cursor-not-allowed"
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Crea tu hermandad ({minPoints} pts)</span>
                </button>
                <p className="text-xs font-semibold text-[var(--text-secondary)] sm:text-right leading-snug tabular-nums">
                  Tienes <strong>{userPoints} pts</strong> y necesitas{' '}
                  <strong>{minPoints} pts</strong> (te faltan {missingPoints}). Los puntos no se gastan.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Creator Status Banners (Pending or Rejected creation) */}
      {myPendingCreation && (
        <div className="rounded-[12px] border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <HermandadCrest
              name={myPendingCreation.name}
              logo={myPendingCreation.logo}
              primaryColor={myPendingCreation.primaryColor}
              secondaryColor={myPendingCreation.secondaryColor}
              sizeClass="w-12 h-12"
            />
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                Solicitud pendiente de moderación
              </p>
              <p className="font-display font-extrabold text-base text-[var(--text-primary)]">
                {myPendingCreation.name}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                En cuanto el moderador la apruebe, será pública y pasarás a ser presidente automáticamente.
              </p>
            </div>
          </div>
        </div>
      )}

      {!myPendingCreation && !alreadyInHermandad && myLatestRejected && (
        <div className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-4 flex items-start gap-2.5 text-xs sm:text-sm text-[var(--color-error)]">
          <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-bold">
              Tu solicitud «{myLatestRejected.name}» no fue aprobada por moderación.
            </p>
            {myLatestRejected.rejectionReason && (
              <p className="mt-0.5 text-[var(--text-primary)]">
                Motivo: {myLatestRejected.rejectionReason}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TOP 3 RANKING PODIUM (Real points sum — shown only when approved hermandades exist) */}
      {podiumTop3.length > 0 && (
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" aria-hidden="true" />
                <span>Ranking de Hermandades</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Suma real de puntos Unilife de los miembros activos de cada hermandad.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {podiumTop3.map((entry, idx) => {
              const medal =
                idx === 0
                  ? { label: '1.º', ring: 'border-amber-400 bg-amber-500/8', badge: 'bg-amber-500 text-white' }
                  : idx === 1
                  ? { label: '2.º', ring: 'border-slate-300 dark:border-slate-600 bg-slate-500/5', badge: 'bg-slate-600 text-white' }
                  : { label: '3.º', ring: 'border-orange-300 dark:border-orange-700 bg-orange-500/8', badge: 'bg-orange-600 text-white' };
              return (
                <button
                  key={entry.hermandad.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(entry.hermandad.id);
                    setDetailMode('public');
                  }}
                  className={`rounded-[12px] border-2 p-3.5 text-left transition-all hover:brightness-[0.98] cursor-pointer flex items-center gap-3 ${medal.ring}`}
                >
                  <div className="relative">
                    <HermandadCrest
                      name={entry.hermandad.name}
                      logo={entry.hermandad.logo}
                      primaryColor={entry.hermandad.primaryColor}
                      secondaryColor={entry.hermandad.secondaryColor}
                      sizeClass="w-14 h-14"
                    />
                    <span
                      className={`absolute -top-2 -left-2 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shadow-xs ${medal.badge}`}
                    >
                      {medal.label}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-extrabold text-base text-[var(--text-primary)] truncate">
                      {entry.hermandad.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {entry.hermandad.motto}
                    </p>
                    <div className="flex items-center gap-3 mt-1.5 text-xs font-bold tabular-nums">
                      <span className="text-[var(--accent)]">{entry.totalPoints} pts</span>
                      <span className="text-[var(--text-secondary)]">
                        {entry.memberCount} {entry.memberCount === 1 ? 'miembro' : 'miembros'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SEARCH & SORT CONTROLS */}
      {approvedList.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar hermandad por nombre o lema..."
              aria-label="Buscar hermandad"
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-10 pr-4 py-2 text-sm"
            />
          </div>

          <div
            role="group"
            aria-label="Ordenar hermandades"
            className="inline-flex p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] shrink-0"
          >
            {(
              [
                { id: 'points', label: 'Por puntos' },
                { id: 'members', label: 'Por miembros' },
                { id: 'newest', label: 'Recientes' },
              ] as Array<{ id: SortBy; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={sortBy === opt.id}
                onClick={() => setSortBy(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-[10px] text-xs font-bold transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* DIRECTORY LIST OR DESIGNED EMPTY STATE */}
      {loadingList ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-[12px] ds-skeleton border border-[var(--border-subtle)]" />
          ))}
        </div>
      ) : rankedList.length === 0 ? (
        <EmptyState
          icon={<Shield className="w-7 h-7" aria-hidden="true" />}
          title="Aún no hay hermandades en Algeciras"
          description={`Las hermandades son grupos mixtos entre estudiantes de todas las facultades con chat privado, muro, quedadas y ranking propio. Reúne ${minPoints} puntos Unilife (sin gastarlos) y funda la primera.`}
          actionLabel={
            !user
              ? 'Entrar para crear la primera'
              : !isBusinessUser && hasEnoughPoints && !hasPendingCreation
              ? 'Crea la primera hermandad'
              : undefined
          }
          onAction={
            !user
              ? onRequireAuth
              : !isBusinessUser && hasEnoughPoints && !hasPendingCreation
              ? () => setCreateModalOpen(true)
              : undefined
          }
        />
      ) : filteredList.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" aria-hidden="true" />}
          title="No encontramos ninguna hermandad con esa búsqueda"
          description="Prueba con otro término o limpia el buscador para ver todas las hermandades."
          actionLabel="Ver todas"
          onAction={() => setSearch('')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredList.slice(0, visibleCount).map((entry) => {
              const h = entry.hermandad;
              const isMine =
                myMembership?.status === 'active' && myMembership.hermandadId === h.id;
              return (
                <article
                  key={h.id}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col justify-between transition-all hover:border-[var(--accent)]"
                >
                  <div>
                    <div
                      className="h-2.5 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${h.primaryColor} 0%, ${h.secondaryColor} 100%)`,
                      }}
                    />
                    <div className="p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <HermandadCrest
                          name={h.name}
                          logo={h.logo}
                          primaryColor={h.primaryColor}
                          secondaryColor={h.secondaryColor}
                          sizeClass="w-14 h-14"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-extrabold text-[var(--accent)] tabular-nums">
                              #{entry.rank} Ranking
                            </span>
                            {isMine && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Tu hermandad
                              </span>
                            )}
                          </div>
                          <h3 className="font-display font-extrabold text-lg text-[var(--text-primary)] leading-snug truncate">
                            {h.name}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                            «{h.motto}»
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-center">
                        <div className="rounded-[10px] bg-[var(--bg-subtle)] py-1.5 px-1">
                          <p className="text-[10px] font-semibold text-[var(--text-secondary)]">Puntos</p>
                          <p className="text-xs sm:text-sm font-extrabold text-[var(--accent)] tabular-nums">
                            {entry.totalPoints}
                          </p>
                        </div>
                        <div className="rounded-[10px] bg-[var(--bg-subtle)] py-1.5 px-1">
                          <p className="text-[10px] font-semibold text-[var(--text-secondary)]">Miembros</p>
                          <p className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                            {entry.memberCount}
                          </p>
                        </div>
                        <div className="rounded-[10px] bg-[var(--bg-subtle)] py-1.5 px-1">
                          <p className="text-[10px] font-semibold text-[var(--text-secondary)]">Fundada</p>
                          <p className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                            {formatHermandadDate(h.foundedAt || h.createdAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center gap-2">
                    <Button
                      variant={isMine ? 'primary' : 'secondary'}
                      size="sm"
                      fullWidth
                      onClick={() => {
                        setSelectedId(h.id);
                        setDetailMode(isMine ? 'internal' : 'public');
                      }}
                    >
                      {isMine ? 'Abrir panel interno' : 'Ver ficha pública'}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredList.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                onClick={() => setVisibleCount((prev) => prev + 12)}
              >
                Mostrar más hermandades
              </Button>
            </div>
          )}
        </>
      )}

      {/* Info Footer about Points */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Para fundar una hermandad se requiere tener al menos{' '}
          <strong className="text-[var(--text-primary)] tabular-nums">{minPoints} puntos Unilife</strong>{' '}
          (fijado por moderación). Los puntos son reputación: nunca se gastan ni se restan.
        </span>
      </div>

      {/* CREATE MODAL */}
      {user && (
        <HermandadCreateModal
          isOpen={createModalOpen}
          creatorUid={user.uid}
          creatorName={userProfile?.name || user.displayName || 'Estudiante UCA'}
          creatorPoints={userPoints}
          minPointsRequired={minPoints}
          onClose={() => setCreateModalOpen(false)}
          onCreated={() => {}}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}

export default HermandadesSection;
