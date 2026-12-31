import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  Building2,
  Calendar,
  CalendarOff,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Euro,
  ExternalLink,
  Eye,
  EyeOff,
  Handshake,
  History,
  Home,
  Mail,
  MapPin,
  MessageSquare,
  MousePointerClick,
  PartyPopper,
  Pencil,
  Phone,
  Power,
  Receipt,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Skull,
  Ticket,
  Trash2,
  XCircle,
} from 'lucide-react';
import { firebaseConfig, MODERATOR_EMAIL } from '../lib/firebase';
import {
  computeUserActivityCreditsMap,
  DEFAULT_TICKET_PURCHASE_POINTS,
  MAX_TICKET_PURCHASE_POINTS,
  MIN_TICKET_PURCHASE_POINTS,
  resolveRealUserCredits,
  sanitizeTicketPurchasePoints,
} from '../lib/ranks';
import { Modal } from './Modal';
import { ModerationChartsTab } from './ModerationChartsTab';
import { ModerationHermandadesTab } from './ModerationHermandadesTab';
import { ModerationPollsTab } from './ModerationPollsTab';
import { ModerationSubjectsTab } from './ModerationSubjectsTab';
import { ModerationUsersTab } from './ModerationUsersTab';
import { ModerationVenuesTab } from './ModerationVenuesTab';
import { PhotoPicker } from './PhotoPicker';
import {
  DEFAULT_PUBLICATION_FEES,
  confirmTicketPurchase,
  createFiestaUniversitaria,
  deductUserCreditsWithPenalty,
  deleteAnonymousSuggestion,
  deleteCollaborationProposal,
  deleteContentItem,
  deleteFiestaUniversitaria,
  deleteModeratorNotification,
  deleteModerationReport,
  deleteNoClassNotice,
  getLocalTodayISODate,
  getSafeExternalHref,
  markAllModeratorNotificationsRead,
  markModeratorNotificationRead,
  moderateBusinessSubmission,
  moderateFiestaUniversitaria,
  resolveModerationReport,
  savePublicationFees,
  seedCampusDatabase,
  setContentStatus,
  subscribeTicketPurchases,
  subscribeUserPenaltyHistory,
  syncUserCreditsAndLeaderboard,
  toggleNoClassNoticeActive,
  updateAnonymousSuggestionStatus,
  updateCollaborationStatus,
  updateFiestaTicketPoints,
  upsertNoClassNotice,
} from '../services/firestoreService';
import type {
  AnonymousSuggestion,
  CarpoolRide,
  CollaborationProposal,
  FiestaUniversitaria,
  HousingListing,
  LeaderboardEntry,
  LocalSpot,
  Meetup,
  ModeratorNotification,
  ModerationReport,
  NightlifeEvent,
  NoClassNotice,
  PaymentTransaction,
  PublicationFeesConfig,
  StudyNote,
  TicketPurchaseRecord,
  Subject,
  SubjectReview,
  TutorOffer,
  UserCreditNotification,
  UserProfile,
} from '../types/unilife';

function getNotificationMillis(n: UserCreditNotification): number {
  const ts = n.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const match = /^pen-(\d+)/.exec(n.id);
  return match ? Number(match[1]) : 0;
}

