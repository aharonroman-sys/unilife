import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  Globe,
  History,
  Instagram,
  Link2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Newspaper,
  Plus,
  Power,
  RefreshCw,
  Save,
  Settings,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  HERMANDAD_COLOR_PRESETS,
  HERMANDAD_ROLES,
  HERMANDAD_SELECTION_PROCESSES,
  buildInviteShareText,
  buildWhatsAppInviteShareUrl,
  formatHermandadDate,
  getHermandadRoleMeta,
  isSafeImageSrc,
  pickPresidencySuccessor,
  sortHermandadMembers,
} from '../lib/hermandadUtils';
import { buildHermandadInviteUrl } from '../lib/routing';
import { uploadPhotoSmart } from '../lib/imageUtils';
import { createMeetup } from '../services/firestoreService';
import {
  changeMemberRole,
  createHermandadPrivateMeetup,
  createHermandadWallPost,
  createOrRegenerateHermandadInvite,
  deleteHermandadPrivateMeetup,
  deleteHermandadWallPost,
  kickMemberFromHermandad,
  leaveHermandad,
  reviewJoinRequest,
  revokeHermandadInvite,
  subscribeHermandadInviteLogs,
  subscribeHermandadJoinRequests,
  subscribeHermandadPrivateInvite,
  subscribeHermandadPrivateMeetups,
  subscribeHermandadWall,
  toggleHermandadInviteActive,
  toggleHermandadPrivateMeetupJoin,
  transferPresidency,
  updateHermandadFicha,
} from '../services/hermandadesService';
import type {
  Hermandad,
  HermandadInviteLog,
  HermandadJoinRequest,
  HermandadMember,
  HermandadPrivateInvitePointer,
  HermandadPrivateMeetup,
  HermandadRole,
  HermandadSelectionProcess,
  HermandadWallPost,
  Meetup,
  MeetupCategory,
  UserProfile,
} from '../types/unilife';
import { FacultyBadge } from './FacultyBadge';
import { SquareLogoUploader } from './HermandadLogoAvatar';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { Button, InputField, SelectField, TextareaField } from './ui';

const LazyHermandadChatPanel = lazy(() => import('./HermandadChatPanel'));

interface HermandadInternalPanelProps {
  hermandad: Hermandad;
  members: HermandadMember[];
  publicMeetups: Meetup[];
  pointsByUid: Map<string, number>;
  currentUid: string;
  currentProfile: UserProfile | null;
  currentRole: HermandadRole;
  onTogglePublicMeetupJoin: (meetup: Meetup) => Promise<void>;
  onNavigateProfile?: () => void;
  onLeftOrLostAccess: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type InternalTab = 'chat' | 'wall' | 'members' | 'invite' | 'settings';

function formatInviteTimestamp(ts: unknown): string {
  if (!ts || typeof ts !== 'object') return 'Reciente';
  const obj = ts as { toMillis?: () => number; seconds?: number };
  const ms =
    typeof obj.toMillis === 'function'
      ? obj.toMillis()
      : typeof obj.seconds === 'number'
      ? obj.seconds * 1000
      : 0;
  if (!ms) return 'Reciente';
  return new Date(ms).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const MEETUP_CATEGORIES: MeetupCategory[] = [
  'Tardeo / Cañas',
  'Deporte',
  'Grupo de estudio',
  'Gaming / Juegos de mesa',
  'Playa / Escapada',
];

export function HermandadInternalPanel({
  hermandad,
  members,
  publicMeetups,
  pointsByUid,
  currentUid,
  currentProfile,
  currentRole,
  onTogglePublicMeetupJoin,
  onNavigateProfile,
  onLeftOrLostAccess,
  onNotify,
}: HermandadInternalPanelProps) {
  const isPresident = currentRole === 'presidente' && hermandad.presidentUid === currentUid;
  const isOfficer = isPresident || currentRole === 'vicepresidente';

  const [subTab, setSubTab] = useState<InternalTab>('chat');

  // Wall & Private Meetups state
  const [wallPosts, setWallPosts] = useState<HermandadWallPost[]>([]);
  const [wallPageSize, setWallPageSize] = useState(20);
  const [wallHasMore, setWallHasMore] = useState(false);
  const [privateMeetups, setPrivateMeetups] = useState<HermandadPrivateMeetup[]>([]);

  const [postTitle, setPostTitle] = useState('');
  const [postText, setPostText] = useState('');
  const [postPhoto, setPostPhoto] = useState('');
  const [postVisibility, setPostVisibility] = useState<'members' | 'public'>('members');
  const [postingWall, setPostingWall] = useState(false);

  // Create Hermandad Meetup modal
  const [meetupModalOpen, setMeetupModalOpen] = useState(false);
  const [mTitle, setMTitle] = useState('');
  const [mCategory, setMCategory] = useState<MeetupCategory>('Tardeo / Cañas');
  const [mDatetime, setMDatetime] = useState('');
  const [mLocation, setMLocation] = useState('');
  const [mMaxSpots, setMMaxSpots] = useState(12);
  const [mDescription, setMDescription] = useState('');
  const [mVisibility, setMVisibility] = useState<'public' | 'members'>('public');
  const [creatingMeetup, setCreatingMeetup] = useState(false);

  // Join requests (officers only)
  const [joinRequests, setJoinRequests] = useState<HermandadJoinRequest[]>([]);
  const [reviewNoteByUid, setReviewNoteByUid] = useState<Record<string, string>>({});
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Member management confirmations
  const [kickTarget, setKickTarget] = useState<HermandadMember | null>(null);
  const [transferTarget, setTransferTarget] = useState<HermandadMember | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Direct Invite Link state
  const [invitePointer, setInvitePointer] = useState<HermandadPrivateInvitePointer | null>(null);
  const [inviteLoading, setInviteLoading] = useState(true);
  const [inviteLogs, setInviteLogs] = useState<HermandadInviteLog[]>([]);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [confirmRegenOpen, setConfirmRegenOpen] = useState(false);
  const [confirmRevokeOpen, setConfirmRevokeOpen] = useState(false);

  // Ficha edit form (officers)
  const [editName, setEditName] = useState(hermandad.name);
  const [editLogo, setEditLogo] = useState(hermandad.logo);
  const [editMotto, setEditMotto] = useState(hermandad.motto);
  const [editPrimary, setEditPrimary] = useState(hermandad.primaryColor);
  const [editSecondary, setEditSecondary] = useState(hermandad.secondaryColor);
  const [editDesc, setEditDesc] = useState(hermandad.description);
  const [editRules, setEditRules] = useState(hermandad.rules);
  const [editSelProcess, setEditSelProcess] = useState<HermandadSelectionProcess>(
    hermandad.selectionProcess
  );
  const [editSelDetails, setEditSelDetails] = useState(hermandad.selectionDetails || '');
  const [editAccepting, setEditAccepting] = useState(hermandad.acceptingRequests);
  const [savingFicha, setSavingFicha] = useState(false);

  useEffect(() => {
    setEditName(hermandad.name);
    setEditLogo(hermandad.logo);
    setEditMotto(hermandad.motto);
    setEditPrimary(hermandad.primaryColor);
    setEditSecondary(hermandad.secondaryColor);
    setEditDesc(hermandad.description);
    setEditRules(hermandad.rules);
    setEditSelProcess(hermandad.selectionProcess);
    setEditSelDetails(hermandad.selectionDetails || '');
    setEditAccepting(hermandad.acceptingRequests);
  }, [hermandad]);

  useEffect(() => {
    const unsubWall = subscribeHermandadWall(
      hermandad.id,
      false,
      wallPageSize,
      (items, more) => {
        setWallPosts(items);
        setWallHasMore(more);
      },
      (err) => {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code.includes('permission-denied')) onLeftOrLostAccess();
      }
    );

    const unsubPrivateMeetups = subscribeHermandadPrivateMeetups(
      hermandad.id,
      setPrivateMeetups,
      (err) => {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code.includes('permission-denied')) onLeftOrLostAccess();
      }
    );

    const unsubInvite = subscribeHermandadPrivateInvite(
      hermandad.id,
      (ptr) => {
        setInvitePointer(ptr);
        setInviteLoading(false);
      },
      () => {
        setInviteLoading(false);
      }
    );

    const unsubInviteLogs = subscribeHermandadInviteLogs(hermandad.id, setInviteLogs);

    let unsubReqs: (() => void) | undefined;
    if (isOfficer) {
      unsubReqs = subscribeHermandadJoinRequests(hermandad.id, setJoinRequests);
    } else {
      setJoinRequests([]);
    }

    return () => {
      unsubWall();
      unsubPrivateMeetups();
      unsubInvite();
      unsubInviteLogs();
      unsubReqs?.();
    };
  }, [hermandad.id, wallPageSize, isOfficer, onLeftOrLostAccess]);

