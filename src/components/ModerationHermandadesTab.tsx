import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Flag,
  Save,
  Shield,
  Sliders,
  Trash2,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import {
  buildHermandadRanking,
  formatHermandadDate,
  getSelectionProcessLabel,
} from '../lib/hermandadUtils';
import {
  DEFAULT_HERMANDADES_CONFIG,
  approveHermandadNameChange,
  approveHermandadRequest,
  fetchMembersForHermandades,
  rejectHermandadNameChange,
  rejectHermandadRequest,
  saveHermandadesConfig,
  subscribeAllHermandadesForModeration,
  subscribeHermandadesConfig,
  suspendOrDissolveHermandad,
} from '../services/hermandadesService';
import type {
  Hermandad,
  HermandadMember,
  HermandadesConfig,
  LeaderboardEntry,
  ModerationReport,
  UserProfile,
} from '../types/unilife';
import { HermandadCrest } from './HermandadLogoAvatar';
import { Modal } from './Modal';
import { Button } from './ui';

interface ModerationHermandadesTabProps {
  moderatorUid: string;
  isModerator: boolean;
  users: UserProfile[];
  leaderboard: LeaderboardEntry[];
  reports: ModerationReport[];
  onResolveReport: (reportId: string, status: 'resolved' | 'dismissed') => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

export function ModerationHermandadesTab({
  moderatorUid,
  isModerator,
  users,
  leaderboard,
  reports,
  onResolveReport,
  onNotify,
}: ModerationHermandadesTabProps) {
  const [config, setConfig] = useState<HermandadesConfig>(DEFAULT_HERMANDADES_CONFIG);
  const [minPointsInput, setMinPointsInput] = useState(
    String(DEFAULT_HERMANDADES_CONFIG.minPointsToCreate)
  );
  const [savingConfig, setSavingConfig] = useState(false);

  const [allHermandades, setAllHermandades] = useState<Hermandad[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [membersMap, setMembersMap] = useState<Record<string, HermandadMember[]>>({});
  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({});
  const [nameRejectReasonById, setNameRejectReasonById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<{
    hermandad: Hermandad;
    mode: 'suspended' | 'dissolved';
  } | null>(null);

  useEffect(() => {
    if (!isModerator) return;
    const unsubCfg = subscribeHermandadesConfig((cfg) => {
      setConfig(cfg);
      setMinPointsInput(String(cfg.minPointsToCreate));
    });
    const unsubAll = subscribeAllHermandadesForModeration(
      (items) => {
        setAllHermandades(items);
        setLoadError(null);
      },
      (err) => {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        setLoadError(
          code.includes('permission-denied')
            ? 'Firestore bloqueó la lectura de la colección hermandades. Publica las reglas actualizadas de firestore.rules en Firebase Console > Firestore > Reglas.'
            : 'No se pudieron cargar las hermandades desde Firestore.'
        );
      }
    );
    return () => {
      unsubCfg();
      unsubAll();
    };
  }, [isModerator]);

  const approvedList = useMemo(
    () => allHermandades.filter((h) => h.status === 'approved'),
    [allHermandades]
  );
  const pendingList = useMemo(
    () => allHermandades.filter((h) => h.status === 'pending'),
    [allHermandades]
  );
  const pendingNameChanges = useMemo(
    () =>
      approvedList.filter(
        (h) => h.pendingNameStatus === 'pending' && Boolean(h.pendingName?.trim())
      ),
    [approvedList]
  );
  const archivedList = useMemo(
    () =>
      allHermandades.filter(
        (h) => h.status === 'rejected' || h.status === 'suspended' || h.status === 'dissolved'
      ),
    [allHermandades]
  );
  const hermandadReports = useMemo(
    () => reports.filter((r) => r.targetCollection === 'hermandades'),
    [reports]
  );

  useEffect(() => {
    if (!isModerator || approvedList.length === 0) {
      setMembersMap({});
      return;
    }
    let cancelled = false;
    void fetchMembersForHermandades(approvedList.map((h) => h.id)).then((m) => {
      if (!cancelled) setMembersMap(m);
    });
    return () => {
      cancelled = true;
    };
  }, [isModerator, approvedList]);

  const pointsByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of users) {
      if (typeof u.credits === 'number') map.set(u.uid, Math.max(0, Math.round(u.credits)));
    }
    for (const lb of leaderboard) {
      const prev = map.get(lb.uid) || 0;
      map.set(lb.uid, Math.max(prev, Math.max(0, Math.round(lb.credits || 0))));
    }
    return map;
  }, [users, leaderboard]);

