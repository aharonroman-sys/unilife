import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  EyeOff,
  FileText,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ACADEMIC_CENTERS } from '../data/campusData';
import {
  formatSubjectCoursesLabel,
  getNoteActiveSubjects,
  getSubjectCourseYearsForDegree,
  isOfficialCatalogSubjectId,
  normalizeCatalogText,
  noteMatchesSubject,
} from '../lib/officialSubjectsCatalog';
import {
  permanentlyDeleteSubjectByModerator,
  restoreSubjectByModerator,
  subscribeSubjectModerationLogs,
  withdrawSubjectByModerator,
} from '../services/firestoreService';
import type {
  CenterId,
  StudyNote,
  Subject,
  SubjectModerationLog,
  UserProfile,
} from '../types/unilife';
import { Modal } from './Modal';
import { Button, Card, Chip, EmptyState, SkeletonBox } from './ui';

interface ModerationSubjectsTabProps {
  user: User;
  isModerator: boolean;
  subjects: Subject[];
  notes: StudyNote[];
  users: UserProfile[];
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

type SubjectsSubView = 'published' | 'withdrawn' | 'logs';
type OriginFilter = 'all' | 'custom' | 'official';

const WITHDRAW_REASON_PRESETS = [
  'Duplicada',
  'Mal nombrada',
  'Otra facultad',
  'Creada por error',
];

const CENTER_BADGE_CLASSES: Record<CenterId, string> = {
  etsia: 'bg-blue-500/12 text-[#2563EB] dark:text-blue-300 border-blue-500/25',
  derecho: 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25',
  enfermeria: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
};

function getCenterShortName(centerId: CenterId): string {
  return ACADEMIC_CENTERS.find((c) => c.id === centerId)?.shortName || centerId;
}

function formatModerationTimestamp(ts: unknown): string {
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

function getFriendlyFirestoreError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('permission')) {
    return 'No tienes permiso en Firestore para esta acción. Comprueba que las reglas actualizadas estén publicadas en Firebase Console.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Sin conexión estable con el servidor. Revisa tu internet e inténtalo de nuevo.';
  }
  return fallback;
}

