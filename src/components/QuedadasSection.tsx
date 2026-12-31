import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  Clock,
  Flag,
  Heart,
  MapPin,
  PartyPopper,
  Plus,
  Search,
  Share2,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import { PartyConfettiOverlay } from './PartyConfettiOverlay';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  InputField,
  SelectField,
  TextareaField,
} from './ui';
import { getMeetupSpotsMeta } from '../lib/meetupUtils';
import { buildAbsoluteItemUrl } from '../lib/routing';
import { createMeetup, deleteContentItem } from '../services/firestoreService';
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

type DateQuickFilter = 'todas' | 'hoy' | 'manana' | 'finde';

const SPANISH_WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matchesDateQuickFilter(datetime: string, dateFilter: DateQuickFilter): boolean {
  if (dateFilter === 'todas') return true;
  const norm = normalizeText(datetime || '');
  const now = new Date();
  const todayDay = now.getDate();
  const todayWeekday = SPANISH_WEEKDAYS[now.getDay()];

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowDay = tomorrow.getDate();
  const tomorrowWeekday = SPANISH_WEEKDAYS[tomorrow.getDay()];

  if (dateFilter === 'hoy') {
    return (
      norm.includes('hoy') ||
      norm.includes(todayWeekday) ||
      new RegExp(`\\b${todayDay}\\b`).test(norm)
    );
  }
  if (dateFilter === 'manana') {
    return (
      norm.includes('manana') ||
      norm.includes(tomorrowWeekday) ||
      new RegExp(`\\b${tomorrowDay}\\b`).test(norm)
    );
  }
  // finde
  return (
    norm.includes('finde') ||
    norm.includes('fin de semana') ||
    norm.includes('viernes') ||
    norm.includes('sabado') ||
    norm.includes('domingo')
  );
}

const AVATAR_TONES = [
  'bg-[#2563EB] text-white',
  'bg-[#C81E5A] text-white',
  'bg-[#047857] text-white',
  'bg-[#7C3AED] text-white',
  'bg-[#D97706] text-white',
];