function formatPenaltyDate(n: UserCreditNotification): string {
  const ms = getNotificationMillis(n);
  if (!ms) return 'Reciente';
  return new Date(ms).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface ModerationSectionProps {
  user: User | null;
  isModerator: boolean;
  reports: ModerationReport[];
  suggestions?: AnonymousSuggestion[];
  collaborations?: CollaborationProposal[];
  noClassNotices?: NoClassNotice[];
  publicationFees?: PublicationFeesConfig;
  paymentTransactions?: PaymentTransaction[];
  moderatorNotifications?: ModeratorNotification[];
  fiestas?: FiestaUniversitaria[];
  nightlifeEvents?: NightlifeEvent[];
  pendingHermandadesCount?: number;
  users: UserProfile[];
  leaderboard: LeaderboardEntry[];
  housing: HousingListing[];
  subjects: Subject[];
  reviews: SubjectReview[];
  notes: StudyNote[];
  tutors: TutorOffer[];
  meetups: Meetup[];
  spots: LocalSpot[];
  carpools: CarpoolRide[];
  onlineCount?: number;
  registeredOnlineCount?: number;
  guestOnlineCount?: number;
  analyticsErrors?: string[];
  hasSeedPreviewOnly: boolean;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

type ModTab =
  | 'notifications'
  | 'reports'
  | 'subjects'
  | 'charts'
  | 'hermandades'
  | 'polls'
  | 'venues'
  | 'fiestas'
  | 'business-requests'
  | 'content'
  | 'users'
  | 'suggestions'
  | 'collaborations'
  | 'firebase-guide';

function formatNoticeDateDisplay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatModFiestaDate(raw: string): string {
  if (!raw) return 'Fecha por confirmar';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ModerationSection({
  user,
  isModerator,
  reports,
  suggestions = [],
  collaborations = [],
  noClassNotices = [],
  publicationFees = DEFAULT_PUBLICATION_FEES,
  paymentTransactions = [],
  moderatorNotifications = [],
  fiestas = [],
  nightlifeEvents = [],
  pendingHermandadesCount = 0,
  users,
  leaderboard,
  housing,
  subjects,
  reviews,
  notes,
  tutors,
  meetups,
  spots,
  carpools,
  onlineCount,
  registeredOnlineCount,
  guestOnlineCount,
  analyticsErrors = [],
  hasSeedPreviewOnly,
  onNotify,
}: ModerationSectionProps) {
  const [tab, setTab] = useState<ModTab>('reports');
  const [contentFilter, setContentFilter] = useState<
    'all' | 'housing' | 'reviews' | 'notes' | 'tutors' | 'meetups' | 'spots' | 'carpools'
  >('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectionReasonsById, setRejectionReasonsById] = useState<Record<string, string>>({});
  const [seeding, setSeeding] = useState(false);
  const [penaltyTargetUser, setPenaltyTargetUser] = useState<UserProfile | null>(null);
  const [penaltyCredits, setPenaltyCredits] = useState<number>(15);
  const [penaltyReason, setPenaltyReason] = useState<string>('');
  const [penaltyBusy, setPenaltyBusy] = useState(false);
  const [penaltiesByUid, setPenaltiesByUid] = useState<Record<string, UserCreditNotification[]>>({});
  const [historyTargetUser, setHistoryTargetUser] = useState<UserProfile | null>(null);
  const [reportToDelete, setReportToDelete] = useState<ModerationReport | null>(null);
  const [deletingReport, setDeletingReport] = useState(false);

  // Publication fees config state
  const [feePisosInput, setFeePisosInput] = useState<string>(
    String(publicationFees.precio_publicacion_pisos)
  );
  const [feeGuiaInput, setFeeGuiaInput] = useState<string>(
    String(publicationFees.precio_publicacion_guia)
  );
  const [feeFiestaInput, setFeeFiestaInput] = useState<string>(
    String(publicationFees.precio_publicacion_fiesta ?? 19.99)
  );
  const [savingFees, setSavingFees] = useState(false);

  // Fiestas Universitarias moderation state
  const [fiestaCustomFeeById, setFiestaCustomFeeById] = useState<Record<string, string>>({});
  const [fiestaRejectReasonById, setFiestaRejectReasonById] = useState<Record<string, string>>({});
  const [directTitulo, setDirectTitulo] = useState('');
  const [directDiscoteca, setDirectDiscoteca] = useState('');
  const [directFecha, setDirectFecha] = useState('');
  const [directTicketUrl, setDirectTicketUrl] = useState('');
  const [directImagenUrl, setDirectImagenUrl] = useState('');
  const [directPuntosEntrada, setDirectPuntosEntrada] = useState<string>(
    String(DEFAULT_TICKET_PURCHASE_POINTS)
  );
  const [creatingDirectFiesta, setCreatingDirectFiesta] = useState(false);

  // Ticket purchase points config & idempotent confirmation state
  const [fiestaPointsById, setFiestaPointsById] = useState<Record<string, string>>({});
  const [savingFiestaPointsId, setSavingFiestaPointsId] = useState<string | null>(null);
  const [ticketPurchases, setTicketPurchases] = useState<TicketPurchaseRecord[]>([]);
  const [purchaseFiestaId, setPurchaseFiestaId] = useState('');
  const [purchaseUserId, setPurchaseUserId] = useState('');
  const [purchaseOrderId, setPurchaseOrderId] = useState('');
  const [confirmingPurchase, setConfirmingPurchase] = useState(false);

  useEffect(() => {
    setFeePisosInput(String(publicationFees.precio_publicacion_pisos));
    setFeeGuiaInput(String(publicationFees.precio_publicacion_guia));
    setFeeFiestaInput(String(publicationFees.precio_publicacion_fiesta ?? 19.99));
  }, [
    publicationFees.precio_publicacion_pisos,
    publicationFees.precio_publicacion_guia,
    publicationFees.precio_publicacion_fiesta,
  ]);

  // No-class notice state
  const [noticeDate, setNoticeDate] = useState<string>(() => getLocalTodayISODate());
  const [noticeReason, setNoticeReason] = useState('');
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [noticeBusy, setNoticeBusy] = useState(false);

  const syncedUsersRef = useRef<Set<string>>(new Set());

  const userUidsKey = useMemo(
    () =>
      users
        .map((u) => u.uid)
        .sort()
        .join(','),
    [users]
  );

  useEffect(() => {
    if (!user || !isModerator || !userUidsKey) {
      setPenaltiesByUid({});
      return;
    }

    const uids = userUidsKey.split(',').filter(Boolean);
    const grouped: Record<string, UserCreditNotification[]> = {};
    const unsubs = uids.map((uid) =>
      subscribeUserPenaltyHistory(uid, (items) => {
        grouped[uid] = [...items].sort(
          (a, b) => getNotificationMillis(b) - getNotificationMillis(a)
        );
        setPenaltiesByUid({ ...grouped });
      })
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [user, isModerator, userUidsKey]);

  const [ticketPurchasesError, setTicketPurchasesError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isModerator) {
      setTicketPurchases([]);
      setTicketPurchasesError(null);
      return;
    }
    return subscribeTicketPurchases(
      (items) => {
        setTicketPurchasesError(null);
        setTicketPurchases(items);
      },
      () => {
        setTicketPurchasesError('No se pudo cargar ticketPurchases desde Firestore.');
        onNotify('No se pudo cargar el historial de compras de entradas.', 'error');
      }
    );
  }, [user, isModerator, onNotify]);

  const combinedAnalyticsErrors = useMemo(() => {
    const list = [...analyticsErrors];
    if (ticketPurchasesError) list.push(ticketPurchasesError);
    return list;
  }, [analyticsErrors, ticketPurchasesError]);

  const activityByUid = useMemo(
    () =>
      computeUserActivityCreditsMap({
        notes,
        meetups,
        carpools,
        tutors,
        reviews,
        housing,
        spots,
      }),
    [notes, meetups, carpools, tutors, reviews, housing, spots]
  );

  const ticketCreditsByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of ticketPurchases) {
      if (!p.userId) continue;
      const pts = Number.isFinite(Number(p.puntosAplicados))
        ? Math.max(0, Math.round(Number(p.puntosAplicados)))
        : 0;
      map.set(p.userId, (map.get(p.userId) || 0) + pts);
    }
    return map;
  }, [ticketPurchases]);

  const effectiveCreditsByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of users) {
      const list = penaltiesByUid[u.uid] || [];
      const totalDeducted = list.reduce((sum, p) => sum + (p.creditsDeducted || 0), 0);
      map.set(
        u.uid,
        resolveRealUserCredits({
          storedCredits: u.credits,
          activityCredits: activityByUid.get(u.uid) || 0,
          ticketPurchaseCredits: ticketCreditsByUid.get(u.uid) || 0,
          totalPenaltiesDeducted: totalDeducted,
          creditsManuallyAdjusted: u.creditsManuallyAdjusted,
        })
      );
    }
    return map;
  }, [users, penaltiesByUid, activityByUid, ticketCreditsByUid]);

  useEffect(() => {
    if (!user || !isModerator || hasSeedPreviewOnly) return;
    for (const u of users) {
      if (u.role === 'business') continue;
      if (!(u.uid in penaltiesByUid)) continue;
      const effectiveCredits = effectiveCreditsByUid.get(u.uid) ?? 0;
      const lbEntry = leaderboard.find((e) => e.uid === u.uid);
      const needsSync =
        u.credits !== effectiveCredits ||
        (!u.isBanned && (!lbEntry || lbEntry.credits !== effectiveCredits));
      if (!needsSync) continue;

      const syncKey = `${u.uid}:${effectiveCredits}:${u.credits ?? 'none'}:${lbEntry?.credits ?? 'none'}`;
      if (syncedUsersRef.current.has(syncKey)) continue;
      syncedUsersRef.current.add(syncKey);
      void syncUserCreditsAndLeaderboard(u, effectiveCredits);
    }
  }, [user, isModerator, hasSeedPreviewOnly, users, penaltiesByUid, effectiveCreditsByUid, leaderboard]);

  const penaltyStats = useMemo(() => {
    let totalCount = 0;
    let totalCredits = 0;
    let penalizedUsersCount = 0;
    for (const u of users) {
      const list = penaltiesByUid[u.uid] || [];
      if (list.length > 0) {
        penalizedUsersCount++;
        totalCount += list.length;
        totalCredits += list.reduce((sum, p) => sum + (p.creditsDeducted || 0), 0);
      }
    }
    return { totalCount, totalCredits, penalizedUsersCount };
  }, [users, penaltiesByUid]);

  const activeUsers = useMemo(() => users.filter((u) => !u.isBanned), [users]);

  const pendingReports = useMemo(
    () => reports.filter((r) => r.status === 'pending'),
    [reports]
  );

  const newSuggestionsCount = useMemo(
    () => suggestions.filter((s) => s.status === 'new').length,
    [suggestions]
  );

  const newCollaborationsCount = useMemo(
    () => collaborations.filter((c) => c.status === 'new').length,
    [collaborations]
  );

  const fiestasAnalytics = useMemo(() => {
    const pending = fiestas.filter((f) => f.estado === 'pendiente_revision');
    const awaitingPayment = fiestas.filter((f) => f.estado === 'aprobada_pendiente_pago');
    const published = fiestas.filter((f) => f.estado === 'publicada');
    const rejected = fiestas.filter((f) => f.estado === 'rechazada');
    const totalRevenueEur = fiestas
      .filter((f) => f.tasaPagada && f.creadorRol === 'empresario')
      .reduce((acc, f) => acc + (Number(f.tasaAplicada) || 0), 0);
    const totalClicks = fiestas.reduce(
      (acc, f) => acc + Math.max(0, Math.round(Number(f.contadorClics) || 0)),
      0
    );
    return {
      pending,
      awaitingPayment,
      published,
      rejected,
      businessQueue: [...pending, ...awaitingPayment, ...rejected],
      totalRevenueEur,
      totalClicks,
    };
  }, [fiestas]);

  const pendingBusinessRequests = useMemo(() => {
    const list: Array<
      | { kind: 'housing'; key: string; item: HousingListing }
      | { kind: 'spots'; key: string; item: LocalSpot }
    > = [];
    for (const h of housing) {
      if (!h.isSeedPreview && h.status === 'pending') {
        list.push({ kind: 'housing', key: `housing:${h.id}`, item: h });
      }
    }
    for (const s of spots) {
      if (!s.isSeedPreview && s.status === 'pending') {
        list.push({ kind: 'spots', key: `spots:${s.id}`, item: s });
      }
    }
    return list;
  }, [housing, spots]);

  const awaitingPaymentBusinessRequests = useMemo(() => {
    const list: Array<
      | { kind: 'housing'; key: string; item: HousingListing }
      | { kind: 'spots'; key: string; item: LocalSpot }
    > = [];
    for (const h of housing) {
      if (!h.isSeedPreview && h.status === 'pendiente_pago') {
        list.push({ kind: 'housing', key: `housing:${h.id}`, item: h });
      }
    }
    for (const s of spots) {
      if (!s.isSeedPreview && s.status === 'pendiente_pago') {
        list.push({ kind: 'spots', key: `spots:${s.id}`, item: s });
      }
    }
    return list;
  }, [housing, spots]);

  const unreadModNotificationsCount = useMemo(
    () => moderatorNotifications.filter((n) => !n.read).length,
    [moderatorNotifications]
  );

  const reviewedBusinessRequests = useMemo(() => {
    const list: Array<
      | { kind: 'housing'; key: string; item: HousingListing }
      | { kind: 'spots'; key: string; item: LocalSpot }
    > = [];
    for (const h of housing) {
      if (
        !h.isSeedPreview &&
        h.authorRole === 'business' &&
        (h.status === 'approved' || h.status === 'rejected')
      ) {
        list.push({ kind: 'housing', key: `housing:${h.id}`, item: h });
      }
    }
    for (const s of spots) {
      if (
        !s.isSeedPreview &&
        s.authorRole === 'business' &&
        (s.status === 'approved' || s.status === 'rejected')
      ) {
        list.push({ kind: 'spots', key: `spots:${s.id}`, item: s });
      }
    }
    return list;
  }, [housing, spots]);

  const unifiedContent = useMemo(() => {
    const rows: {
      col: 'housing' | 'reviews' | 'notes' | 'tutors' | 'meetups' | 'spots' | 'carpools';
      id: string;
      title: string;
      author: string;
      status: string;
      isPreview?: boolean;
    }[] = [
      ...housing.map((h) => ({
        col: 'housing' as const,
        id: h.id,
        title: h.title || `${h.name} · ${h.barrio} (${h.budget}€)`,
        author: h.name,
        status: h.status,
        isPreview: h.isSeedPreview,
      })),
      ...reviews.map((r) => ({
        col: 'reviews' as const,
        id: r.id,
        title: `${r.professor} — ${r.comment.slice(0, 60)}`,
        author: r.author,
        status: r.status,
        isPreview: r.isSeedPreview,
      })),
      ...notes.map((n) => ({
        col: 'notes' as const,
        id: n.id,
        title: n.title,
        author: n.author,
        status: n.status,
        isPreview: n.isSeedPreview,
      })),
      ...tutors.map((t) => ({
        col: 'tutors' as const,
        id: t.id,
        title: `${t.subjectName} (${Number(t.grade).toFixed(1)}/10 · ${t.pricePerHour}€/h)`,
        author: t.tutorName,
        status: t.status,
        isPreview: t.isSeedPreview,
      })),
      ...meetups.map((m) => ({
        col: 'meetups' as const,
        id: m.id,
        title: m.title,
        author: m.creatorName,
        status: m.status,
        isPreview: m.isSeedPreview,
      })),
      ...spots.map((s) => ({
        col: 'spots' as const,
        id: s.id,
        title: `${s.name} (${s.barrio})`,
        author: s.author,
        status: s.status,
        isPreview: s.isSeedPreview,
      })),
      ...carpools.map((c) => ({
        col: 'carpools' as const,
        id: c.id,
        title: `${c.origin} → ${c.destination} (${c.departureTime})`,
        author: c.driverName,
        status: c.status,
        isPreview: c.isSeedPreview,
      })),
    ];

    return rows.filter((r) => {
      if (r.isPreview) return false;
      if (contentFilter !== 'all' && r.col !== contentFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return r.title.toLowerCase().includes(q) || r.author.toLowerCase().includes(q);
      }
      return true;
    });
  }, [housing, reviews, notes, tutors, meetups, spots, carpools, contentFilter, search]);

  if (!user || !isModerator) {
    return (
      <section className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center mt-8">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto mb-3" />
        <h1 className="font-display font-bold text-xl text-slate-900 mb-2">
          Acceso restringido a Moderación
        </h1>
        <p className="text-sm text-slate-500">
          Esta consola solo está disponible para el moderador ({MODERATOR_EMAIL}) o usuarios
          autorizados.
        </p>
      </section>
    );
  }

  const handleSeedDatabase = async () => {
    setSeeding(true);
    try {
      const total = await seedCampusDatabase(user.uid);
      if (total === 0) {
        onNotify('El catálogo UCA ya estaba completo en Firestore', 'info');
      } else {
        onNotify(`Catálogo UCA sincronizado (${total} documentos en Firestore)`);
      }
    } catch (err) {
      let detail = 'Error al inicializar los datos en Firestore';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          if (parsed?.path) detail = `Error en ${parsed.path}: ${parsed.error}`;
        } catch {
          detail = err.message;
        }
      }
      onNotify(detail, 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section aria-label="Consola de Moderación">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Control de Comunidad · Proyecto {firebaseConfig.projectId}
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900">
            Panel de Moderación
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Gestiona reportes en tiempo real, oculta o elimina publicaciones y administra los
            permisos de los clientes.
          </p>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={handleSeedDatabase}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Database className="w-4 h-4" />
          <span>
            {seeding
              ? 'Sincronizando...'
              : hasSeedPreviewOnly
              ? 'Publicar catálogo UCA en Firestore'
              : 'Restaurar catálogo UCA inicial'}
          </span>
        </button>
      </div>

      {/* KPI Row — Aligned 4-column grid with Design System tokens */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 sm:mb-6">
        {[
          { label: 'Reportes pendientes', value: pendingReports.length, highlight: pendingReports.length > 0 },
          { label: 'Notificaciones sin leer', value: unreadModNotificationsCount, highlight: unreadModNotificationsCount > 0 },
          { label: 'Fiestas por revisar', value: fiestasAnalytics.pending.length, highlight: fiestasAnalytics.pending.length > 0 },
          { label: 'Solicitudes Empresarios', value: pendingBusinessRequests.length + awaitingPaymentBusinessRequests.length, highlight: pendingBusinessRequests.length + awaitingPaymentBusinessRequests.length > 0 },
          { label: 'Usuarios registrados', value: activeUsers.length, highlight: false },
          { label: 'Pisos activos', value: housing.filter((x) => !x.isSeedPreview && (x.status === 'active' || x.status === 'approved')).length, highlight: false },
          { label: 'Asignaturas', value: subjects.filter((x) => x.status === 'active').length, highlight: false },
          { label: 'Quedadas y Guía', value: meetups.filter((x) => !x.isSeedPreview).length + spots.filter((x) => !x.isSeedPreview && (x.status === 'active' || x.status === 'approved')).length, highlight: false },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[var(--bg-card)] rounded-[12px] border border-[var(--border-subtle)] p-4 flex flex-col justify-between">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">{kpi.label}</p>
            <p
              className={`ds-stat text-2xl sm:text-3xl tabular-nums mt-1.5 ${
                kpi.highlight ? 'text-[var(--color-error)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Configuración de Tarifas de Publicación (Empresarios · Google Pay) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 mb-5 sm:mb-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
              <Euro className="w-5 h-5 text-[#2563EB]" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                Configuración de Tarifas de Publicación
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define el importe final en euros (EUR, IVA incluido) que abonarán las cuentas de
                empresario con Stripe o Google Pay al publicar un piso o local. Los cambios surten
                efecto inmediato.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold shrink-0 self-start sm:self-auto">
            Estudiantes: 0,00 € (gratis)
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            const parsedPisos = Number(feePisosInput.replace(',', '.'));
            const parsedGuia = Number(feeGuiaInput.replace(',', '.'));
            if (
              !Number.isFinite(parsedPisos) ||
              parsedPisos < 0 ||
              parsedPisos > 9999 ||
              !Number.isFinite(parsedGuia) ||
              parsedGuia < 0 ||
              parsedGuia > 9999
            ) {
              onNotify('Introduce importes válidos en euros entre 0 y 9.999 €', 'error');
              return;
            }
            setSavingFees(true);
            try {
              const saved = await savePublicationFees(user.uid, {
                precio_publicacion_pisos: parsedPisos,
                precio_publicacion_guia: parsedGuia,
                precio_publicacion_fiesta: Number(
                  String(feeFiestaInput).replace(',', '.')
                ) || publicationFees.precio_publicacion_fiesta,
              });
              onNotify(
                `Tarifas actualizadas: Pisos ${saved.precio_publicacion_pisos.toFixed(
                  2
                )} € · Guía ${saved.precio_publicacion_guia.toFixed(2)} €`
              );
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'No se pudieron guardar las tarifas',
                'error'
              );
            } finally {
              setSavingFees(false);
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label
              htmlFor="fee-pisos-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tarifa publicar en Pisos (EUR)
            </label>
            <div className="relative">
              <input
                id="fee-pisos-input"
                type="number"
                step="0.01"
                min={0}
                max={9999}
                required
                value={feePisosInput}
                onChange={(e) => setFeePisosInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-9 py-2 text-sm font-bold tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                €
              </span>
            </div>
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="fee-guia-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tarifa publicar en Guía (EUR)
            </label>
            <div className="relative">
              <input
                id="fee-guia-input"
                type="number"
                step="0.01"
                min={0}
                max={9999}
                required
                value={feeGuiaInput}
                onChange={(e) => setFeeGuiaInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-9 py-2 text-sm font-bold tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                €
              </span>
            </div>
          </div>

          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={savingFees}
              className="w-full min-h-[40px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{savingFees ? 'Guardando tarifas...' : 'Guardar tarifas'}</span>
            </button>
          </div>
        </form>

        {paymentTransactions.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Últimos cobros de publicación ({paymentTransactions.length})</span>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {paymentTransactions.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{tx.listingTitle}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {tx.businessName || tx.userId.slice(0, 10)} ·{' '}
                      {tx.section === 'pisos'
                        ? 'Pisos'
                        : tx.section === 'fiestas'
                        ? 'Fiestas'
                        : 'Guía'}{' '}
                      · {tx.environment}
                      {typeof tx.taxAmountEur === 'number'
                        ? ` · IVA ${tx.taxAmountEur.toFixed(2)} € incl.`
                        : ' · IVA incl.'}
                    </p>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold tabular-nums">
                    +{Number(tx.amountEur).toFixed(2)} €
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Gestionar Aviso: Día sin Clases */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 mb-5 sm:mb-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
              <CalendarOff className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                Gestionar Aviso: Día sin Clases
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Publica un aviso para una fecha concreta. Solo se mostrará en la parte superior de
                Inicio cuando el aviso esté activo para el día de hoy.
              </p>
            </div>
          </div>

          {noClassNotices.some((n) => n.isActive && n.date === getLocalTodayISODate()) && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold shrink-0 self-start sm:self-auto">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Aviso visible hoy en Inicio
            </span>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            if (noticeReason.trim().length < 3) {
              onNotify('Escribe el motivo del día sin clases (mínimo 3 caracteres)', 'error');
              return;
            }
            setNoticeBusy(true);
            try {
              const saved = await upsertNoClassNotice({
                id: editingNoticeId || undefined,
                date: noticeDate,
                reason: noticeReason,
                isActive: true,
                moderatorUid: user.uid,
              });
              onNotify(
                editingNoticeId
                  ? 'Aviso de día sin clases actualizado'
                  : `Aviso publicado para ${formatNoticeDateDisplay(saved.date)}`,
                'success'
              );
              setNoticeReason('');
              setNoticeDate(getLocalTodayISODate());
              setEditingNoticeId(null);
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'No se pudo guardar el aviso',
                'error'
              );
            } finally {
              setNoticeBusy(false);
            }
          }}
          className="space-y-3"
        >
          <div className="flex flex-wrap gap-1.5">
            {[
              'Festivo local en Algeciras',
              'Huelga estudiantil',
              'Patrón de la Facultad',
              'Alerta meteorológica en la comarca',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNoticeReason(preset)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  noticeReason === preset
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha sin clases
              </label>
              <input
                type="date"
                required
                value={noticeDate}
                onChange={(e) => setNoticeDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Motivo que verán los estudiantes
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={240}
                value={noticeReason}
                onChange={(e) => setNoticeReason(e.target.value)}
                placeholder="Ej. Festivo local en Algeciras o Patrón de la Facultad..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-3 flex items-center gap-2">
              {editingNoticeId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoticeId(null);
                    setNoticeReason('');
                    setNoticeDate(getLocalTodayISODate());
                  }}
                  className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={noticeBusy}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CalendarOff className="w-4 h-4" />
                <span>
                  {noticeBusy
                    ? 'Guardando...'
                    : editingNoticeId
                    ? 'Guardar cambios'
                    : 'Publicar aviso'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {noClassNotices.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-[11px] font-bold text-slate-500">
              Avisos registrados ({noClassNotices.length})
            </p>
            <div className="space-y-2">
              {noClassNotices.map((notice) => {
                const todayISO = getLocalTodayISODate();
                const isToday = notice.date === todayISO;
                return (
                  <div
                    key={notice.id}
                    className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      notice.isActive && isToday
                        ? 'bg-rose-50 border-rose-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          {formatNoticeDateDisplay(notice.date)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            notice.isActive && isToday
                              ? 'bg-rose-600 text-white'
                              : notice.isActive
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {notice.isActive && isToday
                            ? 'Activo hoy en Inicio'
                            : notice.isActive
                            ? 'Programado / otra fecha'
                            : 'Desactivado'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 truncate">
                        {notice.reason}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoticeId(notice.id);
                          setNoticeDate(notice.date);
                          setNoticeReason(notice.reason);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await toggleNoClassNoticeActive(
                              notice.id,
                              !notice.isActive,
                              user.uid,
                              notice.isLocalOnly
                            );
                            onNotify(
                              notice.isActive ? 'Aviso desactivado' : 'Aviso activado',
                              'info'
                            );
                          } catch {
                            onNotify('No se pudo actualizar el estado del aviso', 'error');
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          notice.isActive
                            ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{notice.isActive ? 'Desactivar' : 'Activar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteNoClassNotice(notice.id, notice.isLocalOnly);
                            if (editingNoticeId === notice.id) {
                              setEditingNoticeId(null);
                              setNoticeReason('');
                              setNoticeDate(getLocalTodayISODate());
                            }
                            onNotify('Aviso eliminado', 'info');
                          } catch {
                            onNotify('No se pudo eliminar el aviso', 'error');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex overflow-x-auto no-scrollbar p-1 bg-slate-100 rounded-xl border border-slate-200/70 mb-5 sm:mb-6 max-w-full">
        <div className="flex items-center gap-1 min-w-max">
          {(
            [
              {
                id: 'notifications',
                label: 'Notificaciones',
                badge: unreadModNotificationsCount,
              },
              { id: 'reports', label: `Reportes (${pendingReports.length})` },
              ...(isModerator
                ? [
                    {
                      id: 'subjects' as ModTab,
                      label: `Asignaturas (${subjects.filter((s) => s.status === 'active').length})`,
                    },
                  ]
                : []),
              ...(isModerator
                ? [
                    {
                      id: 'hermandades' as ModTab,
                      label: 'Hermandades',
                      badge: pendingHermandadesCount,
                    },
                  ]
                : []),
              ...(isModerator ? [{ id: 'charts' as ModTab, label: 'Gráficas' }] : []),
              ...(isModerator ? [{ id: 'polls' as ModTab, label: 'Encuestas' }] : []),
              ...(isModerator
                ? [
                    {
                      id: 'venues' as ModTab,
                      label: `Entradas y Bares (${nightlifeEvents.length})`,
                    },
                  ]
                : []),
              {
                id: 'fiestas',
                label: 'Fiestas Universitarias',
                badge: fiestasAnalytics.pending.length,
              },
              {
                id: 'business-requests',
                label: 'Solicitudes de Empresarios',
                badge: pendingBusinessRequests.length + awaitingPaymentBusinessRequests.length,
              },
              { id: 'content', label: `Contenido (${unifiedContent.length})` },
              { id: 'users', label: `Usuarios registrados (${activeUsers.length})` },
              { id: 'suggestions', label: `Sugerencias (${newSuggestionsCount})` },
              { id: 'collaborations', label: `Colaboraciones (${newCollaborationsCount})` },
              { id: 'firebase-guide', label: 'Guía Firebase Console' },
            ] as { id: ModTab; label: string; badge?: number }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{t.label}</span>
              {typeof t.badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                    t.badge > 0
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* TAB: ASIGNATURAS (SOLO MODERADOR) */}
      {tab === 'subjects' && isModerator && (
        <ModerationSubjectsTab
          user={user}
          isModerator={isModerator}
          subjects={subjects}
          notes={notes}
          users={users}
          onNotify={onNotify}
        />
      )}

      {/* TAB: HERMANDADES (SOLO MODERADOR) */}
      {tab === 'hermandades' && isModerator && (
        <ModerationHermandadesTab
          moderatorUid={user.uid}
          isModerator={isModerator}
          users={users}
          leaderboard={leaderboard}
          reports={reports}
          onResolveReport={async (reportId, status) => {
            await resolveModerationReport(reportId, status);
            onNotify(status === 'resolved' ? 'Reporte resuelto' : 'Reporte descartado', 'info');
          }}
          onNotify={onNotify}
        />
      )}

      {/* TAB: GRÁFICAS (SOLO MODERADOR, DATOS REALES DE FIRESTORE) */}
      {tab === 'charts' && isModerator && (
        <ModerationChartsTab
          isModerator={isModerator}
          users={users}
          housing={housing}
          spots={spots}
          meetups={meetups}
          fiestas={fiestas}
          suggestions={suggestions}
          collaborations={collaborations}
          reports={reports}
          paymentTransactions={paymentTransactions}
          publicationFees={publicationFees}
          leaderboard={leaderboard}
          effectiveCreditsByUid={effectiveCreditsByUid}
          ticketPurchases={ticketPurchases}
          onlineCount={onlineCount}
          registeredOnlineCount={registeredOnlineCount}
          guestOnlineCount={guestOnlineCount}
          dataErrors={combinedAnalyticsErrors}
        />
      )}

      {/* TAB: ENCUESTAS EN VIVO */}
      {tab === 'polls' && isModerator && (
        <ModerationPollsTab user={user} isModerator={isModerator} onNotify={onNotify} />
      )}

      {/* TAB: ENTRADAS Y BARES (DISCOTECAS Y OCIO EN INICIO) */}
      {tab === 'venues' && isModerator && (
        <ModerationVenuesTab
          user={user}
          isModerator={isModerator}
          events={nightlifeEvents}
          onNotify={onNotify}
        />
      )}

      {/* TAB: FIESTAS UNIVERSITARIAS (TARIFAS, APROBACIÓN STRIPE, PUBLICACIÓN DIRECTA Y ANALÍTICA) */}
      {tab === 'fiestas' && (
        <div className="space-y-6">
          {/* Bloque 1: Configuración de Tasa Base */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <PartyPopper className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                    Bloque 1 · Configuración de Tasa Base (Fiestas Universitarias)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Define la tarifa estándar en euros (IVA incluido) que se sugerirá al aprobar
                    solicitudes comerciales para cobrar vía Stripe Checkout.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-50 border border-blue-200 text-[#2563EB] text-xs font-bold tabular-nums shrink-0">
                Vigente: {Number(publicationFees.precio_publicacion_fiesta ?? 19.99).toFixed(2)} €
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const parsedFiesta = Number(feeFiestaInput.replace(',', '.'));
                if (!Number.isFinite(parsedFiesta) || parsedFiesta < 0 || parsedFiesta > 9999) {
                  onNotify('Introduce un importe válido entre 0 y 9.999 €', 'error');
                  return;
                }
                setSavingFees(true);
                try {
                  const saved = await savePublicationFees(user.uid, {
                    precio_publicacion_pisos: publicationFees.precio_publicacion_pisos,
                    precio_publicacion_guia: publicationFees.precio_publicacion_guia,
                    precio_publicacion_fiesta: parsedFiesta,
                  });
                  onNotify(
                    `Tarifa base de Fiestas actualizada a ${saved.precio_publicacion_fiesta.toFixed(
                      2
                    )} € (IVA incl.)`
                  );
                } catch (err) {
                  onNotify(
                    err instanceof Error ? err.message : 'No se pudo guardar la tarifa de fiestas',
                    'error'
                  );
                } finally {
                  setSavingFees(false);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-5">
                <label
                  htmlFor="fee-fiesta-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Precio publicación Fiesta (EUR, IVA incl.)
                </label>
                <div className="relative">
                  <input
                    id="fee-fiesta-input"
                    type="number"
                    step="0.01"
                    min={0}
                    max={9999}
                    required
                    value={feeFiestaInput}
                    onChange={(e) => setFeeFiestaInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-9 py-2.5 text-sm font-bold tabular-nums"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                    €
                  </span>
                </div>
              </div>
              <div className="sm:col-span-4">
                <button
                  type="submit"
                  disabled={savingFees}
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingFees ? 'Guardando...' : 'Guardar tasa base de Fiestas'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Bloque 2: Bandeja de Solicitudes de Empresarios */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                  Bloque 2 · Bandeja de Solicitudes de Empresarios
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Revisa las fiestas enviadas por discotecas o promotores, ajusta la tasa si aplica
                  descuento o recargo, y habilita el pago con Stripe Checkout.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 tabular-nums">
                  Pendientes: {fiestasAnalytics.pending.length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#2563EB] tabular-nums">
                  Esperando Stripe: {fiestasAnalytics.awaitingPayment.length}
                </span>
              </div>
            </div>

            {fiestasAnalytics.businessQueue.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
                <Ticket className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="font-bold text-slate-900 text-sm">
                  No hay solicitudes de fiestas pendientes ni esperando pago
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Cuando un empresario envíe un cartel de fiesta y enlace de entradas, aparecerá aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {fiestasAnalytics.businessQueue.map((fiesta) => {
                  const defaultFee = Number(
                    fiesta.tasaAplicada ?? publicationFees.precio_publicacion_fiesta ?? 19.99
                  );
                  const feeInput =
                    fiestaCustomFeeById[fiesta.id] ?? defaultFee.toFixed(2);
                  const rejectVal = fiestaRejectReasonById[fiesta.id] || '';
                  const safeHref = getSafeExternalHref(fiesta.ticketUrl);
                  const isBusy = busyId === `fiesta-${fiesta.id}`;

                  return (
                    <div
                      key={fiesta.id}
                      className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
                        fiesta.estado === 'pendiente_revision'
                          ? 'border-amber-200 bg-amber-50/30'
                          : fiesta.estado === 'aprobada_pendiente_pago'
                          ? 'border-blue-200 bg-blue-50/25'
                          : 'border-rose-200 bg-rose-50/20'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row gap-4">
                        <div className="w-full sm:w-24 h-36 sm:h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                          {fiesta.imagenUrl ? (
                            <img
                              src={fiesta.imagenUrl}
                              alt={fiesta.titulo}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <PartyPopper className="w-7 h-7 text-amber-500" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            {fiesta.estado === 'pendiente_revision' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                Pendiente de revisión
                              </span>
                            )}
                            {fiesta.estado === 'aprobada_pendiente_pago' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-100 text-[#2563EB] border border-blue-200">
                                <CreditCard className="w-3 h-3" />
                                Aprobada · Pendiente de pago Stripe
                              </span>
                            )}
                            {fiesta.estado === 'rechazada' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-700 border border-rose-200">
                                <XCircle className="w-3 h-3" />
                                Rechazada
                              </span>
                            )}
                            <span className="text-slate-500 font-semibold">
                              Promotor: {fiesta.creadorNombre || fiesta.creadorId.slice(0, 12)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md ${
                                fiesta.tasaPagada
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {fiesta.tasaPagada ? 'Pago Stripe completado' : 'Sin pagar'}
                            </span>
                          </div>

                          <h3 className="font-display font-bold text-base text-slate-900">
                            {fiesta.titulo}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <MapPin className="w-3.5 h-3.5 text-amber-500" />
                              {fiesta.discoteca}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {formatModFiestaDate(fiesta.fecha)}
                            </span>
                            {safeHref && (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#2563EB] font-semibold hover:underline"
                              >
                                <span>Revisar enlace de entradas</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          {fiesta.motivoRechazo && (
                            <p className="text-xs text-rose-700">
                              <strong>Motivo actual:</strong> {fiesta.motivoRechazo}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                        <div className="lg:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Tasa (EUR)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              max={9999}
                              value={feeInput}
                              onChange={(e) =>
                                setFiestaCustomFeeById((prev) => ({
                                  ...prev,
                                  [fiesta.id]: e.target.value,
                                }))
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-7 py-2 text-xs sm:text-sm font-bold tabular-nums"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                              €
                            </span>
                          </div>
                        </div>

                        <div className="lg:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Pts entrada
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={MIN_TICKET_PURCHASE_POINTS}
                              max={MAX_TICKET_PURCHASE_POINTS}
                              step={1}
                              value={
                                fiestaPointsById[fiesta.id] ??
                                String(sanitizeTicketPurchasePoints(fiesta.puntosEntrada, DEFAULT_TICKET_PURCHASE_POINTS))
                              }
                              onChange={(e) =>
                                setFiestaPointsById((prev) => ({
                                  ...prev,
                                  [fiesta.id]: e.target.value,
                                }))
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm font-bold tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={savingFiestaPointsId === fiesta.id}
                              onClick={async () => {
                                const rawVal =
                                  fiestaPointsById[fiesta.id] ??
                                  String(sanitizeTicketPurchasePoints(fiesta.puntosEntrada, DEFAULT_TICKET_PURCHASE_POINTS));
                                setSavingFiestaPointsId(fiesta.id);
                                try {
                                  const savedPts = await updateFiestaTicketPoints(fiesta.id, rawVal);
                                  setFiestaPointsById((prev) => ({
                                    ...prev,
                                    [fiesta.id]: String(savedPts),
                                  }));
                                  onNotify(
                                    `Puntos por entrada actualizados a ${savedPts} pts UniLife`
                                  );
                                } catch (err) {
                                  onNotify(
                                    err instanceof Error
                                      ? err.message
                                      : 'No se pudieron guardar los puntos por entrada',
                                    'error'
                                  );
                                } finally {
                                  setSavingFiestaPointsId(null);
                                }
                              }}
                              className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              {savingFiestaPointsId === fiesta.id ? '...' : 'OK'}
                            </button>
                          </div>
                        </div>

                        <div className="lg:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Motivo si se rechaza
                          </label>
                          <input
                            type="text"
                            maxLength={240}
                            value={rejectVal}
                            onChange={(e) =>
                              setFiestaRejectReasonById((prev) => ({
                                ...prev,
                                [fiesta.id]: e.target.value,
                              }))
                            }
                            placeholder="Ej. Cartel incompleto o enlace roto..."
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          />
                        </div>

                        <div className="lg:col-span-5 flex flex-wrap items-center justify-end gap-2 lg:pt-4">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              const parsedFee = Number(String(feeInput).replace(',', '.'));
                              if (!Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee > 9999) {
                                onNotify('Introduce una tasa válida en euros', 'error');
                                return;
                              }
                              setBusyId(`fiesta-${fiesta.id}`);
                              try {
                                await moderateFiestaUniversitaria({
                                  fiestaId: fiesta.id,
                                  action: 'aprobar',
                                  tasaAplicada: parsedFee,
                                  moderatorUid: user.uid,
                                  targetTitle: fiesta.titulo,
                                  businessName: fiesta.creadorNombre || fiesta.discoteca,
                                });
                                onNotify(
                                  `Fiesta aprobada. Pago Stripe habilitado por ${parsedFee.toFixed(
                                    2
                                  )} €`
                                );
                              } catch {
                                onNotify('No se pudo aprobar la solicitud de fiesta', 'error');
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Aceptar y Habilitar Pago Stripe</span>
                          </button>

                          {fiesta.estado !== 'rechazada' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(`fiesta-${fiesta.id}`);
                                try {
                                  await moderateFiestaUniversitaria({
                                    fiestaId: fiesta.id,
                                    action: 'rechazar',
                                    motivoRechazo: rejectVal,
                                    moderatorUid: user.uid,
                                    targetTitle: fiesta.titulo,
                                    businessName: fiesta.creadorNombre || fiesta.discoteca,
                                  });
                                  onNotify('Solicitud rechazada', 'info');
                                } catch {
                                  onNotify('No se pudo rechazar la solicitud', 'error');
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rechazar</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(`fiesta-${fiesta.id}`);
                              try {
                                await deleteFiestaUniversitaria(fiesta.id);
                                onNotify('Fiesta eliminada', 'info');
                              } catch {
                                onNotify('No se pudo eliminar la fiesta', 'error');
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Borrar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bloque 3: Publicación Directa (Moderador 0 €) + Analítica y Tabla de Control Global */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Publicación directa gratuita del moderador */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCreatingDirectFiesta(true);
                try {
                  const parsedPts = Number(String(directPuntosEntrada).trim().replace(',', '.'));
                  if (
                    !Number.isFinite(parsedPts) ||
                    !Number.isInteger(parsedPts) ||
                    parsedPts < MIN_TICKET_PURCHASE_POINTS ||
                    parsedPts > MAX_TICKET_PURCHASE_POINTS
                  ) {
                    onNotify(
                      `Los puntos por entrada deben ser un número entero entre ${MIN_TICKET_PURCHASE_POINTS} y ${MAX_TICKET_PURCHASE_POINTS}.`,
                      'error'
                    );
                    setCreatingDirectFiesta(false);
                    return;
                  }
                  await createFiestaUniversitaria({
                    titulo: directTitulo,
                    discoteca: directDiscoteca,
                    fecha: directFecha,
                    imagenUrl: directImagenUrl,
                    ticketUrl: directTicketUrl,
                    creadorId: user.uid,
                    creadorNombre: 'Organización UniLife UCA',
                    creadorRol: 'moderador',
                    tasaAplicada: 0,
                    puntosEntrada: parsedPts,
                  });
                  setDirectTitulo('');
                  setDirectDiscoteca('');
                  setDirectFecha('');
                  setDirectTicketUrl('');
                  setDirectImagenUrl('');
                  setDirectPuntosEntrada(String(DEFAULT_TICKET_PURCHASE_POINTS));
                  onNotify(`Fiesta publicada en Inicio (0,00 € · +${parsedPts} pts por entrada)`);
                } catch (err) {
                  onNotify(
                    err instanceof Error ? err.message : 'No se pudo publicar la fiesta',
                    'error'
                  );
                } finally {
                  setCreatingDirectFiesta(false);
                }
              }}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Bloque 3 · Publicación Directa (0 €)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Publica fiestas oficiales directamente en Inicio sin pasar por Stripe.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold shrink-0">
                  Gratis (0,00 €)
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre de la fiesta
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={directTitulo}
                  onChange={(e) => setDirectTitulo(e.target.value)}
                  placeholder="Ej. Fiesta Bienvenida Ingeniería UCA"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discoteca / Local
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={directDiscoteca}
                    onChange={(e) => setDirectDiscoteca(e.target.value)}
                    placeholder="Ej. Sala Mamba"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha y hora
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={directFecha}
                    onChange={(e) => setDirectFecha(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Enlace de compra de entradas
                </label>
                <input
                  type="url"
                  required
                  maxLength={600}
                  value={directTicketUrl}
                  onChange={(e) => setDirectTicketUrl(e.target.value)}
                  placeholder="https://www.fourvenues.com/..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Puntos UniLife al confirmar compra de entrada (0–{MAX_TICKET_PURCHASE_POINTS} pts)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={MIN_TICKET_PURCHASE_POINTS}
                    max={MAX_TICKET_PURCHASE_POINTS}
                    step={1}
                    required
                    value={directPuntosEntrada}
                    onChange={(e) => setDirectPuntosEntrada(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-10 py-2 text-sm font-bold tabular-nums"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                    pts
                  </span>
                </div>
              </div>

              <PhotoPicker
                value={directImagenUrl}
                onChange={setDirectImagenUrl}
                label="Cartel de la fiesta (obligatorio)"
                shape="wide"
                onNotify={onNotify}
              />

              <button
                type="submit"
                disabled={creatingDirectFiesta}
                className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>
                  {creatingDirectFiesta
                    ? 'Publicando fiesta...'
                    : 'Publicar fiesta directa en Inicio (0 €)'}
                </span>
              </button>
            </form>

            {/* Analítica de ingresos, clics y Tabla de Control Global */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-2xl border border-emerald-200 p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Ingresos Totales Recaudados
                  </p>
                  <p className="font-display text-2xl font-extrabold text-emerald-600 tabular-nums mt-1">
                    {fiestasAnalytics.totalRevenueEur.toFixed(2)} €
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Cobros verificados por Stripe
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-violet-200 p-4">
                  <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-violet-600" />
                    <span>Clics Totales a Entradas</span>
                  </p>
                  <p className="font-display text-2xl font-extrabold text-violet-700 tabular-nums mt-1">
                    {fiestasAnalytics.totalClicks}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Visitas enviadas a ticketeras
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Fiestas Activas en Inicio
                  </p>
                  <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {fiestasAnalytics.published.length}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Visibles para estudiantes
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Tabla de Control Global y Analítica ({fiestas.length})
                  </h3>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-3.5">Evento / Local</th>
                      <th className="py-2.5 px-3.5">Promotor</th>
                      <th className="py-2.5 px-3.5">Fecha</th>
                      <th className="py-2.5 px-3.5">Estado y Pago</th>
                      <th className="py-2.5 px-3.5">Clics</th>
                      <th className="py-2.5 px-3.5">Tasa</th>
                      <th className="py-2.5 px-3.5">Pts entrada</th>
                      <th className="py-2.5 px-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {fiestas.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          Aún no hay fiestas registradas en Firestore.
                        </td>
                      </tr>
                    ) : (
                      fiestas.map((f) => {
                        const clicks = Math.max(0, Math.round(Number(f.contadorClics) || 0));
                        const feeEur = Number(f.tasaAplicada ?? 0);
                        const isPublished = f.estado === 'publicada';
                        const safeHref = getSafeExternalHref(f.ticketUrl);

                        return (
                          <tr key={f.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3.5 max-w-[190px]">
                              <p className="font-bold text-slate-900 truncate">{f.titulo}</p>
                              <p className="text-[11px] text-slate-500 truncate">{f.discoteca}</p>
                            </td>
                            <td className="py-2.5 px-3.5 whitespace-nowrap">
                              <span className="font-medium text-slate-800 block truncate max-w-[130px]">
                                {f.creadorNombre || f.creadorId.slice(0, 10)}
                              </span>
                              <span
                                className={`text-[10px] font-bold ${
                                  f.creadorRol === 'moderador'
                                    ? 'text-[#2563EB]'
                                    : 'text-amber-700'
                                }`}
                              >
                                {f.creadorRol === 'moderador' ? 'Moderador' : 'Empresario'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3.5 text-[11px] text-slate-600 whitespace-nowrap">
                              {formatModFiestaDate(f.fecha)}
                            </td>
                            <td className="py-2.5 px-3.5 whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-md font-bold text-[11px] ${
                                  isPublished
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : f.estado === 'aprobada_pendiente_pago'
                                    ? 'bg-blue-50 text-[#2563EB]'
                                    : f.estado === 'pendiente_revision'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {isPublished
                                  ? 'Publicada'
                                  : f.estado === 'aprobada_pendiente_pago'
                                  ? 'Esp. Stripe'
                                  : f.estado === 'pendiente_revision'
                                  ? 'Pendiente'
                                  : 'Rechazada/Oculta'}
                              </span>
                              <span className="block text-[10px] text-slate-500 mt-0.5">
                                {f.creadorRol === 'moderador'
                                  ? 'Directa'
                                  : f.tasaPagada
                                  ? 'Pagada Stripe'
                                  : 'No pagada'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3.5 font-extrabold text-violet-700 tabular-nums whitespace-nowrap">
                              {clicks}
                            </td>
                            <td className="py-2.5 px-3.5 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {feeEur.toFixed(2)} €
                            </td>
                            <td className="py-2.5 px-3.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={MIN_TICKET_PURCHASE_POINTS}
                                  max={MAX_TICKET_PURCHASE_POINTS}
                                  step={1}
                                  aria-label={`Puntos por entrada para ${f.titulo}`}
                                  value={
                                    fiestaPointsById[f.id] ??
                                    String(sanitizeTicketPurchasePoints(f.puntosEntrada, DEFAULT_TICKET_PURCHASE_POINTS))
                                  }
                                  onChange={(e) =>
                                    setFiestaPointsById((prev) => ({
                                      ...prev,
                                      [f.id]: e.target.value,
                                    }))
                                  }
                                  className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-bold tabular-nums"
                                />
                                <button
                                  type="button"
                                  disabled={savingFiestaPointsId === f.id}
                                  onClick={async () => {
                                    const rawVal =
                                      fiestaPointsById[f.id] ??
                                      String(sanitizeTicketPurchasePoints(f.puntosEntrada, DEFAULT_TICKET_PURCHASE_POINTS));
                                    setSavingFiestaPointsId(f.id);
                                    try {
                                      const savedPts = await updateFiestaTicketPoints(f.id, rawVal);
                                      setFiestaPointsById((prev) => ({
                                        ...prev,
                                        [f.id]: String(savedPts),
                                      }));
                                      onNotify(
                                        `Recompensa de «${f.titulo}» actualizada a ${savedPts} pts UniLife por entrada`
                                      );
                                    } catch (err) {
                                      onNotify(
                                        err instanceof Error
                                          ? err.message
                                          : 'No se pudieron guardar los puntos por entrada',
                                        'error'
                                      );
                                    } finally {
                                      setSavingFiestaPointsId(null);
                                    }
                                  }}
                                  className="px-2 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  {savingFiestaPointsId === f.id ? '...' : 'OK'}
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap space-x-2">
                              {safeHref && (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#2563EB] hover:underline font-semibold inline-flex items-center gap-0.5"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Link</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await moderateFiestaUniversitaria({
                                      fiestaId: f.id,
                                      action: isPublished ? 'ocultar' : 'republicar',
                                      moderatorUid: user.uid,
                                      targetTitle: f.titulo,
                                      businessName: f.creadorNombre || f.discoteca,
                                    });
                                    onNotify(
                                      isPublished
                                        ? 'Fiesta ocultada de Inicio'
                                        : 'Fiesta republicada en Inicio',
                                      'info'
                                    );
                                  } catch {
                                    onNotify('No se pudo actualizar el estado', 'error');
                                  }
                                }}
                                className={`font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${
                                  isPublished ? 'text-amber-700' : 'text-emerald-700'
                                }`}
                              >
                                {isPublished ? (
                                  <>
                                    <EyeOff className="w-3 h-3" /> Ocultar
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" /> Publicar
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await deleteFiestaUniversitaria(f.id);
                                    onNotify('Fiesta eliminada definitivamente', 'info');
                                  } catch {
                                    onNotify('No se pudo eliminar la fiesta', 'error');
                                  }
                                }}
                                className="font-semibold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> Borrar
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Bloque 4: Confirmación idempotente de compras de entradas + Auditoría */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (!purchaseFiestaId) {
                  onNotify('Selecciona una fiesta o pub.', 'error');
                  return;
                }
                if (!purchaseUserId) {
                  onNotify('Selecciona al estudiante comprador.', 'error');
                  return;
                }
                if (purchaseOrderId.trim().length < 3) {
                  onNotify('Introduce el ID de compra o pedido (mínimo 3 caracteres).', 'error');
                  return;
                }
                setConfirmingPurchase(true);
                try {
                  const res = await confirmTicketPurchase({
                    fiestaId: purchaseFiestaId,
                    orderId: purchaseOrderId,
                    userId: purchaseUserId,
                    moderatorUid: user.uid,
                  });
                  if (res.alreadyProcessed) {
                    onNotify(
                      `Este pedido ya fue confirmado previamente (${res.puntosAplicados} pts). No se duplicaron puntos.`,
                      'info'
                    );
                  } else {
                    onNotify(
                      `Compra confirmada: +${res.puntosAplicados} pts UniLife sumados a ${res.userName || 'el estudiante'} (${res.fiestaTitulo}).`
                    );
                    setPurchaseOrderId('');
                  }
                } catch (err) {
                  onNotify(
                    err instanceof Error ? err.message : 'No se pudo confirmar la compra.',
                    'error'
                  );
                } finally {
                  setConfirmingPurchase(false);
                }
              }}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5"
            >
              <div>
                <h2 className="font-display font-bold text-base text-slate-900">
                  Bloque 4 · Confirmar compra de entrada (+pts UniLife)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Registra un pedido confirmado (Fourvenues, Enterticket o taquilla). Si el mismo ID de pedido ya se procesó, no se duplicarán puntos.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fiesta / Pub
                </label>
                <select
                  value={purchaseFiestaId}
                  onChange={(e) => setPurchaseFiestaId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="">Selecciona una fiesta o pub...</option>
                  {fiestas.map((f) => {
                    const pts = sanitizeTicketPurchasePoints(f.puntosEntrada, DEFAULT_TICKET_PURCHASE_POINTS);
                    return (
                      <option key={f.id} value={f.id}>
                        {f.titulo} · {f.discoteca} (+{pts} pts)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estudiante
                </label>
                <select
                  value={purchaseUserId}
                  onChange={(e) => setPurchaseUserId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="">Selecciona un estudiante...</option>
                  {users
                    .filter((u) => u.role !== 'business')
                    .map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.name} ({u.faculty})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ID de compra / pedido
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={purchaseOrderId}
                  onChange={(e) => setPurchaseOrderId(e.target.value)}
                  placeholder="Ej. FV-2026-98432"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono"
                />
              </div>

              {purchaseFiestaId && (() => {
                const selectedFiesta = fiestas.find((f) => f.id === purchaseFiestaId);
                if (!selectedFiesta) return null;
                const ptsToFreeze = sanitizeTicketPurchasePoints(
                  selectedFiesta.puntosEntrada,
                  DEFAULT_TICKET_PURCHASE_POINTS
                );
                return (
                  <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-slate-700 flex items-center justify-between">
                    <span>Se registrarán y congelarán en esta compra:</span>
                    <strong className="text-[#2563EB] tabular-nums">+{ptsToFreeze} pts UniLife</strong>
                  </div>
                );
              })()}

              <button
                type="submit"
                disabled={confirmingPurchase}
                className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{confirmingPurchase ? 'Confirmando...' : 'Confirmar compra y sumar pts'}</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-slate-900">
                  Auditoría de compras confirmadas ({ticketPurchases.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Puntos congelados al confirmar
                </span>
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-3.5">Fiesta / Pub</th>
                    <th className="py-2.5 px-3.5">Estudiante</th>
                    <th className="py-2.5 px-3.5">ID pedido</th>
                    <th className="py-2.5 px-3.5">pts aplicados</th>
                    <th className="py-2.5 px-3.5">Origen</th>
                    <th className="py-2.5 px-3.5">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {ticketPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Aún no hay compras de entradas confirmadas.
                      </td>
                    </tr>
                  ) : (
                    ticketPurchases.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 max-w-[180px]">
                          <p className="font-bold text-slate-900 truncate">{p.fiestaTitulo}</p>
                          <p className="text-[11px] text-slate-500 truncate">{p.discoteca}</p>
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap font-medium text-slate-800">
                          {p.userName || p.userId.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {p.orderId}
                        </td>
                        <td className="py-2.5 px-3.5 font-extrabold text-emerald-700 tabular-nums whitespace-nowrap">
                          +{p.puntosAplicados} pts
                        </td>
                        <td className="py-2.5 px-3.5 text-[11px] text-slate-600 whitespace-nowrap">
                          {p.source === 'webhook' ? 'Webhook' : 'Moderador'}
                        </td>
                        <td className="py-2.5 px-3.5 text-[11px] text-slate-500 whitespace-nowrap">
                          {formatPenaltyDate({
                            id: p.id,
                            userId: p.userId,
                            type: 'credit_penalty',
                            creditsDeducted: 0,
                            reason: '',
                            moderatorUid: p.confirmedByUid,
                            seen: true,
                            createdAt: p.createdAt,
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 0: MODERATOR PUBLICATION NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5 text-[#2563EB]" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                  Notificaciones de Solicitudes de Publicación
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Avisos en tiempo real cuando un empresario solicita publicar en Pisos, Guía o
                  Fiestas, y cuando una solicitud se aprueba, rechaza o queda pagada.
                </p>
              </div>
            </div>
            {unreadModNotificationsCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const unreadIds = moderatorNotifications.filter((n) => !n.read).map((n) => n.id);
                    await markAllModeratorNotificationsRead(unreadIds);
                    onNotify('Todas las notificaciones marcadas como leídas', 'info');
                  } catch {
                    onNotify('No se pudieron marcar las notificaciones', 'error');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Marcar todas como leídas ({unreadModNotificationsCount})
              </button>
            )}
          </div>

          {moderatorNotifications.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Bell className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-900">Sin notificaciones todavía</p>
              <p className="text-sm text-slate-500 mt-1">
                Cuando un empresario cree un borrador de pago en Pisos o Guía o envíe una fiesta a
                revisión, aparecerá aquí al instante.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {moderatorNotifications.map((notif) => {
                const ts = notif.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
                const ms =
                  ts && typeof ts.toMillis === 'function'
                    ? ts.toMillis()
                    : ts && typeof ts.seconds === 'number'
                    ? ts.seconds * 1000
                    : 0;
                const dateLabel = ms
                  ? new Date(ms).toLocaleString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Reciente';
                const sectionLabel =
                  notif.section === 'pisos'
                    ? 'Pisos'
                    : notif.section === 'guia'
                    ? 'Guía'
                    : notif.section === 'hermandades'
                    ? 'Hermandades'
                    : 'Fiestas';
                const badgeClass =
                  notif.type === 'publication_paid'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : notif.type === 'publication_rejected'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : notif.type === 'publication_approved'
                    ? 'bg-blue-50 text-[#2563EB] border-blue-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200';
                const typeLabel =
                  notif.type === 'publication_paid'
                    ? 'Pagada y publicada'
                    : notif.type === 'publication_rejected'
                    ? 'Rechazada'
                    : notif.type === 'publication_approved'
                    ? 'Aprobada'
                    : 'Nueva solicitud';

                return (
                  <div
                    key={notif.id}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      notif.read
                        ? 'bg-white border-slate-200 opacity-80'
                        : 'bg-blue-50/40 border-blue-200 shadow-xs'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        {!notif.read && (
                          <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
                        )}
                        <span className={`px-2 py-0.5 rounded-md border ${badgeClass}`}>
                          {typeLabel}
                        </span>
                        <span className="text-slate-600">{sectionLabel}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{dateLabel}</span>
                        {typeof notif.amountEur === 'number' && (
                          <span className="text-emerald-700 font-bold tabular-nums">
                            {notif.amountEur.toFixed(2)} €
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{notif.message}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setTab(
                            notif.section === 'fiestas'
                              ? 'fiestas'
                              : notif.section === 'hermandades'
                              ? 'hermandades'
                              : 'business-requests'
                          );
                          if (!notif.read) {
                            void markModeratorNotificationRead(notif.id, true).catch(() => undefined);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {notif.section === 'fiestas'
                          ? 'Ver en Fiestas'
                          : notif.section === 'hermandades'
                          ? 'Ver en Hermandades'
                          : 'Ver en Solicitudes'}
                      </button>
                      {!notif.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await markModeratorNotificationRead(notif.id, true);
                            } catch {
                              onNotify('No se pudo marcar como leída', 'error');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Marcar leída
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteModeratorNotification(notif.id);
                          } catch {
                            onNotify('No se pudo borrar la notificación', 'error');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: REPORTS QUEUE */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
              <p className="font-bold text-slate-900">Cola de reportes vacía</p>
              <p className="text-sm text-slate-500 mt-1">
                Cuando un estudiante reporte una publicación o reseña, aparecerá aquí al instante.
              </p>
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span
                      className={
                        rep.status === 'pending'
                          ? 'text-rose-600'
                          : rep.status === 'resolved'
                          ? 'text-emerald-600'
                          : 'text-slate-500'
                      }
                    >
                      {rep.status === 'pending'
                        ? 'Pendiente'
                        : rep.status === 'resolved'
                        ? 'Resuelto'
                        : 'Desestimado'}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-[#2563EB]">{rep.targetCollection}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">Reportado por {rep.reporterName}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">{rep.targetTitle}</h3>
                  <p className="text-xs text-slate-600">
                    <strong>Motivo:</strong> {rep.reason}
                    {rep.details ? ` — ${rep.details}` : ''}
                  </p>
                </div>

                {rep.status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {rep.targetCollection === 'hermandades' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setTab('hermandades')}
                          className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] border border-blue-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Gestionar en Hermandades</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={async () => {
                            setBusyId(rep.id);
                            try {
                              await resolveModerationReport(rep.id, 'resolved');
                              onNotify('Reporte de hermandad marcado como resuelto');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Resolver</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={async () => {
                            setBusyId(rep.id);
                            try {
                              await resolveModerationReport(
                                rep.id,
                                'resolved',
                                rep.targetCollection,
                                rep.targetId,
                                'flag'
                              );
                              onNotify('Contenido ocultado y reporte resuelto');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Ocultar</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={async () => {
                            setBusyId(rep.id);
                            try {
                              await resolveModerationReport(
                                rep.id,
                                'resolved',
                                rep.targetCollection,
                                rep.targetId,
                                'delete'
                              );
                              onNotify('Contenido eliminado definitivamente');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={async () => {
                        setBusyId(rep.id);
                        try {
                          await resolveModerationReport(rep.id, 'dismissed');
                          onNotify('Reporte desestimado', 'info');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Desestimar
                    </button>
                  </div>
                )}

                {rep.status === 'dismissed' && isModerator && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === rep.id || deletingReport}
                      onClick={() => setReportToDelete(rep)}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 1B: BUSINESS REQUESTS PRE-MODERATION */}
      {tab === 'business-requests' && (
        <div className="space-y-5">
          {awaitingPaymentBusinessRequests.length > 0 && (
            <div className="bg-white rounded-2xl border border-amber-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm sm:text-base text-slate-900">
                    Borradores de empresarios pendientes de pago ({awaitingPaymentBusinessRequests.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Anuncios de pago creados en Pisos y Guía que esperan confirmación de Stripe para
                    activarse automáticamente.
                  </p>
                </div>
              </div>
              <div className="space-y-2.5">
                {awaitingPaymentBusinessRequests.map((req) => {
                  const isHousing = req.kind === 'housing';
                  const title = isHousing
                    ? req.item.title || `${req.item.barrio} · ${req.item.budget}€/mes`
                    : req.item.name;
                  const bizName =
                    req.item.businessName || (isHousing ? req.item.name : req.item.author) || 'Empresario';
                  const fee = isHousing
                    ? publicationFees.precio_publicacion_pisos
                    : publicationFees.precio_publicacion_guia;
                  return (
                    <div
                      key={`await-${req.key}`}
                      className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold">
                            Pendiente de pago · {fee.toFixed(2)} €
                          </span>
                          <span className="font-semibold text-[#2563EB]">
                            {isHousing ? 'Pisos' : 'Guía Estudiantil'}
                          </span>
                          <span className="text-slate-500">{bizName}</span>
                        </div>
                        <p className="font-bold text-slate-900 truncate">{title}</p>
                        {(req.item.businessEmail || req.item.businessPhone) && (
                          <p className="text-slate-500 truncate">
                            {[req.item.businessEmail, req.item.businessPhone].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteContentItem(req.kind, req.item.id);
                            onNotify('Borrador eliminado', 'info');
                          } catch {
                            onNotify('No se pudo eliminar el borrador', 'error');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold shrink-0 cursor-pointer"
                      >
                        Eliminar borrador
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {pendingBusinessRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Building2 className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
              <p className="font-bold text-slate-900">
                No hay solicitudes de empresarios pendientes
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Cuando un propietario o comercio envíe un piso o local para Guía Estudiantil,
                aparecerá aquí para revisarlo antes de hacerse público.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingBusinessRequests.map((req) => {
                const isHousing = req.kind === 'housing';
                const h = isHousing ? req.item : null;
                const s = !isHousing ? req.item : null;
                const photoUrl = h?.photo || s?.photo;
                const bizName = h?.businessName || s?.businessName || h?.name || s?.author || 'Empresario';
                const bizEmail = h?.businessEmail || s?.businessEmail;
                const bizPhone = h?.businessPhone || s?.businessPhone;
                const reasonVal = rejectionReasonsById[req.key] || '';

                return (
                  <div
                    key={req.key}
                    className="bg-white rounded-2xl border border-amber-200 p-5 space-y-4 shadow-xs"
                  >
                    <div className="flex flex-col md:flex-row gap-4 justify-between">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        {photoUrl && (
                          <img
                            src={photoUrl}
                            alt={h ? h.title || h.barrio : s?.name || 'Solicitud'}
                            className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md ${
                                isHousing
                                  ? 'bg-blue-500/12 text-[#2563EB]'
                                  : 'bg-amber-500/15 text-amber-700'
                              }`}
                            >
                              {isHousing ? (
                                <>
                                  <Home className="w-3.5 h-3.5" />
                                  <span>Piso en Alquiler</span>
                                </>
                              ) : (
                                <>
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>Local en Guía Estudiantil</span>
                                </>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              Pendiente de revisión
                            </span>
                            <span className="text-slate-500 inline-flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5" />
                              {bizName}
                            </span>
                          </div>

                          <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                            {h
                              ? h.title || `Piso en ${h.barrio} (${h.budget}€/mes)`
                              : s?.name}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span>
                              <strong>Zona:</strong> {h ? h.barrio : s?.barrio}
                            </span>
                            {h && (
                              <span>
                                <strong>Precio:</strong> {h.budget}€/mes
                              </span>
                            )}
                            {s && (
                              <>
                                <span>
                                  <strong>Categoría:</strong> {s.category}
                                </span>
                                <span>
                                  <strong>Tarifa / Oferta:</strong> {s.price} · {s.badge}
                                </span>
                              </>
                            )}
                            {(h?.locationName || s?.locationName) && (
                              <span>
                                <strong>Ubicación:</strong> {h?.locationName || s?.locationName}
                              </span>
                            )}
                          </div>

                          {(h?.schedule || s?.schedule || h?.conditions || s?.conditions) && (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                              {(h?.schedule || s?.schedule) && (
                                <span>
                                  <strong>Horario:</strong> {h?.schedule || s?.schedule}
                                </span>
                              )}
                              {(h?.conditions || s?.conditions) && (
                                <span>
                                  <strong>Condiciones:</strong> {h?.conditions || s?.conditions}
                                </span>
                              )}
                            </div>
                          )}

                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {h ? h.bio : s?.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
                            {bizEmail && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3.5 h-3.5 text-slate-400" />
                                {bizEmail}
                              </span>
                            )}
                            {bizPhone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3.5 h-3.5 text-slate-400" />
                                {bizPhone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <input
                        type="text"
                        maxLength={240}
                        value={reasonVal}
                        onChange={(e) =>
                          setRejectionReasonsById((prev) => ({
                            ...prev,
                            [req.key]: e.target.value,
                          }))
                        }
                        placeholder="Motivo si se rechaza (opcional, lo verá el empresario)..."
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === req.key}
                          onClick={async () => {
                            setBusyId(req.key);
                            try {
                              await moderateBusinessSubmission(
                                req.kind,
                                req.item.id,
                                'approved',
                                undefined,
                                {
                                  moderatorUid: user.uid,
                                  targetTitle: h ? h.title || h.barrio : s?.name,
                                  businessName: bizName,
                                }
                              );
                              onNotify('Solicitud aprobada y publicada en la web');
                            } catch {
                              onNotify('No se pudo aprobar la solicitud', 'error');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aceptar y publicar</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === req.key}
                          onClick={async () => {
                            setBusyId(req.key);
                            try {
                              await moderateBusinessSubmission(
                                req.kind,
                                req.item.id,
                                'rejected',
                                reasonVal,
                                {
                                  moderatorUid: user.uid,
                                  targetTitle: h ? h.title || h.barrio : s?.name,
                                  businessName: bizName,
                                }
                              );
                              onNotify('Solicitud rechazada', 'info');
                            } catch {
                              onNotify('No se pudo rechazar la solicitud', 'error');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rechazar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {reviewedBusinessRequests.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-slate-900">
                Solicitudes revisadas ({reviewedBusinessRequests.length})
              </h3>
              <div className="space-y-2">
                {reviewedBusinessRequests.map((req) => {
                  const isApproved = req.item.status === 'approved';
                  const title =
                    req.kind === 'housing'
                      ? req.item.title || `${req.item.barrio} · ${req.item.budget}€/mes`
                      : req.item.name;
                  return (
                    <div
                      key={`rev-${req.key}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#2563EB]">
                            {req.kind === 'housing' ? 'Piso' : 'Guía Estudiantil'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold ${
                              isApproved
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : 'bg-rose-500/15 text-rose-700'
                            }`}
                          >
                            {isApproved ? 'Aprobado' : 'Rechazado'}
                          </span>
                          <span className="text-slate-500">
                            {req.item.businessName ||
                              (req.kind === 'housing' ? req.item.name : req.item.author)}
                          </span>
                        </div>
                        <p className="font-semibold text-slate-900 truncate">{title}</p>
                        {req.item.rejectionReason && (
                          <p className="text-rose-700">Motivo: {req.item.rejectionReason}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateBusinessSubmission(
                              req.kind,
                              req.item.id,
                              isApproved ? 'rejected' : 'approved'
                            );
                            onNotify(
                              isApproved ? 'Publicación rechazada/retirada' : 'Solicitud aprobada y publicada',
                              'info'
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                        >
                          {isApproved ? 'Retirar' : 'Aprobar y publicar'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteContentItem(req.kind, req.item.id);
                            onNotify('Registro eliminado', 'info');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 font-semibold cursor-pointer"
                        >
                          Borrar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GLOBAL CONTENT MANAGEMENT */}
      {tab === 'content' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
            <select
              value={contentFilter}
              onChange={(e) =>
                setContentFilter(
                  e.target.value as
                    | 'all'
                    | 'housing'
                    | 'reviews'
                    | 'notes'
                    | 'tutors'
                    | 'meetups'
                    | 'spots'
                    | 'carpools'
                )
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium"
            >
              <option value="all">Todas las colecciones</option>
              <option value="housing">Pisos y Compis</option>
              <option value="carpools">Coche compartido / Trayectos</option>
              <option value="reviews">Reseñas</option>
              <option value="notes">Apuntes</option>
              <option value="tutors">Clases Particulares</option>
              <option value="meetups">Quedadas</option>
              <option value="spots">Guía Local</option>
            </select>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título o autor..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Colección</th>
                  <th className="py-3 px-4">Título / Contenido</th>
                  <th className="py-3 px-4">Autor</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {unifiedContent.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                      No hay registros publicados en Firestore todavía. Pulsa "Publicar catálogo UCA en
                      Firestore" arriba para inicializar la base de datos.
                    </td>
                  </tr>
                ) : (
                  unifiedContent.map((row) => (
                    <tr key={`${row.col}-${row.id}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs font-semibold text-[#2563EB]">{row.col}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 max-w-xs truncate">
                        {row.title}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{row.author}</td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            row.status === 'active' || row.status === 'approved'
                              ? 'text-emerald-600'
                              : row.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {row.status === 'active' || row.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await setContentStatus(
                                row.col,
                                row.id,
                                row.col === 'meetups' ? 'cancelled' : 'flagged'
                              );
                              onNotify('Publicación ocultada', 'info');
                            }}
                            className="text-xs font-semibold text-amber-700 hover:underline inline-flex items-center gap-1"
                          >
                            <EyeOff className="w-3.5 h-3.5" /> Ocultar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await setContentStatus(
                                row.col,
                                row.id,
                                row.status === 'pending' || row.status === 'rejected'
                                  ? 'approved'
                                  : 'active'
                              );
                              onNotify('Publicación restaurada');
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Restaurar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteContentItem(row.col, row.id);
                            onNotify('Elemento eliminado', 'info');
                          }}
                          className="text-xs font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Borrar
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REGISTERED USERS & LIVE PRESENCE */}
      {tab === 'users' && (
        <ModerationUsersTab
          currentUser={user}
          isModerator={isModerator}
          initialUsers={users}
          penaltiesByUid={penaltiesByUid}
          effectiveCreditsByUid={effectiveCreditsByUid}
          penaltyStats={penaltyStats}
          onOpenPenaltyHistory={(target) => setHistoryTargetUser(target)}
          onOpenPenaltyModal={(target) => {
            setPenaltyTargetUser(target);
            setPenaltyCredits(15);
            setPenaltyReason('');
          }}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: ANONYMOUS SUGGESTIONS */}
      {tab === 'suggestions' && (
        <div className="space-y-3">
          {suggestions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <MessageSquare className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-900">Buzón anónimo vacío</p>
              <p className="text-sm text-slate-500 mt-1">
                Cuando los estudiantes envíen sugerencias desde el final del Inicio aparecerán aquí sin datos del remitente.
              </p>
            </div>
          ) : (
            suggestions.map((sug) => {
              const rawTs = sug.createdAt as
                | { toMillis?: () => number; seconds?: number }
                | number
                | undefined;
              const millis =
                typeof rawTs === 'number'
                  ? rawTs
                  : rawTs && typeof rawTs.toMillis === 'function'
                  ? rawTs.toMillis()
                  : rawTs && typeof rawTs.seconds === 'number'
                  ? rawTs.seconds * 1000
                  : 0;
              const dateLabel = millis
                ? new Date(millis).toLocaleString('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Reciente';

              return (
                <div
                  key={sug.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          sug.status === 'new'
                            ? 'bg-blue-500/12 text-[#2563EB]'
                            : 'bg-emerald-500/12 text-emerald-600'
                        }`}
                      >
                        {sug.status === 'new' ? 'Nueva' : 'Revisada'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">Remitente 100% anónimo</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {dateLabel}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {sug.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = sug.status === 'new' ? 'reviewed' : 'new';
                        await updateAnonymousSuggestionStatus(sug.id, nextStatus, sug.isLocalOnly);
                        onNotify(
                          nextStatus === 'reviewed'
                            ? 'Sugerencia marcada como revisada'
                            : 'Sugerencia marcada como nueva',
                          'info'
                        );
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{sug.status === 'new' ? 'Marcar revisada' : 'Reabrir'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAnonymousSuggestion(sug.id, sug.isLocalOnly);
                        onNotify('Sugerencia eliminada', 'info');
                      }}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 5: COLLABORATION PROPOSALS */}
      {tab === 'collaborations' && (
        <div className="space-y-3">
          {collaborations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Handshake className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-900">Sin propuestas de colaboración todavía</p>
              <p className="text-sm text-slate-500 mt-1">
                Las propuestas enviadas desde "¿Tienes algo que aportar? Colabora con nosotros" en Inicio aparecerán aquí.
              </p>
            </div>
          ) : (
            collaborations.map((col) => {
              const rawTs = col.createdAt as
                | { toMillis?: () => number; seconds?: number }
                | number
                | undefined;
              const millis =
                typeof rawTs === 'number'
                  ? rawTs
                  : rawTs && typeof rawTs.toMillis === 'function'
                  ? rawTs.toMillis()
                  : rawTs && typeof rawTs.seconds === 'number'
                  ? rawTs.seconds * 1000
                  : 0;
              const dateLabel = millis
                ? new Date(millis).toLocaleString('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Reciente';

              return (
                <div
                  key={col.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          col.status === 'new'
                            ? 'bg-blue-500/12 text-[#2563EB]'
                            : 'bg-emerald-500/12 text-emerald-600'
                        }`}
                      >
                        {col.status === 'new' ? 'Nueva' : 'Revisada'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">
                        {col.contact ? `Contacto: ${col.contact}` : 'Sin contacto indicado'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {dateLabel}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {col.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = col.status === 'new' ? 'reviewed' : 'new';
                        await updateCollaborationStatus(col.id, nextStatus, col.isLocalOnly);
                        onNotify(
                          nextStatus === 'reviewed'
                            ? 'Propuesta marcada como revisada'
                            : 'Propuesta marcada como nueva',
                          'info'
                        );
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{col.status === 'new' ? 'Marcar revisada' : 'Reabrir'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCollaborationProposal(col.id, col.isLocalOnly);
                        onNotify('Propuesta eliminada', 'info');
                      }}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 6: FIREBASE CONSOLE SETUP GUIDE */}
      {tab === 'firebase-guide' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 max-w-3xl">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">
              Puesta en marcha con Firebase Console (Tiempo Real)
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Tu proyecto <span className="font-mono font-semibold">{firebaseConfig.projectId}</span>{' '}
              y la base de datos Firestore ya están conectados con reglas de seguridad desplegadas.
            </p>
          </div>

          <ol className="space-y-4 text-sm text-slate-700 list-decimal pl-5">
            <li>
              <strong>Verifica Authentication y Dominios Autorizados:</strong> En Firebase Console
              → <em>Authentication → Settings → Authorized domains</em>, asegúrate de añadir el
              dominio compartido de la app (<span className="font-mono text-xs">ais-pre-...run.app</span>{' '}
              o tu dominio propio) para que el botón <em>Continuar con Google</em> funcione para
              cualquier cliente.
            </li>
            <li>
              <strong>Proveedores de inicio de sesión:</strong> Google ya está listo. Si además
              quieres permitir registro manual con correo <span className="font-mono text-xs">@alum.uca.es</span>,
              activa <em>Correo electrónico/contraseña</em> en <em>Authentication → Sign-in method</em>.
            </li>
            <li>
              <strong>Inicializa los datos UCA en Firestore:</strong> Pulsa el botón{' '}
              <em>"Publicar catálogo UCA en Firestore"</em> de esta misma pantalla (arriba a la
              derecha) para cargar asignaturas, pisos, apuntes y quedadas iniciales en tiempo real.
            </li>
            <li>
              <strong>Firebase Storage (opcional para PDFs):</strong> Si los estudiantes suben PDFs
              directamente en vez de enlaces de Google Drive, entra en Firebase Console →{' '}
              <em>Storage → Rules</em> y permite escritura a usuarios autenticados con{' '}
              <span className="font-mono text-xs">request.auth != null</span>.
            </li>
            <li>
              <strong>Rol Moderador vs Clientes:</strong> Tu correo{' '}
              <span className="font-mono text-xs">{MODERATOR_EMAIL}</span> tiene rol de Moderador
              automático. Cualquier otro usuario entra como Cliente y puedes suspenderlo o
              promoverlo desde la pestaña <em>Usuarios y Roles</em>.
            </li>
          </ol>

          <a
            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/overview`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <span>Abrir Firebase Console ({firebaseConfig.projectId})</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      <Modal
        isOpen={Boolean(penaltyTargetUser)}
        onClose={() => {
          if (!penaltyBusy) setPenaltyTargetUser(null);
        }}
        title={
          <span className="inline-flex items-center gap-2">
            <Skull className="w-4 h-4 text-rose-600" />
            <span>Restar pts UniLife</span>
          </span>
        }
      >
        {penaltyTargetUser && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!penaltyReason.trim() || penaltyReason.trim().length < 3) {
                onNotify('Indica el motivo del mal comportamiento (mínimo 3 caracteres)', 'error');
                return;
              }
              setPenaltyBusy(true);
              try {
                const res = await deductUserCreditsWithPenalty({
                  targetUid: penaltyTargetUser.uid,
                  creditsToDeduct: penaltyCredits,
                  reason: penaltyReason,
                  moderatorUid: user.uid,
                  currentCreditsHint:
                    effectiveCreditsByUid.get(penaltyTargetUser.uid) ?? penaltyTargetUser.credits ?? 0,
                });
                onNotify(
                  `Se restaron ${res.deducted} pts a ${penaltyTargetUser.name} (saldo: ${res.nextCredits} pts)`
                );
                setPenaltyTargetUser(null);
              } catch (err) {
                const msg =
                  err instanceof Error ? err.message : 'No se pudieron restar los puntos';
                onNotify(msg, 'error');
              } finally {
                setPenaltyBusy(false);
              }
            }}
            className="p-4 sm:p-5 space-y-4"
          >
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Estudiante</p>
                <p className="text-sm font-bold text-slate-900">{penaltyTargetUser.name}</p>
                {(penaltiesByUid[penaltyTargetUser.uid]?.length || 0) > 0 && (
                  <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
                    Historial previo: {penaltiesByUid[penaltyTargetUser.uid].length}{' '}
                    {penaltiesByUid[penaltyTargetUser.uid].length === 1 ? 'vez' : 'veces'} (-
                    {penaltiesByUid[penaltyTargetUser.uid].reduce(
                      (sum, p) => sum + (p.creditsDeducted || 0),
                      0
                    )}{' '}
                    pts)
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Saldo actual</p>
                <p className="text-sm font-extrabold tabular-nums text-slate-900">
                  {effectiveCreditsByUid.get(penaltyTargetUser.uid) ?? penaltyTargetUser.credits ?? 0} pts
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Puntos a restar
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[5, 10, 20, 30, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setPenaltyCredits(amt)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      penaltyCredits === amt
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    -{amt} pts
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                max={10000}
                required
                value={penaltyCredits}
                onChange={(e) =>
                  setPenaltyCredits(Math.min(10000, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Motivo (comportamiento)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  'spam o publicaciones repetidas',
                  'falta de respeto en la comunidad',
                  'apuntes falsos o engañosos',
                  'incumplimiento de normas del campus',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPenaltyReason(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      penaltyReason === preset
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                minLength={3}
                maxLength={240}
                value={penaltyReason}
                onChange={(e) => setPenaltyReason(e.target.value)}
                placeholder="Describe brevemente el mal comportamiento..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Vista previa de la notificación al cliente (arriba a la derecha):
              </p>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-950 text-white border border-rose-500/75 ring-1 ring-rose-500/35 text-xs flex items-start gap-2">
                <Skull className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-snug">
                  Se te han restado {penaltyCredits} pts UniLife por:{' '}
                  {penaltyReason.trim() || '[motivo del comportamiento]'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={penaltyBusy}
                onClick={() => setPenaltyTargetUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={penaltyBusy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Skull className="w-3.5 h-3.5" />
                <span>{penaltyBusy ? 'Aplicando...' : 'Aplicar penalización'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(historyTargetUser)}
        onClose={() => setHistoryTargetUser(null)}
        maxWidthClass="max-w-lg"
        title={
          <span className="inline-flex items-center gap-2">
            <History className="w-4 h-4 text-rose-600" />
            <span>Historial de pts restados</span>
          </span>
        }
      >
        {historyTargetUser && (() => {
          const list = penaltiesByUid[historyTargetUser.uid] || [];
          const totalDeducted = list.reduce((sum, p) => sum + (p.creditsDeducted || 0), 0);

          return (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Estudiante</p>
                  <p className="text-sm font-bold text-slate-900">{historyTargetUser.name}</p>
                  <p className="text-[11px] text-slate-500">{historyTargetUser.faculty}</p>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-[11px] text-slate-500">Veces penalizado</p>
                    <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {list.length} {list.length === 1 ? 'vez' : 'veces'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Total restado</p>
                    <p className="text-sm font-extrabold text-rose-600 tabular-nums">
                      -{totalDeducted} pts
                    </p>
                  </div>
                </div>
              </div>

              {list.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Este estudiante no tiene penalizaciones de puntos registradas.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                  {list.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold tabular-nums">
                          <Skull className="w-3.5 h-3.5 text-rose-500" />
                          -{item.creditsDeducted} pts
                        </span>
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatPenaltyDate(item)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-800 leading-snug">
                        <strong className="font-semibold text-slate-900">
                          #{list.length - idx} · Motivo:
                        </strong>{' '}
                        {item.reason}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Estado de aviso:{' '}
                        <span className={item.seen ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                          {item.seen ? 'Notificación vista por el estudiante' : 'Pendiente de ver'}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = historyTargetUser;
                    setHistoryTargetUser(null);
                    setPenaltyTargetUser(target);
                    setPenaltyCredits(15);
                    setPenaltyReason('');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Skull className="w-3.5 h-3.5" />
                  <span>Restar más pts</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTargetUser(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal
        isOpen={Boolean(reportToDelete)}
        onClose={() => {
          if (!deletingReport) setReportToDelete(null);
        }}
        title={
          <span className="inline-flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" />
            <span>Eliminar reporte desestimado</span>
          </span>
        }
      >
        {reportToDelete && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              ¿Eliminar este reporte de forma permanente? Dejará de mostrarse en la cola de
              moderación y esta acción no se puede deshacer.
            </p>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 space-y-1 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-500">
                <span className="text-[#2563EB]">{reportToDelete.targetCollection}</span>
                <span>·</span>
                <span>Reportado por {reportToDelete.reporterName}</span>
              </div>
              <p className="font-bold text-slate-900 text-sm">{reportToDelete.targetTitle}</p>
              <p className="text-slate-600">
                <strong>Motivo:</strong> {reportToDelete.reason}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingReport}
                onClick={() => setReportToDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingReport}
                onClick={async () => {
                  if (!isModerator || !user) {
                    onNotify('Solo un moderador puede eliminar reportes', 'error');
                    return;
                  }
                  setDeletingReport(true);
                  setBusyId(reportToDelete.id);
                  try {
                    await deleteModerationReport(reportToDelete.id);
                    onNotify('Reporte desestimado eliminado definitivamente', 'info');
                    setReportToDelete(null);
                  } catch (err) {
                    onNotify(
                      err instanceof Error ? err.message : 'No se pudo eliminar el reporte',
                      'error'
                    );
                  } finally {
                    setDeletingReport(false);
                    setBusyId(null);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingReport ? 'Eliminando...' : 'Eliminar definitivamente'}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