export function ModerationSubjectsTab({
  user,
  isModerator,
  subjects,
  notes,
  users,
  onNotify,
}: ModerationSubjectsTabProps) {
  const [subView, setSubView] = useState<SubjectsSubView>('published');
  const [search, setSearch] = useState('');
  const [centerFilter, setCenterFilter] = useState<'all' | CenterId>('all');
  const [courseFilter, setCourseFilter] = useState<'all' | 'none' | number>('all');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all');

  const [logs, setLogs] = useState<SubjectModerationLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logsRetryNonce, setLogsRetryNonce] = useState(0);

  // Action modals
  const [withdrawTarget, setWithdrawTarget] = useState<Subject | null>(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<Subject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [deleteAckChecked, setDeleteAckChecked] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isModerator) return;
    setLogsLoading(true);
    setLogsError(null);
    const unsub = subscribeSubjectModerationLogs(
      (items) => {
        setLogs(items);
        setLogsLoading(false);
        setLogsError(null);
      },
      (err) => {
        setLogsLoading(false);
        setLogsError(
          getFriendlyFirestoreError(
            err,
            'No pudimos cargar el registro de moderación de asignaturas.'
          )
        );
      }
    );
    return () => unsub();
  }, [isModerator, logsRetryNonce]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const moderatorDisplayName = useMemo(() => {
    const selfProfile = usersByUid.get(user.uid);
    return (
      selfProfile?.name ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'Moderador'
    )
      .trim()
      .slice(0, 80);
  }, [usersByUid, user.uid, user.displayName, user.email]);

  const getCreatorLabel = (subject: Subject): string | null => {
    if (subject.createdByName?.trim()) return subject.createdByName.trim();
    if (subject.userId && subject.userId !== 'seed-admin') {
      const profile = usersByUid.get(subject.userId);
      if (profile?.name?.trim()) return profile.name.trim();
    }
    if (isOfficialCatalogSubjectId(subject.id)) {
      return 'Catálogo oficial UCA';
    }
    return null;
  };

  // Precompute real note impact per subject (no invented numbers)
  const noteMetricsBySubjectId = useMemo(() => {
    const realNotes = notes.filter((n) => !n.isSeedPreview);
    const map = new Map<
      string,
      {
        totalNotes: number;
        activeNotes: number;
        archivedBySubjectNotes: number;
        exclusiveAffectedOnWithdraw: number;
        sharedKeptVisibleOnWithdraw: number;
      }
    >();

    for (const subj of subjects) {
      const matching = realNotes.filter((n) => noteMatchesSubject(n, subj));
      let activeNotes = 0;
      let archivedBySubjectNotes = 0;
      let exclusiveAffectedOnWithdraw = 0;
      let sharedKeptVisibleOnWithdraw = 0;

      for (const n of matching) {
        if (n.status === 'active') activeNotes += 1;
        const hiddenBy = Array.isArray(n.hiddenBySubjectIds) ? n.hiddenBySubjectIds : [];
        if (
          n.status === 'archived' &&
          (hiddenBy.includes(subj.id) || Boolean(n.statusBeforeSubjectWithdrawal))
        ) {
          archivedBySubjectNotes += 1;
        }
        const otherActive = getNoteActiveSubjects(n, subjects, subj.id);
        if (otherActive.length > 0) {
          sharedKeptVisibleOnWithdraw += 1;
        } else {
          exclusiveAffectedOnWithdraw += 1;
        }
      }

      map.set(subj.id, {
        totalNotes: matching.length,
        activeNotes,
        archivedBySubjectNotes,
        exclusiveAffectedOnWithdraw,
        sharedKeptVisibleOnWithdraw,
      });
    }
    return map;
  }, [subjects, notes]);

  const publishedSubjects = useMemo(
    () => subjects.filter((s) => s.status === 'active'),
    [subjects]
  );

  const withdrawnSubjects = useMemo(
    () => subjects.filter((s) => s.status === 'archived'),
    [subjects]
  );

  const hasActiveFilters =
    search.trim().length > 0 ||
    centerFilter !== 'all' ||
    courseFilter !== 'all' ||
    originFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setCenterFilter('all');
    setCourseFilter('all');
    setOriginFilter('all');
  };

  const filteredSubjects = useMemo(() => {
    const source = subView === 'withdrawn' ? withdrawnSubjects : publishedSubjects;
    const normQuery = normalizeCatalogText(search);

    return source
      .filter((s) => {
        if (centerFilter !== 'all' && s.centerId !== centerFilter) return false;
        const years = getSubjectCourseYearsForDegree(s, 'Todos');
        if (courseFilter === 'none') {
          if (years.length > 0) return false;
        } else if (courseFilter !== 'all') {
          if (!years.includes(courseFilter)) return false;
        }
        const isOfficial = isOfficialCatalogSubjectId(s.id);
        if (originFilter === 'custom' && isOfficial) return false;
        if (originFilter === 'official' && !isOfficial) return false;

        if (normQuery) {
          const creator = getCreatorLabel(s) || '';
          const centerName = getCenterShortName(s.centerId);
          const hay = normalizeCatalogText(
            `${s.name} ${(s.degrees || []).join(' ')} ${centerName} ${creator} ${s.withdrawalReason || ''}`
          );
          if (!hay.includes(normQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Put user-created subjects first in published view if no search, then alphabetical
        if (subView === 'published') {
          const aCustom = isOfficialCatalogSubjectId(a.id) ? 1 : 0;
          const bCustom = isOfficialCatalogSubjectId(b.id) ? 1 : 0;
          if (aCustom !== bCustom) return aCustom - bCustom;
        }
        return a.name.localeCompare(b.name, 'es');
      });
  }, [
    subView,
    withdrawnSubjects,
    publishedSubjects,
    search,
    centerFilter,
    courseFilter,
    originFilter,
    usersByUid,
  ]);

  if (!isModerator) return null;

  const openWithdrawModal = (subject: Subject) => {
    setWithdrawTarget(subject);
    setWithdrawReason('');
    setActionError(null);
  };

  const openRestoreModal = (subject: Subject) => {
    setRestoreTarget(subject);
    setActionError(null);
  };

  const openDeleteModal = (subject: Subject) => {
    setDeleteTarget(subject);
    setDeleteAckChecked(false);
    setDeleteConfirmText('');
    setActionError(null);
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const result = await withdrawSubjectByModerator({
        subject: withdrawTarget,
        allSubjects: subjects,
        allNotes: notes,
        moderatorUid: user.uid,
        moderatorName: moderatorDisplayName,
        moderatorEmail: user.email || undefined,
        reason: withdrawReason,
      });
      const notesMsg =
        result.hiddenNotesCount > 0
          ? ` (${result.hiddenNotesCount} apunte(s) ocultados sin borrarse)`
          : '';
      onNotify(`Asignatura «${withdrawTarget.name}» retirada de publicación${notesMsg}.`, 'info');
      setWithdrawTarget(null);
      setWithdrawReason('');
    } catch (err) {
      const friendly = getFriendlyFirestoreError(
        err,
        'No pudimos retirar la asignatura en este momento. Inténtalo de nuevo.'
      );
      setActionError(friendly);
      onNotify(friendly, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const result = await restoreSubjectByModerator({
        subject: restoreTarget,
        allNotes: notes,
        moderatorUid: user.uid,
        moderatorName: moderatorDisplayName,
        moderatorEmail: user.email || undefined,
      });
      const notesMsg =
        result.restoredNotesCount > 0
          ? ` y ${result.restoredNotesCount} apunte(s) restaurados`
          : '';
      onNotify(`Asignatura «${restoreTarget.name}» restaurada${notesMsg}.`, 'success');
      setRestoreTarget(null);
    } catch (err) {
      const friendly = getFriendlyFirestoreError(
        err,
        'No pudimos restaurar la asignatura en este momento. Inténtalo de nuevo.'
      );
      setActionError(friendly);
      onNotify(friendly, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!deleteTarget) return;
    if (!deleteAckChecked || deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR') return;
    setActionBusy(true);
    setActionError(null);
    try {
      await permanentlyDeleteSubjectByModerator({
        subject: deleteTarget,
        allSubjects: subjects,
        allNotes: notes,
        moderatorUid: user.uid,
        moderatorName: moderatorDisplayName,
        moderatorEmail: user.email || undefined,
      });
      onNotify(`Asignatura «${deleteTarget.name}» eliminada definitivamente.`, 'info');
      setDeleteTarget(null);
      setDeleteAckChecked(false);
      setDeleteConfirmText('');
    } catch (err) {
      const friendly = getFriendlyFirestoreError(
        err,
        'No pudimos eliminar definitivamente la asignatura. Inténtalo de nuevo.'
      );
      setActionError(friendly);
      onNotify(friendly, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const withdrawMetrics = withdrawTarget
    ? noteMetricsBySubjectId.get(withdrawTarget.id)
    : undefined;
  const restoreMetrics = restoreTarget
    ? noteMetricsBySubjectId.get(restoreTarget.id)
    : undefined;
  const deleteMetrics = deleteTarget
    ? noteMetricsBySubjectId.get(deleteTarget.id)
    : undefined;

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-[var(--text-primary)]">
                Gestión de Asignaturas Publicadas
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Retira de publicación asignaturas duplicadas, mal nombradas o creadas por error sin
                perder sus apuntes. Podrás restaurarlas en cualquier momento desde «Retiradas».
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs font-bold tabular-nums">
            <span className="px-2.5 py-1 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] border border-[var(--color-success-border)]">
              {publishedSubjects.length} publicadas
            </span>
            <span className="px-2.5 py-1 rounded-[999px] bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25">
              {withdrawnSubjects.length} retiradas
            </span>
          </div>
        </div>

        {/* Sub-view Switcher */}
        <div
          role="tablist"
          aria-label="Vistas de moderación de asignaturas"
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] w-full sm:w-auto"
        >
          {(
            [
              {
                id: 'published' as const,
                label: `Publicadas (${publishedSubjects.length})`,
                icon: BookOpen,
              },
              {
                id: 'withdrawn' as const,
                label: `Retiradas (${withdrawnSubjects.length})`,
                icon: Archive,
              },
              {
                id: 'logs' as const,
                label: `Registro (${logs.length})`,
                icon: History,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubView(item.id)}
                className={`flex-1 sm:flex-initial min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* SEARCH & FILTERS (Published & Withdrawn views) */}
      {subView !== 'logs' && (
        <Card padding="sm" className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="relative md:col-span-6">
              <Search
                className="w-5 h-5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por asignatura, grado o creador..."
                aria-label="Buscar asignaturas"
                className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-11 pr-10 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filtrar por facultad"
                value={centerFilter}
                onChange={(e) => setCenterFilter(e.target.value as 'all' | CenterId)}
                className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="all">Todas las facultades</option>
                {ACADEMIC_CENTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filtrar por curso"
                value={String(courseFilter)}
                onChange={(e) => {
                  const val = e.target.value;
                  setCourseFilter(
                    val === 'all' ? 'all' : val === 'none' ? 'none' : Number(val)
                  );
                }}
                className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="all">Todos los cursos</option>
                <option value="1">1º Curso</option>
                <option value="2">2º Curso</option>
                <option value="3">3º Curso</option>
                <option value="4">4º Curso</option>
                <option value="5">5º Curso</option>
                <option value="none">Sin curso asignado</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por origen">
              <Chip
                size="sm"
                active={originFilter === 'all'}
                onClick={() => setOriginFilter('all')}
              >
                Todas
              </Chip>
              <Chip
                size="sm"
                active={originFilter === 'custom'}
                onClick={() => setOriginFilter('custom')}
              >
                Añadidas por usuarios
              </Chip>
              <Chip
                size="sm"
                active={originFilter === 'official'}
                onClick={() => setOriginFilter('official')}
              >
                Catálogo oficial UCA
              </Chip>
            </div>

            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold tabular-nums">
                {filteredSubjects.length}{' '}
                {filteredSubjects.length === 1 ? 'asignatura' : 'asignaturas'}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-[44px] px-2 font-bold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Restablecer filtros
                </button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* LIST: PUBLISHED OR WITHDRAWN SUBJECTS */}
      {subView !== 'logs' && (
        <>
          {filteredSubjects.length === 0 ? (
            <EmptyState
              icon={subView === 'withdrawn' ? <Archive className="w-6 h-6" /> : <BookOpen className="w-6 h-6" />}
              title={
                hasActiveFilters
                  ? 'No hay asignaturas con esos filtros'
                  : subView === 'withdrawn'
                  ? 'No hay asignaturas retiradas'
                  : 'No hay asignaturas publicadas'
              }
              description={
                hasActiveFilters
                  ? 'Prueba limpiando el buscador o cambiando la facultad y el curso.'
                  : subView === 'withdrawn'
                  ? 'Cuando retires una asignatura desde la pestaña Publicadas, aparecerá aquí para que puedas restaurarla cuando quieras.'
                  : 'No se encontraron asignaturas activas en el catálogo actual.'
              }
              actionLabel={hasActiveFilters ? 'Limpiar filtros' : undefined}
              onAction={hasActiveFilters ? clearFilters : undefined}
            />
          ) : (
            <div className="space-y-3">
              {filteredSubjects.map((subj) => {
                const metrics = noteMetricsBySubjectId.get(subj.id) || {
                  totalNotes: 0,
                  activeNotes: 0,
                  archivedBySubjectNotes: 0,
                  exclusiveAffectedOnWithdraw: 0,
                  sharedKeptVisibleOnWithdraw: 0,
                };
                const courseLabel = formatSubjectCoursesLabel(subj);
                const creatorLabel = getCreatorLabel(subj);
                const isCustom = !isOfficialCatalogSubjectId(subj.id);
                const badgeClass = CENTER_BADGE_CLASSES[subj.centerId] || CENTER_BADGE_CLASSES.etsia;

                return (
                  <Card
                    as="article"
                    key={subj.id}
                    padding="md"
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-[999px] text-xs font-bold border ${badgeClass}`}
                        >
                          {getCenterShortName(subj.centerId)}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-[999px] text-xs font-bold bg-[var(--bg-subtle)] text-[var(--text-secondary)] tabular-nums">
                          {courseLabel ? `${courseLabel} Curso` : 'Sin curso'}
                        </span>
                        {isCustom && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-[999px] text-xs font-bold bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25">
                            Añadida por usuario
                          </span>
                        )}
                        {subView === 'withdrawn' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[999px] text-xs font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                            <EyeOff className="w-3 h-3" aria-hidden="true" />
                            Retirada
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] leading-snug break-words">
                          {subj.name}
                        </h3>
                        {Array.isArray(subj.degrees) && subj.degrees.length > 0 && (
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                            {subj.degrees.join(' · ')}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] tabular-nums">
                          <FileText className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          {metrics.totalNotes}{' '}
                          {metrics.totalNotes === 1 ? 'apunte asociado' : 'apuntes asociados'}
                        </span>

                        {creatorLabel && (
                          <span className="inline-flex items-center gap-1.5">
                            <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Creada por: {creatorLabel}</span>
                          </span>
                        )}
                      </div>

                      {subView === 'withdrawn' && (
                        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)] space-y-1">
                          <p className="flex flex-wrap items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Retirada por{' '}
                              <strong className="text-[var(--text-primary)]">
                                {subj.withdrawnByName || 'Moderador'}
                              </strong>{' '}
                              · {formatModerationTimestamp(subj.withdrawnAt)}
                            </span>
                          </p>
                          {subj.withdrawalReason && (
                            <p>
                              <strong className="text-[var(--text-primary)]">Motivo:</strong>{' '}
                              {subj.withdrawalReason}
                            </p>
                          )}
                          {metrics.archivedBySubjectNotes > 0 && (
                            <p className="text-[var(--accent)] font-semibold">
                              {metrics.archivedBySubjectNotes}{' '}
                              {metrics.archivedBySubjectNotes === 1
                                ? 'apunte guardado en archivo listo para restaurarse'
                                : 'apuntes guardados en archivo listos para restaurarse'}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
                      {subView === 'published' ? (
                        <Button
                          variant="danger"
                          onClick={() => openWithdrawModal(subj)}
                          leftIcon={<EyeOff className="w-4 h-4" aria-hidden="true" />}
                          className="w-full sm:w-auto"
                        >
                          Quitar
                        </Button>
                      ) : (
                        <>
                          <Button
                            variant="primary"
                            onClick={() => openRestoreModal(subj)}
                            leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
                            className="flex-1 sm:flex-initial"
                          >
                            Restaurar
                          </Button>
                          <Button
                            variant="danger"
                            onClick={() => openDeleteModal(subj)}
                            leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
                            className="flex-1 sm:flex-initial"
                          >
                            Eliminar definitivamente
                          </Button>
                        </>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW: MODERATION AUDIT LOGS */}
      {subView === 'logs' && (
        <div className="space-y-3">
          {logsLoading ? (
            <Card padding="md" className="space-y-3">
              <SkeletonBox className="h-5 w-48" />
              <SkeletonBox className="h-14 w-full" />
              <SkeletonBox className="h-14 w-full" />
              <SkeletonBox className="h-14 w-full" />
            </Card>
          ) : logsError ? (
            <Card
              padding="md"
              className="border-[var(--color-error-border)] bg-[var(--color-error-soft)] space-y-3"
            >
              <div className="flex items-start gap-2.5 text-sm text-[var(--color-error)] font-semibold">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{logsError}</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                onClick={() => setLogsRetryNonce((n) => n + 1)}
              >
                Reintentar
              </Button>
            </Card>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<History className="w-6 h-6" />}
              title="Aún no hay acciones registradas"
              description="Cada vez que retires, restaures o elimines una asignatura, quedará guardado aquí quién lo hizo y cuándo."
            />
          ) : (
            <div className="space-y-2.5">
              {logs.map((entry) => {
                const isWithdraw = entry.action === 'withdraw';
                const isRestore = entry.action === 'restore';
                return (
                  <Card
                    as="article"
                    key={entry.id}
                    padding="sm"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[999px] text-xs font-bold ${
                            isRestore
                              ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                              : isWithdraw
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                          }`}
                        >
                          {isRestore ? (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : isWithdraw ? (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isRestore
                              ? 'Restaurada'
                              : isWithdraw
                              ? 'Retirada'
                              : 'Eliminada definitivamente'}
                          </span>
                        </span>
                        <span className="text-xs font-semibold text-[var(--text-secondary)]">
                          {getCenterShortName(entry.centerId)}
                          {entry.courseLabel ? ` · ${entry.courseLabel} Curso` : ''}
                        </span>
                      </div>

                      <p className="font-bold text-sm text-[var(--text-primary)] break-words">
                        {entry.subjectName}
                      </p>

                      <p className="text-xs text-[var(--text-secondary)]">
                        Por <strong className="text-[var(--text-primary)]">{entry.moderatorName}</strong>{' '}
                        · {formatModerationTimestamp(entry.createdAt)} ·{' '}
                        <span className="tabular-nums">
                          {entry.affectedNotesCount}{' '}
                          {entry.affectedNotesCount === 1 ? 'apunte afectado' : 'apuntes afectados'}
                        </span>
                      </p>

                      {entry.reason && (
                        <p className="text-xs text-[var(--text-secondary)]">
                          <strong className="text-[var(--text-primary)]">Motivo:</strong>{' '}
                          {entry.reason}
                        </p>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: CONFIRM WITHDRAW */}
      <Modal
        isOpen={Boolean(withdrawTarget)}
        onClose={() => !actionBusy && setWithdrawTarget(null)}
        title="Quitar asignatura de publicación"
        maxWidthClass="max-w-lg"
      >
        {withdrawTarget && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-1">
              <p className="text-xs font-bold text-[var(--accent)]">
                {getCenterShortName(withdrawTarget.centerId)}
                {formatSubjectCoursesLabel(withdrawTarget)
                  ? ` · ${formatSubjectCoursesLabel(withdrawTarget)} Curso`
                  : ''}
              </p>
              <p className="font-display font-extrabold text-base text-[var(--text-primary)]">
                {withdrawTarget.name}
              </p>
            </div>

            <div className="rounded-[12px] border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-[var(--text-primary)] space-y-2 leading-relaxed">
              <p className="font-bold flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>¿Qué pasará al quitar esta asignatura?</span>
              </p>
              <ul className="list-disc pl-5 space-y-1 text-xs text-[var(--text-secondary)]">
                <li>
                  Dejará de aparecer al instante en Academia, Clases y búsquedas para estudiantes y
                  empresarios.
                </li>
                {withdrawMetrics && withdrawMetrics.exclusiveAffectedOnWithdraw > 0 ? (
                  <li>
                    Sus{' '}
                    <strong className="text-[var(--text-primary)]">
                      {withdrawMetrics.exclusiveAffectedOnWithdraw}{' '}
                      {withdrawMetrics.exclusiveAffectedOnWithdraw === 1
                        ? 'apunte asociado'
                        : 'apuntes asociados'}
                    </strong>{' '}
                    dejarán de mostrarse y de ser accesibles en público,{' '}
                    <strong className="text-[var(--text-primary)]">pero no se borrarán</strong>. Si
                    restauras la asignatura más adelante, volverán a verse intactos.
                  </li>
                ) : (
                  <li>
                    No tiene apuntes exclusivos asociados actualmente. Podrás restaurarla cuando
                    quieras desde la pestaña «Retiradas».
                  </li>
                )}
                {withdrawMetrics && withdrawMetrics.sharedKeptVisibleOnWithdraw > 0 && (
                  <li>
                    Además, tiene{' '}
                    <strong className="text-[var(--text-primary)]">
                      {withdrawMetrics.sharedKeptVisibleOnWithdraw}{' '}
                      {withdrawMetrics.sharedKeptVisibleOnWithdraw === 1
                        ? 'apunte compartido'
                        : 'apuntes compartidos'}
                    </strong>{' '}
                    con otras asignaturas publicadas, que seguirán visibles en esas otras
                    asignaturas.
                  </li>
                )}
              </ul>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="withdraw-subject-reason"
                className="block text-xs font-bold text-[var(--text-secondary)]"
              >
                Motivo de la retirada (opcional)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WITHDRAW_REASON_PRESETS.map((preset) => (
                  <Chip
                    key={preset}
                    size="sm"
                    active={withdrawReason === preset}
                    onClick={() => setWithdrawReason(preset)}
                  >
                    {preset}
                  </Chip>
                ))}
              </div>
              <textarea
                id="withdraw-subject-reason"
                rows={2}
                maxLength={300}
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="Ej. Asignatura duplicada con otro nombre o perteneciente a otra facultad..."
                className="w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            {actionError && (
              <div
                role="alert"
                className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-error)]"
              >
                {actionError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={actionBusy}
                onClick={() => setWithdrawTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                loading={actionBusy}
                loadingLabel="Retirando..."
                leftIcon={<EyeOff className="w-4 h-4" aria-hidden="true" />}
                onClick={handleConfirmWithdraw}
              >
                Confirmar retirada
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 2: CONFIRM RESTORE */}
      <Modal
        isOpen={Boolean(restoreTarget)}
        onClose={() => !actionBusy && setRestoreTarget(null)}
        title="Restaurar asignatura"
        maxWidthClass="max-w-md"
      >
        {restoreTarget && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              ¿Quieres volver a publicar{' '}
              <strong className="text-[var(--text-primary)]">{restoreTarget.name}</strong>?
              Volverá a aparecer al instante para todos los estudiantes en Academia y Clases.
            </p>

            {restoreMetrics && restoreMetrics.archivedBySubjectNotes > 0 && (
              <div className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-soft)] p-3 text-xs font-semibold text-[var(--color-success)]">
                También se restaurarán automáticamente{' '}
                {restoreMetrics.archivedBySubjectNotes}{' '}
                {restoreMetrics.archivedBySubjectNotes === 1
                  ? 'apunte archivado'
                  : 'apuntes archivados'}{' '}
                asociados a esta asignatura.
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-error)]"
              >
                {actionError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={actionBusy}
                onClick={() => setRestoreTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                loading={actionBusy}
                loadingLabel="Restaurando..."
                leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
                onClick={handleConfirmRestore}
              >
                Restaurar asignatura
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 3: PERMANENT DELETE (DOUBLE CONFIRMATION, IRREVERSIBLE) */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !actionBusy && setDeleteTarget(null)}
        title={
          <span className="inline-flex items-center gap-2 text-[var(--color-error)]">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            <span>Eliminar definitivamente</span>
          </span>
        }
        maxWidthClass="max-w-lg"
      >
        {deleteTarget && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-3.5 space-y-1.5 text-xs sm:text-sm">
              <p className="font-bold text-[var(--color-error)]">
                Esta acción es irreversible y no se puede deshacer.
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Se eliminará el registro de{' '}
                <strong className="text-[var(--text-primary)]">{deleteTarget.name}</strong> de la
                base de datos y ya no aparecerá en «Retiradas» para restaurarla.
              </p>
              {deleteMetrics && deleteMetrics.exclusiveAffectedOnWithdraw > 0 && (
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  Tiene{' '}
                  <strong className="text-[var(--text-primary)]">
                    {deleteMetrics.exclusiveAffectedOnWithdraw}{' '}
                    {deleteMetrics.exclusiveAffectedOnWithdraw === 1
                      ? 'apunte asociado'
                      : 'apuntes asociados'}
                  </strong>
                  : no se borrarán ni romperán los perfiles de los estudiantes, pero permanecerán
                  archivados sin acceso público.
                </p>
              )}
            </div>

            <label className="flex items-start gap-3 min-h-[44px] p-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] cursor-pointer">
              <input
                type="checkbox"
                checked={deleteAckChecked}
                onChange={(e) => setDeleteAckChecked(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-[#BE123C] shrink-0"
              />
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                Entiendo que esta acción es definitiva, irreversible y que no podré restaurar esta
                asignatura.
              </span>
            </label>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-delete-subject-word"
                className="block text-xs font-bold text-[var(--text-secondary)]"
              >
                Escribe <strong className="text-[var(--text-primary)]">ELIMINAR</strong> para
                confirmar:
              </label>
              <input
                id="confirm-delete-subject-word"
                type="text"
                autoComplete="off"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="ELIMINAR"
                className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm font-bold tracking-wider uppercase text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#BE123C]"
              />
            </div>

            {actionError && (
              <div
                role="alert"
                className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-error)]"
              >
                {actionError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={actionBusy}
                onClick={() => setDeleteTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                loading={actionBusy}
                loadingLabel="Eliminando..."
                disabled={
                  !deleteAckChecked || deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR'
                }
                leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
                onClick={handleConfirmPermanentDelete}
              >
                Eliminar definitivamente
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
