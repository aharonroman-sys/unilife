import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  CreditCard,
  Radio,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEFAULT_PUBLICATION_FEES } from '../services/firestoreService';
import type {
  AnonymousSuggestion,
  CollaborationProposal,
  FiestaUniversitaria,
  HousingListing,
  LeaderboardEntry,
  LocalSpot,
  Meetup,
  ModerationReport,
  PaymentTransaction,
  PublicationFeesConfig,
  TicketPurchaseRecord,
  UserProfile,
} from '../types/unilife';

interface ModerationChartsTabProps {
  isModerator: boolean;
  users: UserProfile[];
  housing: HousingListing[];
  spots: LocalSpot[];
  meetups: Meetup[];
  fiestas: FiestaUniversitaria[];
  suggestions: AnonymousSuggestion[];
  collaborations: CollaborationProposal[];
  reports: ModerationReport[];
  paymentTransactions: PaymentTransaction[];
  publicationFees?: PublicationFeesConfig;
  leaderboard: LeaderboardEntry[];
  effectiveCreditsByUid: Map<string, number>;
  ticketPurchases: TicketPurchaseRecord[];
  onlineCount?: number;
  registeredOnlineCount?: number;
  guestOnlineCount?: number;
  dataErrors?: string[];
}

function toTimestampMs(raw: unknown): number | null {
  if (!raw) return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.getTime();
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof raw === 'object') {
    const obj = raw as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      return obj.seconds * 1000;
    }
  }
  return null;
}