  const rankedApproved = useMemo(
    () => buildHermandadRanking(approvedList, membersMap, pointsByUid),
    [approvedList, membersMap, pointsByUid]
  );

  if (!isModerator) return null;

  const handleSaveMinPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(minPointsInput);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
      onNotify('Introduce una cantidad válida entre 0 y 100.000 puntos.', 'error');
      return;
    }
    setSavingConfig(true);
    try {
      const saved = await saveHermandadesConfig(moderatorUid, parsed);
      onNotify(
        `Mínimo actualizado a ${saved.minPointsToCreate} puntos Unilife (aplicado al instante).`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo guardar la configuración.',
        'error'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-4 flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-[var(--color-error)]"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {/* 1. CONFIGURATION: MINIMUM POINTS TO CREATE */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Sliders className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)]">
              Configuración de Hermandades
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Define los puntos Unilife mínimos que debe tener un estudiante para fundar una hermandad (nunca se gastan ni se restan). El cambio se aplica al instante en la app y en las reglas de Firestore.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveMinPoints} className="flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
          <div className="w-full sm:w-56">
            <label
              htmlFor="mod-hermandad-min-points"
              className="block text-xs font-bold text-[var(--text-secondary)] mb-1"
            >
              Puntos Unilife mínimos (actual: {config.minPointsToCreate})
            </label>
            <input
              id="mod-hermandad-min-points"
              type="number"
              min={0}
              max={100000}
              required
              value={minPointsInput}
              onChange={(e) => setMinPointsInput(e.target.value)}
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm font-bold tabular-nums"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            loading={savingConfig}
            loadingLabel="Guardando..."
            leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
          >
            Guardar mínimo
          </Button>
        </form>
      </div>

      {/* 2. APPROVAL QUEUE (PENDING HERMANDADES) */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] inline-flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" aria-hidden="true" />
            <span>Cola de aprobación ({pendingList.length})</span>
          </h3>
        </div>

        {pendingList.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-[12px] p-4 text-center">
            No hay solicitudes de creación de hermandad pendientes.
          </p>
        ) : (
          <div className="space-y-4">
            {pendingList.map((h) => {
              const creatorUser = users.find((u) => u.uid === h.creatorUid);
              const liveCreatorPts = Math.max(
                pointsByUid.get(h.creatorUid) || 0,
                h.creatorPointsAtCreation || 0
              );

              return (
                <div
                  key={h.id}
                  className="rounded-[12px] border border-amber-500/35 bg-[var(--bg-subtle)] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <HermandadCrest
                        name={h.name}
                        logo={h.logo}
                        primaryColor={h.primaryColor}
                        secondaryColor={h.secondaryColor}
                        sizeClass="w-14 h-14"
                      />
                      <div className="space-y-1">
                        <h4 className="font-display font-extrabold text-lg text-[var(--text-primary)]">
                          {h.name}
                        </h4>
                        <p className="text-xs font-semibold text-[var(--text-secondary)]">
                          «{h.motto}»
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span>
                            Creador: <strong className="text-[var(--text-primary)]">{h.creatorName}</strong>
                          </span>
                          <span>·</span>
                          <span className="font-bold text-[var(--accent)] tabular-nums">
                            {liveCreatorPts} pts Unilife
                          </span>
                          <span>·</span>
                          <span>{getSelectionProcessLabel(h.selectionProcess)}</span>
                          <span>·</span>
                          <span>{h.acceptingRequests ? 'Acepta solicitudes' : 'Cerrada'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="w-5 h-5 rounded-full border border-[var(--border-subtle)]"
                        style={{ backgroundColor: h.primaryColor }}
                      />
                      <span
                        className="w-5 h-5 rounded-full border border-[var(--border-subtle)]"
                        style={{ backgroundColor: h.secondaryColor }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3">
                      <p className="font-bold text-[var(--text-primary)] mb-1">Descripción</p>
                      <p className="text-[var(--text-secondary)] whitespace-pre-wrap">{h.description}</p>
                    </div>
                    <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3">
                      <p className="font-bold text-[var(--text-primary)] mb-1">Normas y selección</p>
                      <p className="text-[var(--text-secondary)] whitespace-pre-wrap">{h.rules}</p>
                      {h.selectionDetails && (
                        <p className="mt-1.5 pt-1.5 border-t border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          <strong>Acceso:</strong> {h.selectionDetails}
                        </p>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    maxLength={300}
                    value={rejectReasonById[h.id] || ''}
                    onChange={(e) =>
                      setRejectReasonById((prev) => ({ ...prev, [h.id]: e.target.value }))
                    }
                    placeholder="Motivo opcional si vas a rechazarla (lo verá el creador)..."
                    className="w-full min-h-[42px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs"
                  />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busyId === `app-${h.id}`}
                      leftIcon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
                      onClick={async () => {
                        setBusyId(`app-${h.id}`);
                        try {
                          await approveHermandadRequest(
                            h,
                            creatorUser?.faculty || 'ETSIA (Ingeniería)',
                            creatorUser?.photo || ''
                          );
                          onNotify(
                            `Hermandad «${h.name}» aprobada. ${h.creatorName} ya es presidente.`,
                            'success'
                          );
                        } catch (err) {
                          onNotify(
                            err instanceof Error ? err.message : 'No se pudo aprobar la hermandad.',
                            'error'
                          );
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    >
                      Aprobar hermandad
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={busyId === `rej-${h.id}`}
                      leftIcon={<XCircle className="w-4 h-4" aria-hidden="true" />}
                      onClick={async () => {
                        setBusyId(`rej-${h.id}`);
                        try {
                          await rejectHermandadRequest(h, rejectReasonById[h.id]);
                          onNotify(`Solicitud «${h.name}» rechazada.`, 'info');
                        } catch {
                          onNotify('No se pudo rechazar la solicitud.', 'error');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    >
                      Rechazar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. PENDING NAME CHANGE REQUESTS */}
      {pendingNameChanges.length > 0 && (
        <div className="rounded-[12px] border border-amber-500/35 bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
          <h3 className="font-display font-extrabold text-base text-[var(--text-primary)]">
            Solicitudes de cambio de nombre ({pendingNameChanges.length})
          </h3>
          <div className="space-y-3">
            {pendingNameChanges.map((h) => (
              <div
                key={`name-${h.id}`}
                className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5"
              >
                <p className="text-sm text-[var(--text-primary)]">
                  <strong>{h.name}</strong> solicita cambiar su nombre a{' '}
                  <strong className="text-[var(--accent)]">«{h.pendingName}»</strong>
                </p>
                <input
                  type="text"
                  maxLength={300}
                  value={nameRejectReasonById[h.id] || ''}
                  onChange={(e) =>
                    setNameRejectReasonById((prev) => ({ ...prev, [h.id]: e.target.value }))
                  }
                  placeholder="Motivo opcional en caso de rechazo..."
                  className="w-full min-h-[40px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busyId === `name-app-${h.id}`}
                    onClick={async () => {
                      setBusyId(`name-app-${h.id}`);
                      try {
                        await approveHermandadNameChange(h);
                        onNotify(`Nombre actualizado a «${h.pendingName}».`, 'success');
                      } catch (err) {
                        onNotify(
                          err instanceof Error ? err.message : 'No se pudo aprobar el cambio.',
                          'error'
                        );
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    Aprobar nuevo nombre
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busyId === `name-rej-${h.id}`}
                    onClick={async () => {
                      setBusyId(`name-rej-${h.id}`);
                      try {
                        await rejectHermandadNameChange(h, nameRejectReasonById[h.id]);
                        onNotify('Cambio de nombre rechazado.', 'info');
                      } catch {
                        onNotify('No se pudo rechazar el cambio de nombre.', 'error');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    Rechazar cambio
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. APPROVED HERMANDADES LIST */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] inline-flex items-center gap-2">
          <Shield className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
          <span>Hermandades aprobadas ({rankedApproved.length})</span>
        </h3>

        {rankedApproved.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-[12px] p-4 text-center">
            Aún no hay hermandades aprobadas.
          </p>
        ) : (
          <div className="space-y-3">
            {rankedApproved.map((entry) => {
              const h = entry.hermandad;
              return (
                <div
                  key={h.id}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <HermandadCrest
                      name={h.name}
                      logo={h.logo}
                      primaryColor={h.primaryColor}
                      secondaryColor={h.secondaryColor}
                      sizeClass="w-12 h-12"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-extrabold text-base text-[var(--text-primary)] truncate">
                          {h.name}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-bold tabular-nums">
                          <Trophy className="w-3 h-3" aria-hidden="true" /> #{entry.rank} · {entry.totalPoints} pts
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          {entry.memberCount} miembros
                        </span>
                        <span>·</span>
                        <span>Presidente: {h.presidentName}</span>
                        <span>·</span>
                        <span>Fundada: {formatHermandadDate(h.foundedAt || h.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Ban className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />}
                      onClick={() => setActionTarget({ hermandad: h, mode: 'suspended' })}
                    >
                      Suspender
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      onClick={() => setActionTarget({ hermandad: h, mode: 'dissolved' })}
                    >
                      Disolver
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. HERMANDAD REPORTS */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <h3 className="font-display font-extrabold text-base text-[var(--text-primary)] inline-flex items-center gap-2">
          <Flag className="w-4 h-4 text-[var(--color-error)]" aria-hidden="true" />
          <span>Reportes de hermandades ({hermandadReports.length})</span>
        </h3>
        {hermandadReports.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-[12px] p-3 text-center">
            No hay reportes sobre hermandades.
          </p>
        ) : (
          <div className="space-y-2.5">
            {hermandadReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-[var(--text-primary)]">
                    {rep.targetTitle} · <span className="text-[var(--color-error)]">{rep.reason}</span>
                  </p>
                  {rep.details && <p className="text-[var(--text-secondary)]">{rep.details}</p>}
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Reportado por {rep.reporterName} · Estado: {rep.status}
                  </p>
                </div>
                {rep.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void onResolveReport(rep.id, 'resolved')}
                    >
                      Resolver
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void onResolveReport(rep.id, 'dismissed')}
                    >
                      Descartar
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. ARCHIVED / DISSOLVED HISTORY */}
      {archivedList.length > 0 && (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-secondary)]">
            Histórico (rechazadas, suspendidas o disueltas · {archivedList.length})
          </h4>
          <div className="space-y-1.5">
            {archivedList.map((h) => (
              <div
                key={h.id}
                className="text-xs flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[var(--bg-subtle)]"
              >
                <span className="font-bold text-[var(--text-primary)]">{h.name}</span>
                <span className="text-[var(--text-secondary)]">
                  Estado: <strong>{h.status}</strong> · Creador: {h.creatorName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONFIRM SUSPEND / DISSOLVE MODAL */}
      <Modal
        isOpen={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        maxWidthClass="max-w-sm"
        title={
          <span className="inline-flex items-center gap-2 text-[var(--color-error)]">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            <span>
              {actionTarget?.mode === 'dissolved'
                ? 'Disolver hermandad'
                : 'Suspender hermandad'}
            </span>
          </span>
        }
      >
        {actionTarget && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              ¿Confirmas que quieres{' '}
              <strong>
                {actionTarget.mode === 'dissolved' ? 'disolver' : 'suspender'}
              </strong>{' '}
              la hermandad <strong>«{actionTarget.hermandad.name}»</strong>?
            </p>
            <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-[10px] p-3">
              Dejará de aparecer en público, se cerrará inmediatamente el acceso al chat privado y al muro interno, y todos sus miembros quedarán libres para unirse a otra hermandad.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setActionTarget(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                loading={busyId === `mod-${actionTarget.hermandad.id}`}
                onClick={async () => {
                  setBusyId(`mod-${actionTarget.hermandad.id}`);
                  try {
                    await suspendOrDissolveHermandad(
                      actionTarget.hermandad,
                      actionTarget.mode
                    );
                    onNotify(
                      `Hermandad «${actionTarget.hermandad.name}» ${
                        actionTarget.mode === 'dissolved' ? 'disuelta' : 'suspendida'
                      }. Todos sus miembros han quedado libres.`,
                      'info'
                    );
                    setActionTarget(null);
                  } catch {
                    onNotify('No se pudo actualizar el estado de la hermandad.', 'error');
                  } finally {
                    setBusyId(null);
                  }
                }}
              >
                {actionTarget.mode === 'dissolved' ? 'Sí, disolver' : 'Sí, suspender'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