function StackedAttendeeAvatars({
  names,
  totalCount,
}: {
  names: string[];
  totalCount: number;
}) {
  const visible = names.slice(0, 4);
  const extra = Math.max(0, totalCount - visible.length);

  if (totalCount === 0) {
    return (
      <span className="text-xs text-[var(--text-secondary)]">
        Sé el primero en apuntarte
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className="flex items-center -space-x-2 shrink-0" aria-hidden="true">
        {visible.map((person, idx) => {
          const initial = person.trim().charAt(0).toUpperCase() || 'U';
          return (
            <span
              key={`${person}-${idx}`}
              className={`w-7 h-7 rounded-[999px] border-2 border-[var(--bg-card)] text-[11px] font-extrabold flex items-center justify-center ${
                AVATAR_TONES[idx % AVATAR_TONES.length]
              }`}
            >
              {initial}
            </span>
          );
        })}
        {extra > 0 && (
          <span className="w-7 h-7 rounded-[999px] border-2 border-[var(--bg-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[11px] font-extrabold flex items-center justify-center tabular-nums">
            +{extra}
          </span>
        )}
      </div>
      <span className="text-xs text-[var(--text-secondary)] truncate">
        {visible.length > 0 ? visible.join(', ') : `${totalCount} apuntados`}
      </span>
    </div>
  );
}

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
  const [dateFilter, setDateFilter] = useState<DateQuickFilter>('todas');
  const [search, setSearch] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailMeetup, setDetailMeetup] = useState<Meetup | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const savedScrollYRef = useRef<number | null>(null);

  // Create form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MeetupCategory>('Deporte');
  const [maxSpots, setMaxSpots] = useState(6);
  const [datetime, setDatetime] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const hasActiveFilters =
    filter !== 'Todas' || dateFilter !== 'todas' || search.trim().length > 0;

  const clearFilters = () => {
    setFilter('Todas');
    setDateFilter('todas');
    setSearch('');
  };

  const filtered = useMemo(() => {
    const normQuery = normalizeText(search.trim());
    return meetups.filter((m) => {
      if (m.status !== 'active') return false;
      if (filter !== 'Todas' && m.category !== filter) return false;
      if (!matchesDateQuickFilter(m.datetime, dateFilter)) return false;
      if (normQuery) {
        const hay = normalizeText(
          `${m.title} ${m.location} ${m.description} ${m.creatorName} ${m.datetime} ${m.category}`
        );
        if (!hay.includes(normQuery)) return false;
      }
      return true;
    });
  }, [meetups, filter, dateFilter, search]);

  const openDetail = (meetup: Meetup) => {
    savedScrollYRef.current = window.scrollY;
    setDetailMeetup(meetup);
  };

  const closeDetail = () => {
    setDetailMeetup(null);
    if (savedScrollYRef.current !== null) {
      const y = savedScrollYRef.current;
      savedScrollYRef.current = null;
      window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
    }
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'quedadas') return;
    const target = meetups.find((m) => m.id === focusTarget.id);
    if (target) {
      setFilter('Todas');
      setDateFilter('todas');
      setSearch('');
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

  const handleOpenCreateModal = () => {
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
      onNotify('No pudimos publicar el plan. Revisa los campos e inténtalo de nuevo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-mode="party"
      aria-label="Quedadas y planes universitarios"
      className="space-y-5"
    >
      {/* Compact Unified Party Hero */}
      <Card
        padding="lg"
        className="relative overflow-hidden party-hero-box flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <PartyConfettiOverlay variant="hero" burstKey={1} />

        <div className="relative z-10 space-y-1.5 pt-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-xs font-bold text-[var(--accent)]">
            <PartyPopper className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Tablón Social · Campus Bahía de Algeciras</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Quedadas y Planes
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Pádel, grupos de estudio en la biblioteca, tardeos o escapadas por la bahía.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-5 h-5" aria-hidden="true" />}
          onClick={handleOpenCreateModal}
          className="relative z-10 w-full sm:w-auto shrink-0"
        >
          Crear plan
        </Button>
      </Card>

      {/* Always-Visible Search + Date & Category Filter Chips */}
      <Card padding="sm" className="party-card-box space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-5 h-5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar quedada, lugar o actividad..."
              aria-label="Buscar quedadas"
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-11 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Quick Date Filter: Hoy / Mañana / Finde */}
          <div
            role="group"
            aria-label="Filtrar por día"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'todas', label: 'Cualquier día' },
                { id: 'hoy', label: 'Hoy' },
                { id: 'manana', label: 'Mañana' },
                { id: 'finde', label: 'Finde' },
              ] as const
            ).map((item) => (
              <Chip
                key={item.id}
                size="sm"
                active={dateFilter === item.id}
                icon={item.id !== 'todas' ? <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> : undefined}
                onClick={() => setDateFilter(item.id)}
              >
                {item.label}
              </Chip>
            ))}
          </div>
        </div>

        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              size="sm"
              active={filter === cat}
              onClick={() => setFilter(cat)}
            >
              {cat}
            </Chip>
          ))}
        </div>
      </Card>

      {/* Results or Designed Empty State */}
      {filtered.length === 0 ? (
        <EmptyState
          className="party-card-box"
          background={<PartyConfettiOverlay variant="card" burstKey={1} seed={0} />}
          icon={<PartyPopper className="w-6 h-6" />}
          title={
            hasActiveFilters
              ? 'No hay quedadas que coincidan con tus filtros'
              : 'Todavía no hay quedadas activas'
          }
          description={
            hasActiveFilters
              ? 'Prueba a limpiar los filtros o busca con otras palabras para ver todos los planes del campus.'
              : 'Aquí aparecerán los planes de deporte, estudio, tardeos y escapadas del campus. Crea la primera quedada y suma +20 pts.'
          }
          actionLabel={hasActiveFilters ? 'Limpiar filtros' : 'Crear la primera quedada'}
          onAction={hasActiveFilters ? clearFilters : handleOpenCreateModal}
          secondaryLabel={hasActiveFilters ? 'Crear plan' : undefined}
          onSecondaryAction={hasActiveFilters ? handleOpenCreateModal : undefined}
        />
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
            const isFav = favorites.includes(`meetups:${m.id}`);

            return (
              <Card
                as="article"
                id={`meetup-card-${m.id}`}
                key={m.id}
                highlighted={highlightedId === m.id}
                className="relative overflow-hidden party-card-box flex flex-col justify-between gap-4"
              >
                <PartyConfettiOverlay variant="card" burstKey={1} seed={idx + 1} />
                <div className="relative z-10 space-y-3">
                  {/* Top row: category pill + spots status + favorite */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold truncate">
                      {m.category}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-[999px] text-xs font-bold tabular-nums ${
                          isFull
                            ? 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                            : 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                        }`}
                      >
                        {isFull ? 'Completo' : `${remainingSpots} libres`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(`meetups:${m.id}`)}
                        aria-label={
                          isFav ? 'Quitar quedada de favoritos' : 'Guardar quedada en favoritos'
                        }
                        aria-pressed={isFav}
                        className={`min-w-[40px] min-h-[40px] -mr-2 rounded-[999px] flex items-center justify-center transition-colors cursor-pointer ${
                          isFav
                            ? 'text-[#BE123C]'
                            : 'text-[var(--text-secondary)] hover:text-[#BE123C]'
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Prominent Date & Time */}
                  <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                    <span className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] leading-tight truncate">
                      {m.datetime}
                    </span>
                  </div>

                  {/* Title + Organizer */}
                  <div>
                    <button
                      type="button"
                      onClick={() => openDetail(m)}
                      className="text-left group cursor-pointer w-full"
                    >
                      <h2 className="font-display font-extrabold text-lg sm:text-xl text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors leading-snug">
                        {m.title}
                      </h2>
                    </button>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        Organiza {m.creatorName}
                      </span>
                      <FacultyBadge faculty={m.authorFaculty} compact />
                      {m.hermandadName && (
                        <span
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[999px] text-[11px] font-bold border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                          style={
                            m.hermandadColor
                              ? { borderColor: `${m.hermandadColor}66` }
                              : undefined
                          }
                        >
                          {m.hermandadLogo ? (
                            <img
                              src={m.hermandadLogo}
                              alt=""
                              className="w-4 h-4 rounded-sm object-cover shrink-0"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: m.hermandadColor || 'var(--accent)' }}
                            />
                          )}
                          <span className="truncate max-w-[140px]">{m.hermandadName}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Location */}
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                    <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                    <span className="truncate">{m.location}</span>
                  </div>

                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {m.description}
                  </p>
                </div>

                {/* Participants & Always-Visible Join Button */}
                <div className="relative z-10 pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <StackedAttendeeAvatars names={attendeeNames} totalCount={takenSpots} />
                    <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                      {takenSpots}/{planMaxSpots}
                    </span>
                  </div>

                  <Button
                    variant={isJoined ? 'danger' : 'primary'}
                    fullWidth
                    loading={joiningId === m.id}
                    loadingLabel="Actualizando..."
                    disabled={!isJoined && isFull}
                    leftIcon={
                      isJoined ? (
                        <UserMinus className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <UserPlus className="w-5 h-5" aria-hidden="true" />
                      )
                    }
                    onClick={() => void onToggleMeetupJoin(m)}
                  >
                    {isJoined ? 'Apuntado · Salir' : isFull ? 'Aforo completo' : 'Unirme al plan'}
                  </Button>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1">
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
                        className="min-h-[36px] px-2 rounded-[8px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Compartir</span>
                      </button>

                      {user && !m.isSeedPreview && (
                        <button
                          type="button"
                          onClick={() => onReport('meetups', m.id, m.title)}
                          className="min-h-[36px] px-2 rounded-[8px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--color-error)] hover:bg-[var(--color-error-soft)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reportar</span>
                        </button>
                      )}
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteContentItem('meetups', m.id);
                          onNotify('Quedada eliminada', 'info');
                        }}
                        className="min-h-[36px] px-2.5 rounded-[8px] text-xs font-bold text-[var(--color-error)] hover:bg-[var(--color-error-soft)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Meetup Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Crear nueva quedada"
      >
        <form onSubmit={handleCreate} className="p-4 sm:p-5 space-y-3.5">
          <InputField
            label="Título del plan"
            required
            minLength={3}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Escapada a Getares + vóley"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Categoría"
              value={category}
              onChange={(e) => setCategory(e.target.value as MeetupCategory)}
            >
              {CATEGORIES.filter((c) => c !== 'Todas').map((c) => (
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
              value={maxSpots}
              onChange={(e) => setMaxSpots(Number(e.target.value))}
            />
          </div>

          <InputField
            label="Fecha y hora"
            required
            minLength={3}
            maxLength={80}
            value={datetime}
            onChange={(e) => setDatetime(e.target.value)}
            placeholder="Ej. Hoy · 18:30h o Viernes 20:00h"
          />

          <InputField
            label="Punto de encuentro en Algeciras"
            required
            minLength={3}
            maxLength={120}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Ej. Puerta principal ETSIA / Plaza Alta"
          />

          <TextareaField
            label="Descripción"
            required
            minLength={5}
            maxLength={600}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detalles del plan, qué llevar o cómo reconoceros..."
          />

          <Button type="submit" variant="primary" fullWidth loading={busy} loadingLabel="Publicando...">
            Publicar plan
          </Button>
        </form>
      </Modal>

      {/* Detail Meetup Modal */}
      <Modal
        isOpen={Boolean(detailMeetup)}
        onClose={closeDetail}
        title={detailMeetup?.title || 'Detalle del plan'}
        maxWidthClass="max-w-lg"
      >
        {detailMeetup &&
          (() => {
            const liveMeetup = meetups.find((x) => x.id === detailMeetup.id) || detailMeetup;
            const {
              takenSpots,
              maxSpots: planMaxSpots,
              remainingSpots,
              isFull,
              isJoined,
              attendeeNames,
            } = getMeetupSpotsMeta(liveMeetup, meetupAttendeesMap, user?.uid);
            const isFav = favorites.includes(`meetups:${liveMeetup.id}`);

            return (
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold">
                    {liveMeetup.category}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-[999px] text-xs font-bold tabular-nums ${
                      isFull
                        ? 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                        : 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                    }`}
                  >
                    {takenSpots}/{planMaxSpots} plazas ·{' '}
                    {isFull ? 'Completo' : `${remainingSpots} libres`}
                  </span>
                </div>

                <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-4 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                    <span className="font-display font-extrabold text-lg text-[var(--text-primary)]">
                      {liveMeetup.datetime}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                    <MapPin className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                    <span>{liveMeetup.location}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span>
                    Organiza <strong className="text-[var(--text-primary)]">{liveMeetup.creatorName}</strong>
                  </span>
                  <FacultyBadge faculty={liveMeetup.authorFaculty} compact />
                </div>

                <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                  {liveMeetup.description}
                </p>

                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Participantes ({takenSpots})
                  </p>
                  <StackedAttendeeAvatars names={attendeeNames} totalCount={takenSpots} />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={
                        <Heart
                          className={`w-4 h-4 ${isFav ? 'fill-current text-[#BE123C]' : ''}`}
                          aria-hidden="true"
                        />
                      }
                      onClick={() => onToggleFavorite(`meetups:${liveMeetup.id}`)}
                    >
                      {isFav ? 'Guardado' : 'Favorito'}
                    </Button>
                    {user && !liveMeetup.isSeedPreview && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Flag className="w-4 h-4" aria-hidden="true" />}
                        onClick={() => {
                          closeDetail();
                          onReport('meetups', liveMeetup.id, liveMeetup.title);
                        }}
                      >
                        Reportar
                      </Button>
                    )}
                  </div>

                  <Button
                    variant={isJoined ? 'danger' : 'primary'}
                    loading={joiningId === liveMeetup.id}
                    loadingLabel="Actualizando..."
                    disabled={!isJoined && isFull}
                    leftIcon={
                      isJoined ? (
                        <UserMinus className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <UserPlus className="w-5 h-5" aria-hidden="true" />
                      )
                    }
                    onClick={() => void onToggleMeetupJoin(liveMeetup)}
                  >
                    {isJoined ? 'Salir del plan' : isFull ? 'Completo' : 'Unirme al plan'}
                  </Button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </section>
  );
}