  const sortedMembers = sortHermandadMembers(members);
  const pendingRequests = joinRequests.filter((r) => r.status === 'pending');
  const successorPreview = isPresident ? pickPresidencySuccessor(members, currentUid) : null;

  const handlePublishWallPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postText.trim() || postingWall) return;
    setPostingWall(true);
    try {
      let uploadedPhoto = postPhoto;
      if (postPhoto && postPhoto.startsWith('data:image/')) {
        uploadedPhoto = await uploadPhotoSmart('hermandades_wall', currentUid, postPhoto);
      }
      await createHermandadWallPost({
        hermandadId: hermandad.id,
        userId: currentUid,
        authorName: currentProfile?.name || 'Estudiante UCA',
        authorRole: currentRole,
        authorPhoto: currentProfile?.photo,
        visibility: postVisibility,
        title: postTitle,
        text: postText,
        photo: uploadedPhoto,
      });
      setPostTitle('');
      setPostText('');
      setPostPhoto('');
      onNotify(
        postVisibility === 'public'
          ? 'Publicación añadida al muro y visible en la ficha pública'
          : 'Aviso publicado en el muro interno de miembros',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo publicar en el muro.',
        'error'
      );
    } finally {
      setPostingWall(false);
    }
  };

  const handleCreateHermandadMeetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingMeetup) return;
    setCreatingMeetup(true);
    try {
      if (mVisibility === 'public') {
        await createMeetup({
          title: mTitle,
          category: mCategory,
          datetime: mDatetime,
          location: mLocation,
          maxSpots: mMaxSpots,
          description: mDescription,
          userId: currentUid,
          creatorName: currentProfile?.name || 'Estudiante UCA',
          authorFaculty: currentProfile?.faculty,
          hermandadId: hermandad.id,
          hermandadName: hermandad.name,
          hermandadLogo: hermandad.logo,
          hermandadColor: hermandad.primaryColor,
        });
        onNotify('Quedada pública creada con el logo de tu hermandad', 'success');
      } else {
        await createHermandadPrivateMeetup({
          hermandadId: hermandad.id,
          title: mTitle,
          category: mCategory,
          datetime: mDatetime,
          location: mLocation,
          maxSpots: mMaxSpots,
          description: mDescription,
          userId: currentUid,
          creatorName: currentProfile?.name || 'Estudiante UCA',
        });
        onNotify('Quedada interna (solo miembros) creada', 'success');
      }
      setMTitle('');
      setMDatetime('');
      setMLocation('');
      setMDescription('');
      setMeetupModalOpen(false);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo crear la quedada.',
        'error'
      );
    } finally {
      setCreatingMeetup(false);
    }
  };

  const handleSaveFicha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfficer || savingFicha) return;
    setSavingFicha(true);
    try {
      let uploadedLogo = editLogo;
      if (editLogo && editLogo.startsWith('data:image/')) {
        uploadedLogo = await uploadPhotoSmart('hermandades', currentUid, editLogo);
      }
      const res = await updateHermandadFicha(hermandad, {
        requestedName: editName,
        logo: uploadedLogo,
        motto: editMotto,
        primaryColor: editPrimary,
        secondaryColor: editSecondary,
        description: editDesc,
        rules: editRules,
        selectionProcess: editSelProcess,
        selectionDetails: editSelDetails,
        acceptingRequests: editAccepting,
      });
      onNotify(
        res.nameChangeRequested
          ? 'Ficha guardada. El cambio de nombre ha quedado pendiente de aprobación del moderador.'
          : 'Ficha de la hermandad actualizada correctamente.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios.',
        'error'
      );
    } finally {
      setSavingFicha(false);
    }
  };

  const activeInviteUrl =
    invitePointer?.isActive && invitePointer.token
      ? buildHermandadInviteUrl(invitePointer.token)
      : '';

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyInviteLink = async () => {
    if (!activeInviteUrl) return;
    const ok = await copyTextToClipboard(activeInviteUrl);
    if (ok) {
      setCopiedInvite(true);
      onNotify('Enlace de invitación copiado al portapapeles', 'success');
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } else {
      onNotify('No se pudo copiar automáticamente. Cópialo desde el campo de texto.', 'info');
    }
  };

  const handleShareInstagram = async () => {
    if (!activeInviteUrl) return;
    const shareText = buildInviteShareText(hermandad.name, activeInviteUrl);
    await copyTextToClipboard(activeInviteUrl);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Invitación a ${hermandad.name} · UniLife`,
          text: shareText,
          url: activeInviteUrl,
        });
        return;
      } catch {
        // User cancelled or WebView blocked share; fall back cleanly to Instagram link + clipboard
      }
    }
    onNotify(
      'Enlace copiado al portapapeles: pégalo en tu DM, bio o sticker de enlace en Instagram.',
      'success'
    );
    window.open('https://www.instagram.com/direct/inbox/', '_blank', 'noopener,noreferrer');
  };

  const handleGenerateOrRegenerateInvite = async () => {
    if (!isOfficer || inviteBusy) return;
    setInviteBusy(true);
    try {
      await createOrRegenerateHermandadInvite(
        hermandad,
        currentUid,
        invitePointer?.token || undefined
      );
      setConfirmRegenOpen(false);
      onNotify(
        invitePointer?.token
          ? 'Nuevo enlace generado. El enlace anterior ha quedado invalidado.'
          : 'Enlace de invitación activado correctamente.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo generar el enlace de invitación.',
        'error'
      );
    } finally {
      setInviteBusy(false);
    }
  };

  const handleToggleInvite = async () => {
    if (!isOfficer || inviteBusy) return;
    setInviteBusy(true);
    try {
      const nextActive = !(invitePointer?.isActive && Boolean(invitePointer?.token));
      await toggleHermandadInviteActive(hermandad, invitePointer, nextActive, currentUid);
      onNotify(
        nextActive
          ? 'Enlace de invitación activado.'
          : 'Enlace de invitación desactivado temporalmente.',
        'info'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado del enlace.',
        'error'
      );
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRevokeInvite = async () => {
    if (!isOfficer || inviteBusy) return;
    setInviteBusy(true);
    try {
      await revokeHermandadInvite(hermandad, invitePointer, currentUid);
      setConfirmRevokeOpen(false);
      onNotify('Enlace revocado. Ya nadie podrá unirse con el enlace anterior.', 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo revocar el enlace.',
        'error'
      );
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Internal Panel Sub-navigation */}
      <div
        role="tablist"
        aria-label="Panel interno de la hermandad"
        className="flex overflow-x-auto no-scrollbar p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] gap-1"
      >
        {(
          [
            { id: 'chat', label: 'Chat privado', icon: MessageCircle },
            { id: 'wall', label: 'Muro y quedadas', icon: Newspaper },
            {
              id: 'members',
              label: `Integrantes (${sortedMembers.length})`,
              icon: Users,
              badge: isOfficer && pendingRequests.length > 0 ? pendingRequests.length : undefined,
            },
            { id: 'invite', label: 'Invitar', icon: Link2 },
            { id: 'settings', label: isOfficer ? 'Editar y salir' : 'Salir', icon: Settings },
          ] as Array<{
            id: InternalTab;
            label: string;
            icon: typeof MessageCircle;
            badge?: number;
          }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.badge ? (
                <span className="px-1.5 py-0.5 rounded-[999px] bg-[#BE123C] text-white text-[10px] font-extrabold tabular-nums">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PRIVATE CHAT (LAZY LOADED) */}
      {subTab === 'chat' && (
        <Suspense
          fallback={
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-3">
              <div className="h-6 w-48 rounded ds-skeleton" />
              <div className="h-64 rounded-[12px] ds-skeleton" />
            </div>
          }
        >
          <LazyHermandadChatPanel
            hermandadId={hermandad.id}
            hermandadName={hermandad.name}
            currentUid={currentUid}
            currentName={currentProfile?.name || 'Estudiante UCA'}
            currentRole={currentRole}
            currentPhoto={currentProfile?.photo}
            currentFaculty={currentProfile?.faculty}
            isPresident={isPresident}
            onAccessLost={onLeftOrLostAccess}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {/* TAB 2: INTERNAL WALL & HERMANDAD MEETUPS */}
      {subTab === 'wall' && (
        <div className="space-y-5">
          {/* Hermandad Meetups Bar */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)]">
                  Quedadas de {hermandad.name}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Elige al crearla si es pública (aparece en Quedadas con vuestro logo) o solo para miembros.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                onClick={() => setMeetupModalOpen(true)}
              >
                Nueva quedada
              </Button>
            </div>

            {privateMeetups.length === 0 && publicMeetups.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-3 text-center bg-[var(--bg-subtle)] rounded-[12px]">
                Aún no hay quedadas activas de la hermandad. ¡Propón la primera!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {privateMeetups
                  .filter((m) => m.status === 'active')
                  .map((m) => {
                    const joined = (m.attendeeUids || []).includes(currentUid);
                    const canDelete = m.userId === currentUid || isOfficer;
                    return (
                      <div
                        key={m.id}
                        className="rounded-[12px] border border-[var(--accent-border)] bg-[var(--bg-subtle)] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[999px] bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--accent)]">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Solo miembros</span>
                          </span>
                          <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                            {m.attendeesCount}/{m.maxSpots}
                          </span>
                        </div>
                        <p className="font-display font-extrabold text-sm sm:text-base text-[var(--text-primary)]">
                          {m.title}
                        </p>
                        <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            {m.datetime}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            {m.location}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">{m.description}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            size="sm"
                            variant={joined ? 'danger' : 'primary'}
                            onClick={async () => {
                              try {
                                const res = await toggleHermandadPrivateMeetupJoin(m, currentUid);
                                onNotify(
                                  res === 'joined' ? 'Te has apuntado a la quedada interna' : 'Has salido de la quedada',
                                  'info'
                                );
                              } catch (err) {
                                onNotify(
                                  err instanceof Error ? err.message : 'No se pudo actualizar tu plaza.',
                                  'error'
                                );
                              }
                            }}
                          >
                            {joined ? 'Salir de la quedada' : 'Apuntarme'}
                          </Button>
                          {canDelete && (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Eliminar quedada interna"
                              onClick={async () => {
                                await deleteHermandadPrivateMeetup(hermandad.id, m.id);
                                onNotify('Quedada interna eliminada', 'info');
                              }}
                            >
                              <Trash2 className="w-4 h-4 text-[var(--color-error)]" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                {publicMeetups.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] text-[11px] font-bold">
                        <Globe className="w-3 h-3" aria-hidden="true" />
                        <span>Pública en Quedadas</span>
                      </span>
                      <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                        {m.attendeesCount}/{m.maxSpots}
                      </span>
                    </div>
                    <p className="font-display font-extrabold text-sm sm:text-base text-[var(--text-primary)]">
                      {m.title}
                    </p>
                    <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        {m.datetime}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        {m.location}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{m.description}</p>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void onTogglePublicMeetupJoin(m)}
                    >
                      Apuntarme / gestionar plaza
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Wall Post Composer */}
          <form
            onSubmit={handlePublishWallPost}
            className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
          >
            <h3 className="font-display font-extrabold text-base text-[var(--text-primary)]">
              Publicar aviso o foto en el muro
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label="Título (opcional)"
                maxLength={120}
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Ej. Foto del torneo / Aviso reunión"
              />
              <SelectField
                label="Visibilidad"
                value={postVisibility}
                onChange={(e) => setPostVisibility(e.target.value as 'members' | 'public')}
              >
                <option value="members">Solo miembros (muro interno privado)</option>
                <option value="public">Público (visible en la ficha pública)</option>
              </SelectField>
            </div>

            <TextareaField
              label="Mensaje"
              required
              minLength={2}
              maxLength={800}
              rows={3}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder="Comparte un aviso, resumen o foto con la hermandad..."
            />

            <PhotoPicker
              label="Foto adjunta (opcional)"
              value={postPhoto}
              onChange={setPostPhoto}
              onNotify={onNotify}
            />

            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={postingWall} loadingLabel="Publicando...">
                Publicar en el muro
              </Button>
            </div>
          </form>

          {/* Wall Feed */}
          <div className="space-y-3">
            {wallPosts.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-secondary)]">
                Todavía no hay publicaciones en el muro.
              </div>
            ) : (
              wallPosts.map((post) => {
                const roleMeta = getHermandadRoleMeta(post.authorRole);
                const canDelete = post.userId === currentUid || isOfficer;
                const safePhoto = post.photo && isSafeImageSrc(post.photo) ? post.photo : '';
                return (
                  <article
                    key={post.id}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--text-primary)]">{post.authorName}</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${roleMeta.badgeClass}`}>
                          {roleMeta.shortLabel}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            post.visibility === 'public'
                              ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {post.visibility === 'public' ? (
                            <>
                              <Globe className="w-3 h-3" aria-hidden="true" /> Público
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" aria-hidden="true" /> Solo miembros
                            </>
                          )}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {formatHermandadDate(post.createdAt)}
                        </span>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          aria-label="Eliminar publicación"
                          onClick={async () => {
                            await deleteHermandadWallPost(hermandad.id, post.id);
                            onNotify('Publicación eliminada', 'info');
                          }}
                          className="min-w-[36px] min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--color-error)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {post.title && (
                      <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                        {post.title}
                      </h4>
                    )}
                    <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                      {post.text}
                    </p>
                    {safePhoto && (
                      <div className="rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] max-h-[360px]">
                        <img
                          src={safePhoto}
                          alt={post.title || 'Foto del muro de la hermandad'}
                          loading="lazy"
                          className="w-full h-full max-h-[360px] object-cover"
                        />
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {wallHasMore && (
              <div className="flex justify-center">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setWallPageSize((prev) => prev + 20)}
                >
                  Cargar más publicaciones
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MEMBERS, ROLES & JOIN REQUESTS */}
      {subTab === 'members' && (
        <div className="space-y-5">
          {/* Pending Join Requests (President & Vicepresident) */}
          {isOfficer && (
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-base text-[var(--text-primary)] inline-flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  <span>Solicitudes de ingreso ({pendingRequests.length})</span>
                </h3>
              </div>

              {pendingRequests.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-[12px] p-3 text-center">
                  No hay solicitudes de ingreso pendientes ahora mismo.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {req.userName}
                          </span>
                          <FacultyBadge faculty={req.userFaculty} compact />
                        </div>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {formatHermandadDate(req.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-[var(--text-primary)] bg-[var(--bg-card)] rounded-[10px] border border-[var(--border-subtle)] p-2.5 whitespace-pre-wrap">
                        {req.message}
                      </p>

                      <input
                        type="text"
                        maxLength={300}
                        value={reviewNoteByUid[req.userId] || ''}
                        onChange={(e) =>
                          setReviewNoteByUid((prev) => ({ ...prev, [req.userId]: e.target.value }))
                        }
                        placeholder="Nota opcional para el solicitante..."
                        className="w-full min-h-[40px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                      />

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          loading={busyActionId === `acc-${req.userId}`}
                          leftIcon={<Check className="w-4 h-4" aria-hidden="true" />}
                          onClick={async () => {
                            setBusyActionId(`acc-${req.userId}`);
                            try {
                              await reviewJoinRequest(
                                hermandad,
                                req,
                                'accepted',
                                currentUid,
                                reviewNoteByUid[req.userId]
                              );
                              onNotify(`${req.userName} ya forma parte de ${hermandad.name}`, 'success');
                            } catch (err) {
                              onNotify(
                                err instanceof Error ? err.message : 'No se pudo aceptar la solicitud.',
                                'error'
                              );
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                        >
                          Aceptar
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busyActionId === `rej-${req.userId}`}
                          leftIcon={<X className="w-4 h-4" aria-hidden="true" />}
                          onClick={async () => {
                            setBusyActionId(`rej-${req.userId}`);
                            try {
                              await reviewJoinRequest(
                                hermandad,
                                req,
                                'rejected',
                                currentUid,
                                reviewNoteByUid[req.userId]
                              );
                              onNotify('Solicitud rechazada', 'info');
                            } catch {
                              onNotify('No se pudo rechazar la solicitud.', 'error');
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                        >
                          Rechazar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Member Roster & President Controls */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
            <h3 className="font-display font-extrabold text-base text-[var(--text-primary)]">
              Integrantes ({sortedMembers.length})
            </h3>

            <div className="space-y-2.5">
              {sortedMembers.map((member) => {
                const roleMeta = getHermandadRoleMeta(member.role);
                const isSelf = member.userId === currentUid;
                const memberPoints = pointsByUid.get(member.userId) || 0;
                const canManageTarget = isPresident && !isSelf && member.role !== 'presidente';

                return (
                  <div
                    key={member.userId}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {member.photo && isSafeImageSrc(member.photo) ? (
                        <img
                          src={member.photo}
                          alt=""
                          loading="lazy"
                          className="w-10 h-10 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-10 h-10 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-extrabold text-sm flex items-center justify-center shrink-0"
                        >
                          {(member.name || 'E').charAt(0).toUpperCase()}
                        </span>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isSelf && onNavigateProfile ? (
                            <button
                              type="button"
                              onClick={onNavigateProfile}
                              className="text-sm font-bold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {member.name} (Tú)
                            </button>
                          ) : (
                            <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {member.name}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${roleMeta.badgeClass}`}
                          >
                            {roleMeta.label}
                          </span>
                          {member.joinedVia === 'invite' && (
                            <span className="px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold inline-flex items-center gap-1">
                              <Link2 className="w-3 h-3" aria-hidden="true" />
                              Por invitación
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <FacultyBadge faculty={member.faculty} compact />
                          <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                            {memberPoints} pts Unilife
                          </span>
                        </div>
                      </div>
                    </div>

                    {canManageTarget && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Cambiar rol de ${member.name}`}
                          value={member.role}
                          disabled={busyActionId === `role-${member.userId}`}
                          onChange={async (e) => {
                            const nextRole = e.target.value as Exclude<HermandadRole, 'presidente'>;
                            setBusyActionId(`role-${member.userId}`);
                            try {
                              await changeMemberRole(hermandad.id, member.userId, nextRole, currentUid);
                              onNotify(`Rol de ${member.name} actualizado`, 'success');
                            } catch (err) {
                              onNotify(
                                err instanceof Error ? err.message : 'No se pudo cambiar el rol.',
                                'error'
                              );
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                          className="min-h-[44px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-bold"
                        >
                          {HERMANDAD_ROLES.filter((r) => r.id !== 'presidente').map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>

                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Crown className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />}
                          onClick={() => setTransferTarget(member)}
                        >
                          Traspasar
                        </Button>

                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<UserMinus className="w-3.5 h-3.5" aria-hidden="true" />}
                          onClick={() => setKickTarget(member)}
                        >
                          Expulsar
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INVITACIONES DIRECTAS (COMPARTIR, GESTIÓN Y REGISTRO) */}
      {subTab === 'invite' && (
        <div className="space-y-5">
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] inline-flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                    <span>Enlace de invitación directo</span>
                  </h3>
                  {!inviteLoading && (
                    <span
                      className={`px-2.5 py-0.5 rounded-[999px] text-xs font-bold ${
                        activeInviteUrl
                          ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                          : invitePointer?.status === 'disabled'
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {activeInviteUrl
                        ? 'Activo'
                        : invitePointer?.status === 'disabled'
                        ? 'Desactivado'
                        : invitePointer?.status === 'revoked'
                        ? 'Revocado'
                        : 'Sin generar'}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  Cualquier estudiante verificado de la UCA que entre con este enlace podrá unirse
                  directamente a <strong>{hermandad.name}</strong> sin responder preguntas ni
                  esperar aprobación. El enlace no muestra el chat ni el muro antes de unirse.
                </p>
              </div>
            </div>

            {inviteLoading ? (
              <div className="h-12 rounded-[12px] ds-skeleton" />
            ) : activeInviteUrl ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeInviteUrl}
                    aria-label="Enlace único de invitación a la hermandad"
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs sm:text-sm font-mono text-[var(--text-primary)] select-all"
                  />
                  <Button
                    variant="primary"
                    onClick={handleCopyInviteLink}
                    leftIcon={
                      copiedInvite ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      )
                    }
                    className="shrink-0"
                  >
                    {copiedInvite ? 'Copiado' : 'Copiar enlace'}
                  </Button>
                </div>

                {/* Share actions: WhatsApp, Instagram, Copy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={buildWhatsAppInviteShareUrl(hermandad.name, activeInviteUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Compartir por WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleShareInstagram}
                    className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[#C81E5A] hover:bg-[#A6174B] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Instagram className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Compartir por Instagram</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {invitePointer?.status === 'disabled'
                    ? 'El enlace de invitación está desactivado temporalmente. Nadie puede usarlo hasta que se reactive.'
                    : invitePointer?.status === 'revoked'
                    ? 'El enlace anterior fue revocado. Genera uno nuevo cuando quieras volver a invitar.'
                    : 'Esta hermandad aún no tiene un enlace de invitación activo.'}
                </p>
                {isOfficer && (
                  <Button
                    variant="primary"
                    loading={inviteBusy}
                    loadingLabel="Activando..."
                    leftIcon={<Link2 className="w-4 h-4" aria-hidden="true" />}
                    onClick={
                      invitePointer?.status === 'disabled' && invitePointer.token
                        ? handleToggleInvite
                        : handleGenerateOrRegenerateInvite
                    }
                    className="shrink-0"
                  >
                    {invitePointer?.status === 'disabled' && invitePointer.token
                      ? 'Reactivar enlace'
                      : 'Generar enlace'}
                  </Button>
                )}
              </div>
            )}

            {/* Officer Management Controls: Disable / Regenerate / Revoke */}
            {isOfficer && invitePointer?.token && (
              <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={inviteBusy}
                  leftIcon={<Power className="w-4 h-4" aria-hidden="true" />}
                  onClick={handleToggleInvite}
                >
                  {invitePointer.isActive ? 'Desactivar enlace' : 'Activar enlace'}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  disabled={inviteBusy}
                  leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                  onClick={() => setConfirmRegenOpen(true)}
                >
                  Regenerar enlace
                </Button>

                <Button
                  size="sm"
                  variant="danger"
                  disabled={inviteBusy}
                  leftIcon={<ShieldOff className="w-4 h-4" aria-hidden="true" />}
                  onClick={() => setConfirmRevokeOpen(true)}
                >
                  Revocar enlace
                </Button>
              </div>
            )}
          </div>

          {/* Audit Log: Who Joined by Invite and When */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-base text-[var(--text-primary)] inline-flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <span>Ingresos por invitación ({inviteLogs.length})</span>
              </h3>
            </div>

            {inviteLogs.length === 0 ? (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Todavía no ha entrado nadie usando el enlace de invitación. Cuando alguien se una,
                aparecerá aquí con su nombre y fecha exacta.
              </p>
            ) : (
              <div className="space-y-2">
                {inviteLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {log.userPhoto && isSafeImageSrc(log.userPhoto) ? (
                        <img
                          src={log.userPhoto}
                          alt=""
                          loading="lazy"
                          className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-extrabold text-xs flex items-center justify-center shrink-0"
                        >
                          {(log.userName || 'E').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                          {log.userName}
                        </p>
                        <FacultyBadge faculty={log.userFaculty} compact />
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0 tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{formatInviteTimestamp(log.joinedAt)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: EDIT FICHA (OFFICERS) & LEAVE HERMANDAD (ALL MEMBERS) */}
      {subTab === 'settings' && (
        <div className="space-y-5">
          {isOfficer && (
            <form
              onSubmit={handleSaveFicha}
              className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
            >
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)]">
                Editar ficha de la hermandad
              </h3>

              {hermandad.pendingNameStatus === 'pending' && hermandad.pendingName && (
                <div className="rounded-[12px] border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                  Cambio de nombre solicitado a <strong>«{hermandad.pendingName}»</strong> pendiente de aprobación por moderación.
                </div>
              )}

              {hermandad.pendingNameStatus === 'rejected' && hermandad.pendingNameRejectionReason && (
                <div className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
                  El cambio de nombre anterior fue rechazado: {hermandad.pendingNameRejectionReason}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <InputField
                  label="Nombre (si lo cambias requiere aprobación del moderador)"
                  required
                  minLength={3}
                  maxLength={60}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
                <InputField
                  label="Lema"
                  required
                  minLength={3}
                  maxLength={120}
                  value={editMotto}
                  onChange={(e) => setEditMotto(e.target.value)}
                />
              </div>

              <SquareLogoUploader
                value={editLogo}
                name={editName}
                primaryColor={editPrimary}
                secondaryColor={editSecondary}
                onChange={setEditLogo}
                onNotify={onNotify}
              />

              <div className="space-y-2">
                <span className="block text-xs font-bold text-[var(--text-secondary)]">
                  Colores de la hermandad
                </span>
                <div className="flex flex-wrap gap-2">
                  {HERMANDAD_COLOR_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => {
                        setEditPrimary(p.primary);
                        setEditSecondary(p.secondary);
                      }}
                      className="min-h-[40px] px-3 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{
                          background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)`,
                        }}
                      />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center justify-between px-3 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold">
                    <span>Principal</span>
                    <input
                      type="color"
                      value={editPrimary}
                      onChange={(e) => setEditPrimary(e.target.value.toUpperCase())}
                      className="w-8 h-8 border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between px-3 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold">
                    <span>Secundario</span>
                    <input
                      type="color"
                      value={editSecondary}
                      onChange={(e) => setEditSecondary(e.target.value.toUpperCase())}
                      className="w-8 h-8 border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <TextareaField
                label="Descripción"
                required
                minLength={10}
                maxLength={800}
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />

              <TextareaField
                label="Normas de la hermandad"
                required
                minLength={5}
                maxLength={1200}
                rows={3}
                value={editRules}
                onChange={(e) => setEditRules(e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <SelectField
                  label="Proceso de selección"
                  value={editSelProcess}
                  onChange={(e) => setEditSelProcess(e.target.value as HermandadSelectionProcess)}
                >
                  {HERMANDAD_SELECTION_PROCESSES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </SelectField>
                <div className="flex flex-col justify-end">
                  <label className="min-h-[44px] px-3.5 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Acepta solicitudes de ingreso
                    </span>
                    <input
                      type="checkbox"
                      checked={editAccepting}
                      onChange={(e) => setEditAccepting(e.target.checked)}
                      className="w-5 h-5 accent-[var(--accent-fill)] cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <TextareaField
                label="Preguntas / indicaciones de acceso (opcional)"
                maxLength={500}
                rows={2}
                value={editSelDetails}
                onChange={(e) => setEditSelDetails(e.target.value)}
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingFicha}
                  loadingLabel="Guardando..."
                  leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
                >
                  Guardar cambios
                </Button>
              </div>
            </form>
          )}

          {/* Leave Hermandad Card */}
          <div className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--color-error)]">Salir de la hermandad</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Perderás acceso al chat privado y al muro interno de inmediato.
                {isPresident
                  ? successorPreview
                    ? ` Al ser presidente, la presidencia pasará automáticamente a ${successorPreview.name}.`
                    : ' Como eres el último miembro, la hermandad quedará disuelta.'
                  : ''}
              </p>
            </div>
            <Button
              variant="danger"
              leftIcon={<LogOut className="w-4 h-4" aria-hidden="true" />}
              onClick={() => setLeaveConfirmOpen(true)}
            >
              Salir de {hermandad.name}
            </Button>
          </div>
        </div>
      )}

      {/* MODAL: REGENERATE INVITE CONFIRM */}
      <Modal
        isOpen={confirmRegenOpen}
        onClose={() => !inviteBusy && setConfirmRegenOpen(false)}
        title="Regenerar enlace de invitación"
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
            Se creará un nuevo enlace aleatorio y el enlace anterior quedará{' '}
            <strong>invalidado al instante</strong>. Quien tenga el enlace antiguo ya no podrá
            entrar.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={inviteBusy}
              onClick={() => setConfirmRegenOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={inviteBusy}
              loadingLabel="Regenerando..."
              leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
              onClick={handleGenerateOrRegenerateInvite}
            >
              Regenerar enlace
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: REVOKE INVITE CONFIRM */}
      <Modal
        isOpen={confirmRevokeOpen}
        onClose={() => !inviteBusy && setConfirmRevokeOpen(false)}
        title="Revocar enlace de invitación"
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
            El enlace actual quedará <strong>revocado de forma permanente</strong> y la hermandad
            no tendrá enlace de invitación activo hasta que generes uno nuevo.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={inviteBusy}
              onClick={() => setConfirmRevokeOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={inviteBusy}
              loadingLabel="Revocando..."
              leftIcon={<ShieldOff className="w-4 h-4" aria-hidden="true" />}
              onClick={handleRevokeInvite}
            >
              Revocar enlace
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: CREATE HERMANDAD MEETUP */}
      <Modal
        isOpen={meetupModalOpen}
        onClose={() => setMeetupModalOpen(false)}
        title="Nueva quedada de la hermandad"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateHermandadMeetup} className="p-4 sm:p-5 space-y-3.5">
          <SelectField
            label="¿Quién puede ver y apuntarse?"
            value={mVisibility}
            onChange={(e) => setMVisibility(e.target.value as 'public' | 'members')}
          >
            <option value="public">Pública (se publica en Quedadas con el logo de la hermandad)</option>
            <option value="members">Solo miembros (privada dentro de la hermandad)</option>
          </SelectField>

          <InputField
            label="Título del plan"
            required
            minLength={3}
            maxLength={120}
            value={mTitle}
            onChange={(e) => setMTitle(e.target.value)}
            placeholder="Ej. Torneo de pádel o tardeo en Plaza Alta"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Categoría"
              value={mCategory}
              onChange={(e) => setMCategory(e.target.value as MeetupCategory)}
            >
              {MEETUP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <InputField
              label="Plazas máximas"
              type="number"
              min={2}
              max={100}
              required
              value={mMaxSpots}
              onChange={(e) => setMMaxSpots(Number(e.target.value))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Fecha y hora"
              required
              minLength={3}
              maxLength={80}
              value={mDatetime}
              onChange={(e) => setMDatetime(e.target.value)}
              placeholder="Ej. Viernes 19:30"
            />
            <InputField
              label="Lugar"
              required
              minLength={3}
              maxLength={120}
              value={mLocation}
              onChange={(e) => setMLocation(e.target.value)}
              placeholder="Ej. Plaza Alta / Pistas del Campus"
            />
          </div>

          <TextareaField
            label="Descripción"
            required
            minLength={5}
            maxLength={600}
            rows={3}
            value={mDescription}
            onChange={(e) => setMDescription(e.target.value)}
            placeholder="Detalles del plan..."
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMeetupModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={creatingMeetup} loadingLabel="Creando...">
              Crear quedada
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: KICK MEMBER CONFIRM */}
      <Modal
        isOpen={Boolean(kickTarget)}
        onClose={() => setKickTarget(null)}
        title="Expulsar integrante"
        maxWidthClass="max-w-sm"
      >
        {kickTarget && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-[var(--text-primary)]">
              ¿Seguro que quieres expulsar a <strong>{kickTarget.name}</strong> de{' '}
              <strong>{hermandad.name}</strong>? Perderá acceso al chat y al muro interno al instante.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setKickTarget(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                loading={busyActionId === `kick-${kickTarget.userId}`}
                onClick={async () => {
                  setBusyActionId(`kick-${kickTarget.userId}`);
                  try {
                    await kickMemberFromHermandad(hermandad, kickTarget, currentUid);
                    onNotify(`${kickTarget.name} ha sido expulsado de la hermandad.`, 'info');
                    setKickTarget(null);
                  } catch (err) {
                    onNotify(
                      err instanceof Error ? err.message : 'No se pudo expulsar al integrante.',
                      'error'
                    );
                  } finally {
                    setBusyActionId(null);
                  }
                }}
              >
                Confirmar expulsión
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: TRANSFER PRESIDENCY CONFIRM */}
      <Modal
        isOpen={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title="Traspasar presidencia"
        maxWidthClass="max-w-sm"
      >
        {transferTarget && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-[var(--text-primary)]">
              ¿Traspasar la presidencia de <strong>{hermandad.name}</strong> a{' '}
              <strong>{transferTarget.name}</strong>? Tú pasarás a tener rol de Miembro.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTransferTarget(null)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                loading={busyActionId === `tr-${transferTarget.userId}`}
                leftIcon={<UserCheck className="w-4 h-4" aria-hidden="true" />}
                onClick={async () => {
                  setBusyActionId(`tr-${transferTarget.userId}`);
                  try {
                    await transferPresidency(hermandad, transferTarget, currentUid);
                    onNotify(`Presidencia traspasada a ${transferTarget.name}.`, 'success');
                    setTransferTarget(null);
                  } catch (err) {
                    onNotify(
                      err instanceof Error ? err.message : 'No se pudo traspasar la presidencia.',
                      'error'
                    );
                  } finally {
                    setBusyActionId(null);
                  }
                }}
              >
                Traspasar presidencia
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: LEAVE CONFIRMATION */}
      <Modal
        isOpen={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        title={
          <span className="inline-flex items-center gap-2 text-[var(--color-error)]">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            <span>Confirmar salida</span>
          </span>
        }
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
            Vas a abandonar <strong>{hermandad.name}</strong>. Perderás acceso inmediato al chat privado y al muro interno.
          </p>
          {isPresident && (
            <p className="text-xs font-semibold p-3 rounded-[10px] bg-amber-500/12 border border-amber-500/30 text-amber-800 dark:text-amber-300">
              {successorPreview
                ? `La presidencia pasará automáticamente a ${successorPreview.name} (${getHermandadRoleMeta(successorPreview.role).label}).`
                : 'Al no quedar otros miembros, la hermandad quedará disuelta.'}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLeaveConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={leaving}
              loadingLabel="Saliendo..."
              onClick={async () => {
                setLeaving(true);
                try {
                  const res = await leaveHermandad(hermandad, members, currentUid);
                  setLeaveConfirmOpen(false);
                  onLeftOrLostAccess();
                  if (res.successorName) {
                    onNotify(
                      `Has salido de ${hermandad.name}. ${res.successorName} es ahora presidente.`,
                      'info'
                    );
                  } else if (res.dissolved) {
                    onNotify(`Has salido de ${hermandad.name} y la hermandad ha quedado disuelta.`, 'info');
                  } else {
                    onNotify(`Has salido de ${hermandad.name}.`, 'info');
                  }
                } catch (err) {
                  onNotify(
                    err instanceof Error ? err.message : 'No se pudo completar la salida.',
                    'error'
                  );
                } finally {
                  setLeaving(false);
                }
              }}
            >
              Confirmar salida
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
