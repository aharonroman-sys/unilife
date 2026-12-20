import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Clock,
  Flag,
  Heart,
  MapPin,
  PartyPopper,
  Plus,
  Share2,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import { PartyConfettiOverlay } from './PartyConfettiOverlay';
import { getMeetupSpotsMeta } from '../lib/meetupUtils';
import { buildAbsoluteItemUrl } from '../lib/routing';
import {
  createMeetup,
  deleteContentItem,
} from '../services/firestoreService';
import type {
  DeepLinkFocusTarget,
  Meetup,
  MeetupAttendee,
  MeetupCategory,
  ReportTargetCollection,
  UserProfile,
} from '../types/unilife';

interface QuedadasSectionProps {
  meetups: Meetup[];
  meetupAttendeesMap: Record<string, MeetupAttendee[]>;
  joiningId: string | null;
  onToggleMeetupJoin: (meetup: Meetup) => Promise<void>;
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  favorites: string[];
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onToggleFavorite: (itemKey: string) => void;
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
  meetupAttendeesMap,
  joiningId,
  onToggleMeetupJoin,
  user,
  userProfile,
  isModerator,
  favorites,
  focusTarget,
  onConsumeFocusTarget,
  onToggleFavorite,
  onRequireAuth,
  onReport,
  onNotify,
}: QuedadasSectionProps) {
  const [filter, setFilter] = useState<'Todas' | MeetupCategory>('Todas');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailMeetup, setDetailMeetup] = useState<Meetup | null>(null);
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

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'quedadas') return;
    const target = meetups.find((m) => m.id === focusTarget.id);
    if (target) {
      setFilter('Todas');
      setDetailMeetup(target);
      setHighlightedId(target.id);
      window.setTimeout(() => {
        const el = document.getElementById(`meetup-card-${target.id}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
      window.setTimeout(() => {
        setHighlightedId((curr) => (curr === target.id ? null : curr));
      }, 2400);
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, meetups, onConsumeFocusTarget]);

  const handleJoinLeave = async (m: Meetup) => {
    await onToggleMeetupJoin(m);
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
        authorFaculty: userProfile?.faculty,
      });
      setModalOpen(false);
      setTitle('');
      setDatetime('');
      setLocation('');
      setDescription('');
      onNotify('Plan publicado en el tablón (+20 pts UniLife)');
    } catch {
      onNotify('Error al crear el plan', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Quedadas y planes universitarios">
      {/* Permanent Party Hero Banner */}
      <div className="relative overflow-hidden theme-card party-hero-box animate-party-hero rounded-2xl border p-4 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
        <PartyConfettiOverlay variant="hero" burstKey={1} />

        <div className="relative z-10 space-y-1.5">
          <div className="inline-flex items-center gap-2 font-party text-xs font-semibold text-pink-600 dark:text-amber-300">
            <PartyPopper className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Tablón Social Universitario · Algeciras</span>
          </div>
          <h1 className="font-party text-xl sm:text-3xl font-bold text-slate-900 tracking-wide">
            Quedadas y Planes
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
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
          className="relative z-10 w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white font-party text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-md cursor-pointer transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Crear plan</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-4 sm:mb-5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`shrink-0 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all whitespace-nowrap cursor-pointer ${
              filter === cat
                ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 text-white border-transparent font-party shadow-sm'
                : 'bg-white text-slate-600 border-amber-200/80 hover:bg-amber-50/60'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <PartyPopper className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-900">Todavía no hay quedadas publicadas</h3>
          <p className="text-sm text-slate-500 mt-1">
            {filter === 'Todas'
              ? 'Anímate a crear el primer plan del campus.'
              : `No hay quedadas en la categoría "${filter}".`}
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {filtered.map((m, idx) => {
          const {
            takenSpots,
            maxSpots: planMaxSpots,
            remainingSpots,
            isFull,
            isJoined,
            attendeeNames,
          } = getMeetupSpotsMeta(m, meetupAttendeesMap, user?.uid);
          const canDelete = Boolean(
            user && !m.isSeedPreview && (m.userId === user.uid || isModerator)
          );

          return (
            <article
              id={`meetup-card-${m.id}`}
              key={m.id}
              style={{ animationDelay: `${idx * 55}ms` }}
              className={`relative overflow-hidden theme-card party-card-box animate-party-hero rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                highlightedId === m.id ? 'ring-2 ring-pink-500 shadow-lg' : ''
              }`}
            >
              <PartyConfettiOverlay variant="card" burstKey={1} seed={idx + 1} />

              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-party text-pink-600 dark:text-amber-300 truncate">
                      {m.category}
                    </span>
                    <span
                      className={`font-party px-2 py-0.5 rounded-md text-[10px] shrink-0 ${
                        isFull
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {isFull
                        ? 'Completo'
                        : m.datetime.toLowerCase().includes('jueves')
                        ? 'Sale este jueves'
                        : 'Plazas abiertas'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`tabular-nums ${
                        isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                      }`}
                    >
                      {takenSpots}/{planMaxSpots} plazas
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(`meetups:${m.id}`)}
                      aria-label="Guardar quedada en favoritos"
                      className={`p-1 rounded-lg cursor-pointer ${
                        favorites.includes(`meetups:${m.id}`)
                          ? 'text-rose-500'
                          : 'text-slate-400 hover:text-rose-500'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          favorites.includes(`meetups:${m.id}`) ? 'fill-current' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="font-party font-bold text-lg text-slate-900 leading-snug">
                    {m.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <p className="text-xs text-slate-600">Organiza {m.creatorName}</p>
                    <FacultyBadge faculty={m.authorFaculty} compact />
                  </div>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{m.description}</p>

                <div className="pt-3 border-t border-amber-200/70 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    <span className="font-semibold text-slate-800">{m.datetime}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    <span>{m.location}</span>
                  </div>
                </div>
              </div>

              <div className="relative z-10 pt-3 border-t border-amber-200/70 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs text-slate-600 truncate">
                    <span className="font-semibold text-slate-800">Asistentes:</span>{' '}
                    {attendeeNames.length > 0 ? attendeeNames.join(', ') : 'Sin asistentes aún'}
                  </p>
                  <p
                    className={`text-[11px] font-semibold tabular-nums ${
                      isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                    }`}
                  >
                    {isFull
                      ? 'Aforo completo (0 plazas disponibles)'
                      : `${remainingSpots} ${
                          remainingSpots === 1 ? 'plaza disponible' : 'plazas disponibles'
                        }`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={joiningId === m.id || (!isJoined && isFull)}
                  onClick={() => handleJoinLeave(m)}
                  className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                    isJoined
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-party cursor-pointer'
                      : isFull
                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white font-party tracking-wide shadow-sm cursor-pointer'
                  }`}
                >
                  {isJoined ? <UserMinus className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>
                    {joiningId === m.id
                      ? 'Actualizando...'
                      : isJoined
                      ? 'Apuntado · Salir del plan'
                      : isFull
                      ? 'Completo'
                      : 'Apuntarme'}
                  </span>
                </button>

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {user && !m.isSeedPreview ? (
                      <button
                        type="button"
                        onClick={() => onReport('meetups', m.id, m.title)}
                        className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Flag className="w-3 h-3" /> Reportar
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={async () => {
                        const url = buildAbsoluteItemUrl('quedadas', m.id);
                        try {
                          await navigator.clipboard.writeText(url);
                          onNotify('Enlace de la quedada copiado', 'success');
                        } catch {
                          onNotify(`Enlace: ${url}`, 'info');
                        }
                      }}
                      className="text-[11px] font-medium text-slate-400 hover:text-[#2563EB] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" /> Compartir
                    </button>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteContentItem('meetups', m.id);
                        onNotify('Quedada eliminada', 'info');
                      }}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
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
      )}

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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 disabled:opacity-60 text-white font-party tracking-wide text-sm font-bold shadow-sm cursor-pointer"
              >
                {busy ? 'Publicando...' : 'Publicar plan'}
              </button>
            </form>
      </Modal>

      {/* Detail Meetup Modal (Deep-Link / Quick View) */}
      <Modal
        isOpen={Boolean(detailMeetup)}
        onClose={() => setDetailMeetup(null)}
        title={detailMeetup?.title || 'Detalle del plan'}
        maxWidthClass="max-w-lg"
      >
        {detailMeetup && (() => {
          const liveMeetup = meetups.find((x) => x.id === detailMeetup.id) || detailMeetup;
          const {
            takenSpots,
            maxSpots: planMaxSpots,
            remainingSpots,
            isFull,
            isJoined,
            attendeeNames,
          } = getMeetupSpotsMeta(liveMeetup, meetupAttendeesMap, user?.uid);

          return (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 font-party">
                    {liveMeetup.category}
                  </span>
                  {isFull && (
                    <span className="px-2 py-1 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-300 font-party">
                      Completo
                    </span>
                  )}
                </div>
                <span
                  className={`tabular-nums ${
                    isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                  }`}
                >
                  {takenSpots}/{planMaxSpots} plazas ·{' '}
                  {isFull
                    ? '0 libres'
                    : `${remainingSpots} ${remainingSpots === 1 ? 'libre' : 'libres'}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>Organiza <strong className="text-slate-900">{liveMeetup.creatorName}</strong></span>
                <FacultyBadge faculty={liveMeetup.authorFaculty} compact />
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{liveMeetup.description}</p>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs text-slate-700">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-pink-500 shrink-0" />
                  <span className="font-semibold">{liveMeetup.datetime}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-pink-500 shrink-0" />
                  <span>{liveMeetup.location}</span>
                </div>
                <p className="pt-1 border-t border-slate-200/70">
                  <strong className="text-slate-900">Asistentes ({takenSpots}):</strong>{' '}
                  {attendeeNames.length > 0 ? attendeeNames.join(', ') : 'Sin asistentes aún'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(`meetups:${liveMeetup.id}`)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      favorites.includes(`meetups:${liveMeetup.id}`)
                        ? 'border-rose-300 bg-rose-50 text-rose-600'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-rose-600'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        favorites.includes(`meetups:${liveMeetup.id}`) ? 'fill-current' : ''
                      }`}
                    />
                    <span>Favorito</span>
                  </button>
                  {user && !liveMeetup.isSeedPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailMeetup(null);
                        onReport('meetups', liveMeetup.id, liveMeetup.title);
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Reportar</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={joiningId === liveMeetup.id || (!isJoined && isFull)}
                  onClick={() => void handleJoinLeave(liveMeetup)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 ${
                    isJoined
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer'
                      : isFull
                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 text-white shadow-sm cursor-pointer'
                  }`}
                >
                  {isJoined ? <UserMinus className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>
                    {joiningId === liveMeetup.id
                      ? 'Actualizando...'
                      : isJoined
                      ? 'Apuntado · Salir del plan'
                      : isFull
                      ? 'Completo'
                      : 'Apuntarme'}
                  </span>
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </section>
  );
}
