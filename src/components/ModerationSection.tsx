import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  CheckCircle2,
  Database,
  ExternalLink,
  EyeOff,
  RotateCcw,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { firebaseConfig, MODERATOR_EMAIL } from '../lib/firebase';
import { RankBadge } from './RankBadge';
import {
  deleteContentItem,
  resolveModerationReport,
  seedCampusDatabase,
  setContentStatus,
  setUserBanStatus,
  setUserModeratorRole,
} from '../services/firestoreService';
import type {
  HousingListing,
  LocalSpot,
  Meetup,
  ModerationReport,
  StudyNote,
  Subject,
  SubjectReview,
  TutorOffer,
  UserProfile,
} from '../types/unilife';

interface ModerationSectionProps {
  user: User | null;
  isModerator: boolean;
  reports: ModerationReport[];
  users: UserProfile[];
  housing: HousingListing[];
  subjects: Subject[];
  reviews: SubjectReview[];
  notes: StudyNote[];
  tutors: TutorOffer[];
  meetups: Meetup[];
  spots: LocalSpot[];
  hasSeedPreviewOnly: boolean;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type ModTab = 'reports' | 'content' | 'users' | 'firebase-guide';

export function ModerationSection({
  user,
  isModerator,
  reports,
  users,
  housing,
  subjects,
  reviews,
  notes,
  tutors,
  meetups,
  spots,
  hasSeedPreviewOnly,
  onNotify,
}: ModerationSectionProps) {
  const [tab, setTab] = useState<ModTab>('reports');
  const [contentFilter, setContentFilter] = useState<'all' | 'housing' | 'reviews' | 'notes' | 'tutors' | 'meetups' | 'spots'>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const pendingReports = useMemo(
    () => reports.filter((r) => r.status === 'pending'),
    [reports]
  );

  const unifiedContent = useMemo(() => {
    const rows: {
      col: 'housing' | 'reviews' | 'notes' | 'tutors' | 'meetups' | 'spots';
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
  }, [housing, reviews, notes, tutors, meetups, spots, contentFilter, search]);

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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Control de Comunidad · Proyecto {firebaseConfig.projectId}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Panel de Moderación
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestiona reportes en tiempo real, oculta o elimina publicaciones y administra los
            permisos de los clientes.
          </p>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={handleSeedDatabase}
          className="shrink-0 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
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

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        {[
          { label: 'Reportes pendientes', value: pendingReports.length, highlight: pendingReports.length > 0 },
          { label: 'Clientes registrados', value: users.length, highlight: false },
          { label: 'Pisos activos', value: housing.filter((x) => !x.isSeedPreview && x.status === 'active').length, highlight: false },
          { label: 'Asignaturas', value: subjects.filter((x) => !x.isSeedPreview).length, highlight: false },
          { label: 'Quedadas y Guía', value: meetups.filter((x) => !x.isSeedPreview).length + spots.filter((x) => !x.isSeedPreview).length, highlight: false },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p
              className={`font-display text-2xl font-extrabold tabular-nums mt-1 ${
                kpi.highlight ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-xl border border-slate-200/70 mb-6">
        {(
          [
            { id: 'reports', label: `Reportes (${pendingReports.length})` },
            { id: 'content', label: `Contenido (${unifiedContent.length})` },
            { id: 'users', label: `Usuarios y Roles (${users.length})` },
            { id: 'firebase-guide', label: 'Guía Firebase Console' },
          ] as { id: ModTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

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
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      Desestimar
                    </button>
                  </div>
                )}
              </div>
            ))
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
                  e.target.value as 'all' | 'housing' | 'reviews' | 'notes' | 'tutors' | 'meetups' | 'spots'
                )
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium"
            >
              <option value="all">Todas las colecciones</option>
              <option value="housing">Pisos y Compis</option>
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
                            row.status === 'active' ? 'text-emerald-600' : 'text-amber-600'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {row.status === 'active' ? (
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
                              await setContentStatus(row.col, row.id, 'active');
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

      {/* TAB 3: USERS & ROLES */}
      {tab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Estudiante</th>
                <th className="py-3 px-4">Rango</th>
                <th className="py-3 px-4">Facultad / Barrio</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {users.map((u) => {
                const isSelf = u.uid === user.uid;
                return (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-xs font-mono text-slate-400">{u.uid.slice(0, 12)}...</p>
                    </td>
                    <td className="py-3 px-4">
                      {u.careerStartAcademicYear ? (
                        <RankBadge careerStartAcademicYear={u.careerStartAcademicYear} size="sm" />
                      ) : (
                        <span className="text-xs text-slate-400">Sin configurar</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {u.faculty} · {u.barrio}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          u.role === 'moderator' ? 'text-[#2563EB]' : 'text-slate-700'
                        }
                      >
                        {u.role === 'moderator' ? 'Moderador' : 'Cliente'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className={u.isBanned ? 'text-rose-600' : 'text-emerald-600'}>
                        {u.isBanned ? 'Suspendido' : 'Activo'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      {!isSelf && (
                        <>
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
                            className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            {u.role === 'moderator' ? 'Hacer Cliente' : 'Hacer Moderador'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await setUserBanStatus(u.uid, !u.isBanned);
                              onNotify(
                                u.isBanned ? 'Cuenta reactivada' : 'Cuenta suspendida',
                                'info'
                              );
                            }}
                            className={`text-xs font-semibold hover:underline inline-flex items-center gap-1 ${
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
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: FIREBASE CONSOLE SETUP GUIDE */}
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
    </section>
  );
}