function dayKeyLocal(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortDayLabel(key: string): string {
  const [, m, d] = key.split('-');
  return `${Number(d)}/${Number(m)}`;
}

function startOfDayLocal(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatEur(value: number): string {
  return value.toLocaleString('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function EmptyChartState({
  title = 'Sin datos todavía',
  detail,
}: {
  title?: string;
  detail: string;
}) {
  return (
    <div className="h-[220px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center px-4 gap-1.5">
      <BarChart3 className="w-6 h-6 text-slate-400" aria-hidden="true" />
      <p className="text-sm font-bold text-slate-700">{title}</p>
      <p className="text-xs text-slate-500 max-w-xs leading-relaxed">{detail}</p>
    </div>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-card)',
  borderColor: 'var(--border-subtle)',
  borderRadius: '12px',
  color: 'var(--text-primary)',
  fontSize: '12px',
  boxShadow: 'var(--card-shadow)',
};

const ROLE_COLORS = {
  student: '#2563EB',
  business: '#F59E0B',
  moderator: '#10B981',
};

const CONTENT_COLORS = {
  quedadas: '#2563EB',
  fiestas: '#EC4899',
  pisos: '#10B981',
  guia: '#F59E0B',
};

const MOD_STATUS_COLORS = {
  pendientes: '#F59E0B',
  esperandoPago: '#8B5CF6',
  aprobados: '#10B981',
  rechazados: '#EF4444',
};

export function ModerationChartsTab({
  isModerator,
  users,
  housing,
  spots,
  meetups,
  fiestas,
  suggestions,
  collaborations,
  reports,
  paymentTransactions,
  publicationFees = DEFAULT_PUBLICATION_FEES,
  leaderboard,
  effectiveCreditsByUid,
  ticketPurchases,
  onlineCount,
  registeredOnlineCount,
  guestOnlineCount,
  dataErrors = [],
}: ModerationChartsTabProps) {
  const [contentGranularity, setContentGranularity] = useState<'week' | 'day'>('week');

  const today = useMemo(() => startOfDayLocal(new Date()), []);
  const todayKey = useMemo(() => dayKeyLocal(today.getTime()), [today]);

  // 1) Users analytics (collection: users, excluding suspended accounts where isBanned === true)
  const userStats = useMemo(() => {
    const activeUsers = users.filter((u) => !u.isBanned);
    let students = 0;
    let business = 0;
    let moderators = 0;
    let registeredToday = 0;
    let missingCreatedAt = 0;

    const last30Keys: string[] = [];
    const dailyMap = new Map<string, number>();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = dayKeyLocal(d.getTime());
      last30Keys.push(key);
      dailyMap.set(key, 0);
    }

    let datedInWindow = 0;
    for (const u of activeUsers) {
      if (u.role === 'business') business++;
      else if (u.role === 'moderator') moderators++;
      else students++; // includes 'student' and legacy 'client'

      const ms = toTimestampMs(u.createdAt);
      if (ms === null) {
        missingCreatedAt++;
        continue;
      }
      const key = dayKeyLocal(ms);
      if (key === todayKey) registeredToday++;
      if (dailyMap.has(key)) {
        dailyMap.set(key, (dailyMap.get(key) || 0) + 1);
        datedInWindow++;
      }
    }

    const dailySeries = last30Keys.map((key) => ({
      dateKey: key,
      label: shortDayLabel(key),
      registros: dailyMap.get(key) || 0,
    }));

    const roleSeries = [
      { name: 'Estudiantes', value: students, color: ROLE_COLORS.student },
      { name: 'Empresarios', value: business, color: ROLE_COLORS.business },
      { name: 'Moderadores', value: moderators, color: ROLE_COLORS.moderator },
    ].filter((entry) => entry.value > 0);

    return {
      total: activeUsers.length,
      students,
      business,
      moderators,
      registeredToday,
      missingCreatedAt,
      datedInWindow,
      dailySeries,
      roleSeries,
    };
  }, [users, today, todayKey]);

  // 2) Content created analytics (meetups, fiestasUniversitarias, housing, spots)
  const contentStats = useMemo(() => {
    const realMeetups = meetups.filter((m) => !m.isSeedPreview);
    const realHousing = housing.filter((h) => !h.isSeedPreview);
    const realSpots = spots.filter((s) => !s.isSeedPreview);
    const realFiestas = fiestas;

    const total =
      realMeetups.length + realFiestas.length + realHousing.length + realSpots.length;

    const totalsSeries = [
      { name: 'Quedadas', total: realMeetups.length, color: CONTENT_COLORS.quedadas },
      { name: 'Fiestas', total: realFiestas.length, color: CONTENT_COLORS.fiestas },
      { name: 'Pisos', total: realHousing.length, color: CONTENT_COLORS.pisos },
      { name: 'Guía', total: realSpots.length, color: CONTENT_COLORS.guia },
    ];

    const records: Array<{ kind: 'quedadas' | 'fiestas' | 'pisos' | 'guia'; ms: number | null }> = [
      ...realMeetups.map((m) => ({ kind: 'quedadas' as const, ms: toTimestampMs(m.createdAt) })),
      ...realFiestas.map((f) => ({ kind: 'fiestas' as const, ms: toTimestampMs(f.fechaCreacion) })),
      ...realHousing.map((h) => ({ kind: 'pisos' as const, ms: toTimestampMs(h.createdAt) })),
      ...realSpots.map((s) => ({ kind: 'guia' as const, ms: toTimestampMs(s.createdAt) })),
    ];

    const missingDateCount = records.filter((r) => r.ms === null).length;

    // 30-day daily buckets
    const dayKeys: string[] = [];
    const dayMap = new Map<
      string,
      { label: string; quedadas: number; fiestas: number; pisos: number; guia: number }
    >();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = dayKeyLocal(d.getTime());
      dayKeys.push(key);
      dayMap.set(key, { label: shortDayLabel(key), quedadas: 0, fiestas: 0, pisos: 0, guia: 0 });
    }

    // 8-week buckets (Monday start)
    const dow = today.getDay();
    const diffToMonday = dow === 0 ? 6 : dow - 1;
    const currentWeekStart = new Date(today);
    currentWeekStart.setDate(today.getDate() - diffToMonday);

    const weekStarts: number[] = [];
    const weekBuckets = new Map<
      number,
      { label: string; quedadas: number; fiestas: number; pisos: number; guia: number }
    >();
    for (let w = 7; w >= 0; w--) {
      const ws = new Date(currentWeekStart);
      ws.setDate(currentWeekStart.getDate() - w * 7);
      const ts = ws.getTime();
      weekStarts.push(ts);
      weekBuckets.set(ts, {
        label: shortDayLabel(dayKeyLocal(ts)),
        quedadas: 0,
        fiestas: 0,
        pisos: 0,
        guia: 0,
      });
    }

    let datedInDayWindow = 0;
    let datedInWeekWindow = 0;
    for (const rec of records) {
      if (rec.ms === null) continue;
      const dKey = dayKeyLocal(rec.ms);
      const dayBucket = dayMap.get(dKey);
      if (dayBucket) {
        dayBucket[rec.kind]++;
        datedInDayWindow++;
      }

      const d = startOfDayLocal(new Date(rec.ms));
      const dDow = d.getDay();
      const dDiff = dDow === 0 ? 6 : dDow - 1;
      d.setDate(d.getDate() - dDiff);
      const weekBucket = weekBuckets.get(d.getTime());
      if (weekBucket) {
        weekBucket[rec.kind]++;
        datedInWeekWindow++;
      }
    }

    return {
      total,
      quedadas: realMeetups.length,
      fiestas: realFiestas.length,
      pisos: realHousing.length,
      guia: realSpots.length,
      totalsSeries,
      dailySeries: dayKeys.map((k) => dayMap.get(k)!),
      weeklySeries: weekStarts.map((ts) => weekBuckets.get(ts)!),
      datedInDayWindow,
      datedInWeekWindow,
      missingDateCount,
    };
  }, [meetups, fiestas, housing, spots, today]);

  // 3) Moderation status breakdown (fiestas, business housing, business spots, suggestions, reports, collaborations)
  const moderationStats = useMemo(() => {
    const fiestasPend = fiestas.filter((f) => f.estado === 'pendiente_revision').length;
    const fiestasWaitPay = fiestas.filter((f) => f.estado === 'aprobada_pendiente_pago').length;
    const fiestasApp = fiestas.filter((f) => f.estado === 'publicada').length;
    const fiestasRej = fiestas.filter((f) => f.estado === 'rechazada').length;

    const realHousing = housing.filter((h) => !h.isSeedPreview);
    const bizHousing = realHousing.filter(
      (h) =>
        h.authorRole === 'business' ||
        h.status === 'pending' ||
        h.status === 'pendiente_pago' ||
        h.status === 'rejected'
    );
    const pisPend = bizHousing.filter((h) => h.status === 'pending').length;
    const pisWaitPay = bizHousing.filter((h) => h.status === 'pendiente_pago').length;
    const pisApp = bizHousing.filter((h) => h.status === 'active' || h.status === 'approved').length;
    const pisRej = bizHousing.filter((h) => h.status === 'rejected').length;

    const realSpots = spots.filter((s) => !s.isSeedPreview);
    const bizSpots = realSpots.filter(
      (s) =>
        s.authorRole === 'business' ||
        s.status === 'pending' ||
        s.status === 'pendiente_pago' ||
        s.status === 'rejected'
    );
    const guiaPend = bizSpots.filter((s) => s.status === 'pending').length;
    const guiaWaitPay = bizSpots.filter((s) => s.status === 'pendiente_pago').length;
    const guiaApp = bizSpots.filter((s) => s.status === 'active' || s.status === 'approved').length;
    const guiaRej = bizSpots.filter((s) => s.status === 'rejected').length;

    const sugPend = suggestions.filter((s) => s.status === 'new').length;
    const sugRev = suggestions.filter((s) => s.status === 'reviewed').length;

    const repPend = reports.filter((r) => r.status === 'pending').length;
    const repRes = reports.filter((r) => r.status === 'resolved').length;
    const repDis = reports.filter((r) => r.status === 'dismissed').length;

    const colPend = collaborations.filter((c) => c.status === 'new').length;
    const colRev = collaborations.filter((c) => c.status === 'reviewed').length;

    const totalPendingQueue = fiestasPend + pisPend + guiaPend + sugPend + repPend + colPend;

    const series = [
      {
        name: 'Fiestas',
        pendientes: fiestasPend,
        esperandoPago: fiestasWaitPay,
        aprobados: fiestasApp,
        rechazados: fiestasRej,
      },
      {
        name: 'Pisos (emp.)',
        pendientes: pisPend,
        esperandoPago: pisWaitPay,
        aprobados: pisApp,
        rechazados: pisRej,
      },
      {
        name: 'Guía (emp.)',
        pendientes: guiaPend,
        esperandoPago: guiaWaitPay,
        aprobados: guiaApp,
        rechazados: guiaRej,
      },
      {
        name: 'Sugerencias',
        pendientes: sugPend,
        esperandoPago: 0,
        aprobados: sugRev,
        rechazados: 0,
      },
      {
        name: 'Reportes',
        pendientes: repPend,
        esperandoPago: 0,
        aprobados: repRes,
        rechazados: repDis,
      },
      {
        name: 'Colaboraciones',
        pendientes: colPend,
        esperandoPago: 0,
        aprobados: colRev,
        rechazados: 0,
      },
    ];

    const totalModItems = series.reduce(
      (sum, row) => sum + row.pendientes + row.esperandoPago + row.aprobados + row.rechazados,
      0
    );

    return {
      totalPendingQueue,
      fiestasPend,
      pisPend,
      guiaPend,
      sugPend,
      repPend,
      colPend,
      totalModItems,
      series,
    };
  }, [fiestas, housing, spots, suggestions, reports, collaborations]);

  // 4) Business payments analytics (paymentTransactions + non-duplicated paid fiestasUniversitarias)
  const paymentStats = useMemo(() => {
    const bySection = {
      pisos: { amount: 0, count: 0 },
      guia: { amount: 0, count: 0 },
      fiestas: { amount: 0, count: 0 },
    };

    let succeededCount = 0;
    let failedCount = 0;
    let testCount = 0;
    let prodCount = 0;
    const fiestaIdsInTx = new Set<string>();

    for (const tx of paymentTransactions) {
      if (tx.paymentStatus === 'failed') {
        failedCount++;
        continue;
      }
      const amt = Number.isFinite(Number(tx.amountEur)) ? Math.max(0, Number(tx.amountEur)) : 0;
      succeededCount++;
      if (tx.environment === 'TEST') testCount++;
      else prodCount++;

      if (tx.section === 'pisos') {
        bySection.pisos.amount += amt;
        bySection.pisos.count++;
      } else if (tx.section === 'guia') {
        bySection.guia.amount += amt;
        bySection.guia.count++;
      } else if (tx.section === 'fiestas') {
        bySection.fiestas.amount += amt;
        bySection.fiestas.count++;
        if (tx.listingId) fiestaIdsInTx.add(tx.listingId);
      }
    }

    // Fiestas payments are persisted on fiestasUniversitarias (tasaPagada/tasaAplicada) when not logged in paymentTransactions
    let fiestasFromDocCount = 0;
    for (const f of fiestas) {
      if (f.tasaPagada && f.creadorRol === 'empresario' && !fiestaIdsInTx.has(f.id)) {
        const fee = Number.isFinite(Number(f.tasaAplicada)) ? Math.max(0, Number(f.tasaAplicada)) : 0;
        bySection.fiestas.amount += fee;
        bySection.fiestas.count++;
        fiestasFromDocCount++;
        succeededCount++;
      }
    }

    const totalRevenue = bySection.pisos.amount + bySection.guia.amount + bySection.fiestas.amount;
    const hasAnyRecords = succeededCount > 0;

    const chartSeries = [
      {
        name: `Pisos (${formatEur(publicationFees.precio_publicacion_pisos)})`,
        shortName: 'Pisos',
        ingresos: Number(bySection.pisos.amount.toFixed(2)),
        pagos: bySection.pisos.count,
        color: CONTENT_COLORS.pisos,
      },
      {
        name: `Guía (${formatEur(publicationFees.precio_publicacion_guia)})`,
        shortName: 'Guía',
        ingresos: Number(bySection.guia.amount.toFixed(2)),
        pagos: bySection.guia.count,
        color: CONTENT_COLORS.guia,
      },
      {
        name: `Fiestas (${formatEur(publicationFees.precio_publicacion_fiesta ?? 19.99)})`,
        shortName: 'Fiestas',
        ingresos: Number(bySection.fiestas.amount.toFixed(2)),
        pagos: bySection.fiestas.count,
        color: CONTENT_COLORS.fiestas,
      },
    ];

    return {
      hasAnyRecords,
      totalRevenue,
      succeededCount,
      failedCount,
      testCount,
      prodCount,
      fiestasFromDocCount,
      bySection,
      chartSeries,
    };
  }, [paymentTransactions, fiestas, publicationFees]);

  // 5) Points & student ranking (leaderboard + effectiveCreditsByUid + ticketPurchases)
  const rankingStats = useMemo(() => {
    const byUid = new Map<string, { uid: string; name: string; faculty: string; credits: number }>();

    for (const entry of leaderboard) {
      if (entry.status !== 'active') continue;
      const effective = effectiveCreditsByUid.get(entry.uid);
      const credits =
        typeof effective === 'number'
          ? Math.max(0, Math.round(effective))
          : Math.max(0, Math.round(Number(entry.credits) || 0));
      byUid.set(entry.uid, {
        uid: entry.uid,
        name: entry.name || 'Estudiante',
        faculty: entry.faculty || 'UCA',
        credits,
      });
    }

    for (const u of users) {
      if (u.role === 'business' || u.isBanned) continue;
      const effective = effectiveCreditsByUid.get(u.uid);
      const credits =
        typeof effective === 'number'
          ? Math.max(0, Math.round(effective))
          : Math.max(0, Math.round(Number(u.credits) || 0));
      if (!byUid.has(u.uid)) {
        byUid.set(u.uid, {
          uid: u.uid,
          name: u.name || 'Estudiante',
          faculty: u.faculty || 'UCA',
          credits,
        });
      } else if (typeof effective === 'number') {
        const existing = byUid.get(u.uid)!;
        existing.credits = credits;
      }
    }

    const sorted = Array.from(byUid.values())
      .filter((item) => item.credits > 0)
      .sort((a, b) => b.credits - a.credits);

    const totalPoints = sorted.reduce((acc, item) => acc + item.credits, 0);
    const ticketPointsTotal = ticketPurchases.reduce(
      (acc, p) => acc + Math.max(0, Math.round(Number(p.puntosAplicados) || 0)),
      0
    );

    const top = sorted.slice(0, 8).map((item, idx) => ({
      rank: idx + 1,
      name: item.name.length > 18 ? `${item.name.slice(0, 17)}…` : item.name,
      fullName: item.name,
      faculty: item.faculty,
      puntos: item.credits,
    }));

    return {
      studentsWithPoints: sorted.length,
      totalPoints,
      ticketPurchasesCount: ticketPurchases.length,
      ticketPointsTotal,
      top,
    };
  }, [leaderboard, users, effectiveCreditsByUid, ticketPurchases]);

  // 6) Live presence (collection: presence via useOnlineUsers)
  const hasPresenceData =
    typeof onlineCount === 'number' &&
    typeof registeredOnlineCount === 'number' &&
    typeof guestOnlineCount === 'number';

  const presenceSeries = useMemo(() => {
    if (!hasPresenceData) return [];
    return [
      { name: 'Registrados', value: Math.max(0, registeredOnlineCount!), color: '#2563EB' },
      { name: 'Invitados', value: Math.max(0, guestOnlineCount!), color: '#10B981' },
    ].filter((entry) => entry.value > 0);
  }, [hasPresenceData, registeredOnlineCount, guestOnlineCount]);

  if (!isModerator) return null;

  return (
    <div className="space-y-5 sm:space-y-6">
      {dataErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <div className="space-y-1 min-w-0">
            <p className="font-bold">Aviso al leer alguna colección de Firestore</p>
            <ul className="list-disc pl-4 space-y-0.5 text-xs">
              {dataErrors.map((err, i) => (
                <li key={i} className="break-words">
                  {err}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 min-w-0">
          <p className="text-xs font-medium text-slate-500">Usuarios totales</p>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
            {userStats.total > 0 ? userStats.total : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {userStats.total > 0
              ? `${userStats.students} est. · ${userStats.business} emp. · ${userStats.moderators} mod.`
              : 'Sin datos todavía'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 min-w-0">
          <p className="text-xs font-medium text-slate-500">Registros hoy</p>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
            {userStats.total > 0 ? userStats.registeredToday : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {userStats.total > 0
              ? 'Según fecha real createdAt'
              : 'Sin datos todavía'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 min-w-0">
          <p className="text-xs font-medium text-slate-500">Contenido total</p>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
            {contentStats.total > 0 ? contentStats.total : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {contentStats.total > 0
              ? `${contentStats.quedadas} Q · ${contentStats.fiestas} F · ${contentStats.pisos} P · ${contentStats.guia} G`
              : 'Sin datos todavía'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 min-w-0">
          <p className="text-xs font-medium text-slate-500">Pendientes de moderar</p>
          <p
            className={`font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 ${
              moderationStats.totalPendingQueue > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {moderationStats.totalPendingQueue}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            F:{moderationStats.fiestasPend} · P:{moderationStats.pisPend} · G:{moderationStats.guiaPend} · S:{moderationStats.sugPend} · R:{moderationStats.repPend}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 min-w-0 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Ingresos totales</p>
          {paymentStats.hasAnyRecords ? (
            <>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-emerald-600 tabular-nums mt-1 truncate">
                {formatEur(paymentStats.totalRevenue)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                {paymentStats.succeededCount} pago{paymentStats.succeededCount === 1 ? '' : 's'}
                {paymentStats.testCount > 0 ? ` · ${paymentStats.testCount} TEST` : ''}
              </p>
            </>
          ) : (
            <>
              <p className="font-display text-lg sm:text-xl font-extrabold text-slate-500 mt-2">
                Sin datos todavía
              </p>
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                Sin pagos de empresarios guardados
              </p>
            </>
          )}
        </div>
      </div>

      {/* 1) Registros de usuarios */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2563EB]" />
                <span>1. Registros de usuarios (últimos 30 días)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Fuente real: colección <code className="font-mono">users</code> (campo{' '}
                <code className="font-mono">createdAt</code>).
              </p>
            </div>
            <span className="text-xs font-bold text-slate-700 tabular-nums">
              Total: {userStats.total}
            </span>
          </div>

          {userStats.datedInWindow === 0 ? (
            <EmptyChartState
              detail={
                userStats.total === 0
                  ? 'Todavía no hay usuarios registrados en la colección users de Firestore.'
                  : userStats.missingCreatedAt === userStats.total
                  ? 'Los documentos de usuario existentes no incluyen campo de fecha createdAt.'
                  : 'No ha habido nuevos registros en los últimos 30 días.'
              }
            />
          ) : (
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={userStats.dailySeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="unilifeUsersFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    interval={4}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="registros"
                    name="Registros"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fill="url(#unilifeUsersFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {userStats.missingCreatedAt > 0 && (
            <p className="text-[11px] text-amber-700">
              Nota: {userStats.missingCreatedAt} usuario(s) no tenían fecha{' '}
              <code className="font-mono">createdAt</code> y no se ubican en la serie diaria.
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 min-w-0">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900">
              Reparto por tipo de cuenta
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Campo <code className="font-mono">users.role</code> (incluye rol heredado{' '}
              <code className="font-mono">client</code> en Estudiantes).
            </p>
          </div>

          {userStats.roleSeries.length === 0 ? (
            <EmptyChartState detail="No hay cuentas registradas en Firestore todavía." />
          ) : (
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={userStats.roleSeries}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {userStats.roleSeries.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 2) Contenido creado */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 min-w-0">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#2563EB]" />
              <span>2. Contenido por tipo</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Totales reales en <code className="font-mono">meetups</code>,{' '}
              <code className="font-mono">fiestasUniversitarias</code>,{' '}
              <code className="font-mono">housing</code> y <code className="font-mono">spots</code>.
            </p>
          </div>

          {contentStats.total === 0 ? (
            <EmptyChartState detail="Todavía no hay quedadas, fiestas, pisos ni anuncios de guía en Firestore." />
          ) : (
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={contentStats.totalsSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="total" name="Publicaciones" radius={[8, 8, 0, 0]}>
                    {contentStats.totalsSeries.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                Evolución del contenido creado
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Fechas reales: <code className="font-mono">createdAt</code> y{' '}
                <code className="font-mono">fechaCreacion</code> (fiestas).
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-200/70">
              <button
                type="button"
                onClick={() => setContentGranularity('week')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  contentGranularity === 'week'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Por semana (8s)
              </button>
              <button
                type="button"
                onClick={() => setContentGranularity('day')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  contentGranularity === 'day'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Por día (30d)
              </button>
            </div>
          </div>

          {(contentGranularity === 'week'
            ? contentStats.datedInWeekWindow
            : contentStats.datedInDayWindow) === 0 ? (
            <EmptyChartState
              detail={
                contentStats.total === 0
                  ? 'Sin publicaciones reales en Firestore todavía.'
                  : 'No hay publicaciones con fecha de creación dentro de este periodo.'
              }
            />
          ) : (
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    contentGranularity === 'week'
                      ? contentStats.weeklySeries
                      : contentStats.dailySeries
                  }
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    interval={contentGranularity === 'day' ? 4 : 0}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="quedadas" name="Quedadas" stackId="a" fill={CONTENT_COLORS.quedadas} />
                  <Bar dataKey="fiestas" name="Fiestas" stackId="a" fill={CONTENT_COLORS.fiestas} />
                  <Bar dataKey="pisos" name="Pisos" stackId="a" fill={CONTENT_COLORS.pisos} />
                  <Bar
                    dataKey="guia"
                    name="Guía"
                    stackId="a"
                    fill={CONTENT_COLORS.guia}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {contentStats.missingDateCount > 0 && (
            <p className="text-[11px] text-amber-700">
              Nota: {contentStats.missingDateCount} publicación(es) sin fecha de creación válida no aparecen en la línea temporal.
            </p>
          )}
        </div>
      </div>

      {/* 3) Moderación */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 min-w-0">
        <div>
          <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
            <span>3. Estado de moderación</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Estados reales de <code className="font-mono">fiestasUniversitarias.estado</code>,{' '}
            <code className="font-mono">housing.status</code>,{' '}
            <code className="font-mono">spots.status</code>,{' '}
            <code className="font-mono">suggestions.status</code>,{' '}
            <code className="font-mono">reports.status</code> y{' '}
            <code className="font-mono">collaborations.status</code>.
          </p>
        </div>

        {moderationStats.totalModItems === 0 ? (
          <EmptyChartState detail="No hay elementos de moderación (fiestas, anuncios de empresarios, sugerencias, reportes ni colaboraciones) en Firestore." />
        ) : (
          <div className="space-y-4">
            <div className="h-[260px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moderationStats.series} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="pendientes"
                    name="Pendientes"
                    stackId="m"
                    fill={MOD_STATUS_COLORS.pendientes}
                  />
                  <Bar
                    dataKey="esperandoPago"
                    name="Esperando pago"
                    stackId="m"
                    fill={MOD_STATUS_COLORS.esperandoPago}
                  />
                  <Bar
                    dataKey="aprobados"
                    name="Aprobados / Revisados"
                    stackId="m"
                    fill={MOD_STATUS_COLORS.aprobados}
                  />
                  <Bar
                    dataKey="rechazados"
                    name="Rechazados / Descartados"
                    stackId="m"
                    fill={MOD_STATUS_COLORS.rechazados}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[460px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Cola</th>
                    <th className="py-2 px-2 font-semibold text-right">Pendientes</th>
                    <th className="py-2 px-2 font-semibold text-right">Esp. pago</th>
                    <th className="py-2 px-2 font-semibold text-right">Aprobados / Rev.</th>
                    <th className="py-2 pl-2 font-semibold text-right">Rechazados / Desc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {moderationStats.series.map((row) => (
                    <tr key={row.name} className="text-slate-700">
                      <td className="py-2 pr-3 font-semibold text-slate-900">{row.name}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{row.pendientes}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{row.esperandoPago}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{row.aprobados}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{row.rechazados}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 4) Pagos de empresarios */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>4. Pagos de empresarios</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tarifas vigentes de referencia: Pisos{' '}
              {formatEur(publicationFees.precio_publicacion_pisos)} · Guía{' '}
              {formatEur(publicationFees.precio_publicacion_guia)} · Fiestas{' '}
              {formatEur(publicationFees.precio_publicacion_fiesta ?? 19.99)}. Los estudiantes nunca
              pagan; solo la cuenta de empresario.
            </p>
          </div>
          {paymentStats.hasAnyRecords && (
            <div className="text-right">
              <p className="font-display text-xl font-extrabold text-emerald-600 tabular-nums">
                {formatEur(paymentStats.totalRevenue)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {paymentStats.succeededCount} pago(s) completado(s)
                {paymentStats.failedCount > 0 ? ` · ${paymentStats.failedCount} fallido(s)` : ''}
              </p>
            </div>
          )}
        </div>

        {!paymentStats.hasAnyRecords ? (
          <EmptyChartState detail="No hay pagos completados guardados todavía en paymentTransactions ni en fiestasUniversitarias (tasaPagada = true)." />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 h-[230px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentStats.chartSeries} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fontSize: 12, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    tickFormatter={(v) => `${v}€`}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value: unknown) => [formatEur(Number(value) || 0), 'Ingresos']}
                  />
                  <Bar dataKey="ingresos" name="Ingresos (€)" radius={[8, 8, 0, 0]}>
                    {paymentStats.chartSeries.map((entry) => (
                      <Cell key={entry.shortName} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              {paymentStats.chartSeries.map((row) => (
                <div
                  key={row.shortName}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{row.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {row.pagos} pago{row.pagos === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="font-display text-sm font-extrabold text-slate-900 tabular-nums shrink-0">
                    {formatEur(row.ingresos)}
                  </span>
                </div>
              ))}
              {paymentStats.testCount > 0 && (
                <p className="text-[11px] text-amber-700">
                  Incluye {paymentStats.testCount} transacción(es) en entorno TEST y{' '}
                  {paymentStats.prodCount} en PRODUCTION.
                </p>
              )}
              {paymentStats.fiestasFromDocCount > 0 && (
                <p className="text-[11px] text-slate-500">
                  {paymentStats.fiestasFromDocCount} cobro(s) de Fiestas leídos desde{' '}
                  <code className="font-mono">fiestasUniversitarias.tasaPagada</code>.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 5) Puntos y ranking + 6) Usuarios en línea ahora mismo */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>5. Puntos y top de estudiantes</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Fuentes reales: <code className="font-mono">leaderboard.credits</code>, actividad y{' '}
                <code className="font-mono">ticketPurchases.puntosAplicados</code>.
              </p>
            </div>
            {rankingStats.totalPoints > 0 && (
              <div className="text-right">
                <p className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                  {rankingStats.totalPoints.toLocaleString('es-ES')} pts
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {rankingStats.studentsWithPoints} estudiante(s) con puntos
                </p>
              </div>
            )}
          </div>

          {rankingStats.top.length === 0 ? (
            <EmptyChartState detail="No hay estudiantes con puntos UniLife asignados todavía." />
          ) : (
            <div className="h-[260px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rankingStats.top}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={118}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value: unknown) => [`${Number(value) || 0} pts`, 'Puntos UniLife']}
                  />
                  <Bar dataKey="puntos" name="Puntos" fill="#2563EB" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {rankingStats.ticketPurchasesCount > 0 && (
            <p className="text-[11px] text-slate-500">
              Incluye {rankingStats.ticketPointsTotal} pts procedentes de{' '}
              {rankingStats.ticketPurchasesCount} compra(s) de entradas verificada(s).
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 min-w-0">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-500" />
              <span>6. En línea ahora</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Colección <code className="font-mono">presence</code> (sesiones activas en los
              últimos 75 s, sin duplicar por usuario).
            </p>
          </div>

          {!hasPresenceData ? (
            <EmptyChartState detail="El contador de presencia en tiempo real no está disponible." />
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                <p className="font-display text-4xl font-extrabold text-emerald-600 tabular-nums">
                  {onlineCount}
                </p>
                <p className="text-xs font-semibold text-emerald-800 mt-1 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {onlineCount === 1 ? 'persona conectada ahora' : 'personas conectadas ahora'}
                  </span>
                </p>
              </div>

              {presenceSeries.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Ninguna sesión activa en este instante.
                </p>
              ) : (
                <div className="h-[150px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={presenceSeries}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={32}
                        outerRadius={54}
                        paddingAngle={3}
                      >
                        {presenceSeries.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 py-2">
                  <span className="block font-bold text-slate-900 tabular-nums">
                    {registeredOnlineCount}
                  </span>
                  <span className="text-[11px] text-slate-500">Registrados</span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 py-2">
                  <span className="block font-bold text-slate-900 tabular-nums">
                    {guestOnlineCount}
                  </span>
                  <span className="text-[11px] text-slate-500">Invitados</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
