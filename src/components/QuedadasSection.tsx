import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Clock,
  Flag,
  MapPin,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { Modal } from './Modal';
import {
  createMeetup,
  deleteContentItem,
  getMeetupAttendees,
  toggleMeetupJoin,
} from '../services/firestoreService';
import type {
  Meetup,
  MeetupAttendee,
  MeetupCategory,
  ReportTargetCollection,
  UserProfile,
} from '../types/unilife';

interface QuedadasSectionProps {
  meetups: Meetup[];
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const CATEGORIES: ('Todas' | MeetupCategory)[] = [
  'Todas',
  'Deporte',
  'Grupo de estudio',
  'Tardeo / Cañas',
  'Gaming / Juegos de mesa',
  'Playa / Escapada',
];

export function QuedadasSection({
  meetups,
  user,
  userProfile,
  isModerator,
  onRequireAuth,
  onReport,
  onNotify,
}: QuedadasSectionProps) {
  const [filter, setFilter] = useState<'Todas' | MeetupCategory>('Todas');
  const [attendeesMap, setAttendeesMap] = useState<Record<string, MeetupAttendee[]>>({});
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Modal fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MeetupCategory>('Deporte');
  const [maxSpots, setMaxSpots] = useState(6);
  const [datetime, setDatetime] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () =>
      meetups.filter(
        (m) => m.status === 'active' && (filter === 'Todas' || m.category === filter)
      ),
    [meetups, filter]
  );

  // Load attendees subcollections when user is authenticated
  useEffect(() => {
    if (!user) {
      setAttendeesMap({});
      return;
    }
    const liveMeetups = meetups.filter((m) => !m.isSeedPreview);
    Promise.all(
      liveMeetups.map(async (m) => {
        const list = await getMeetupAttendees(m.id);
        return [m.id, list] as const;
      })
    ).then((pairs) => {
      const next: Record<string, MeetupAttendee[]> = {};
      for (const [id, list] of pairs) next[id] = list;
      setAttendeesMap(next);
    });
  }, [user, meetups]);

  const handleJoinLeave = async (m: Meetup) => {
    if (!user) {
      onNotify('Inicia sesión para apuntarte a un plan', 'info');
      onRequireAuth();
      return;
    }
    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida', 'error');
      return;
    }
    if (m.isSeedPreview) {
      onNotify('Vista previa: sincroniza el catálogo desde Moderación para apuntarte en vivo', 'info');
      return;
    }

    const attendees = attendeesMap[m.id] || [];
    const isJoined = attendees.some((a) => a.userId === user.uid);
    if (!isJoined && m.attendeesCount >= m.maxSpots) {
      onNotify('El plan ya está completo', 'error');
      return;
    }

    setJoiningId(m.id);
    try {
      const myName = userProfile?.name || user.displayName || 'Estudiante UCA';
      const nowJoined = await toggleMeetupJoin(m.id, user.uid, myName, isJoined);
      const refreshed = await getMeetupAttendees(m.id);
      setAttendeesMap((prev) => ({ ...prev, [m.id]: refreshed }));
      onNotify(nowJoined ? 'Te has apuntado al plan' : 'Has salido del plan', nowJoined ? 'success' : 'info');
    } catch {
      onNotify('No se pudo actualizar tu plaza', 'error');
    } finally {
      setJoiningId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      await createMeetup({
        title,
        category,
        datetime,
        location,
        maxSpots,
        description,
        userId: user.uid,
        creatorName: userProfile?.name || user.displayName || 'Estudiante UCA',
      });
      setModalOpen(false);
      setTitle('');
      setDatetime('');
      setLocation('');
      setDescription('');
      onNotify('Plan publicado en el tablón');
    } catch {
      onNotify('Error al crear el plan', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Quedadas y planes universitarios">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Tablón Social Universitario · Algeciras
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Quedadas y Planes
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Pádel, grupos de estudio en la biblioteca, tardeos o escapadas por la bahía.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) {
              onNotify('Inicia sesión para crear una quedada', 'info');
              onRequireAuth();
              return;
            }
            if (userProfile?.isBanned) {
              onNotify('Tu cuenta está suspendida', 'error');
              return;
            }
            setModalOpen(true);
          }}
          className="shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Crear plan</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`shrink-0 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
              filter === cat
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((m) => {
          const attendees = attendeesMap[m.id] || [];
          const isJoined = Boolean(user && attendees.some((a) => a.userId === user.uid));
          const isFull = m.attendeesCount >= m.maxSpots;
          const canDelete = Boolean(
            user && !m.isSeedPreview && (m.userId === user.uid || isModerator)
          );
          const attendeeNames = attendees.length
            ? attendees.map((a) => a.name)
            : m.previewAttendees || [m.creatorName];

          return (
            <article
              key={m.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="text-[#2563EB]">{m.category}</span>
                  <span
                    className={`tabular-nums ${
                      isFull ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {m.attendeesCount}/{m.maxSpots} plazas
                  </span>
                </div>

                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900 leading-snug">
                    {m.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Organiza {m.creatorName}</p>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{m.description}</p>

                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span className="font-semibold text-slate-800">{m.datetime}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span>{m.location}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <p className="text-xs text-slate-500 truncate">
                  <span className="font-semibold text-slate-700">Asistentes:</span>{' '}
                  {attendeeNames.join(', ')}
                </p>

                <button
                  type="button"
                  disabled={joiningId === m.id || (!isJoined && isFull)}
                  onClick={() => handleJoinLeave(m)}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    isJoined
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                      : isFull
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-[#2563EB] hover:bg-blue-700 text-white'
                  }`}
                >
                  {isJoined ? <UserMinus className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>
                    {joiningId === m.id
                      ? 'Actualizando...'
                      : isJoined
                      ? 'Salir del plan'
                      : isFull
                      ? 'Plan completo'
                      : 'Me apunto'}
                  </span>
                </button>

                <div className="flex items-center justify-between">
                  {user && !m.isSeedPreview ? (
                    <button
                      type="button"
                      onClick={() => onReport('meetups', m.id, m.title)}
                      className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                    >
                      <Flag className="w-3 h-3" /> Reportar
                    </button>
                  ) : (
                    <span />
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteContentItem('meetups', m.id);
                        onNotify('Quedada eliminada', 'info');
                      }}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Eliminar
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create Meetup Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Crear nueva quedada o plan"
      >
        <form onSubmit={handleCreate} className="p-4 sm:p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Título del plan
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Escapada a Getares + vóley"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Categoría
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MeetupCategory)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {CATEGORIES.filter((c) => c !== 'Todas').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Plazas máximas
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    required
                    value={maxSpots}
                    onChange={(e) => setMaxSpots(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Fecha y hora
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={80}
                  value={datetime}
                  onChange={(e) => setDatetime(e.target.value)}
                  placeholder="Ej. Viernes 4 Dic · 18:00h"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Punto de encuentro en Algeciras
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={120}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej. Puerta principal ETSIA / Plaza Alta"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Descripción
                </label>
                <textarea
                  required
                  minLength={5}
                  maxLength={600}
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detalles del plan..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {busy ? 'Publicando...' : 'Publicar plan'}
              </button>
            </form>
      </Modal>
    </section>
  );
}
