import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Car,
  Clock,
  Flag,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  User as UserIcon,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { CARPOOL_ORIGINS } from '../data/campusData';
import { getCarpoolSpotsMeta } from '../lib/meetupUtils';
import {
  createCarpoolRide,
  deleteContentItem,
  getCarpoolContact,
} from '../services/firestoreService';
import type {
  CarpoolContact,
  CarpoolDestination,
  CarpoolOrigin,
  CarpoolPassenger,
  CarpoolRide,
  DeepLinkFocusTarget,
  ReportTargetCollection,
  UserPrivateInfo,
  UserProfile,
} from '../types/unilife';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  InputField,
  SelectField,
  TextareaField,
} from './ui';

interface TrayectosSectionProps {
  rides: CarpoolRide[];
  carpoolPassengersMap?: Record<string, CarpoolPassenger[]>;
  joiningId?: string | null;
  onToggleCarpoolJoin?: (ride: CarpoolRide) => Promise<void>;
  user: User | null;
  userProfile: UserProfile | null;
  userPrivate: UserPrivateInfo | null;
  isModerator: boolean;
  favorites: string[];
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onToggleFavorite: (itemKey: string) => void;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DESTINATIONS: CarpoolDestination[] = [
  'Campus ETSIA / Derecho',
  'Facultad de Enfermería (Getares)',
  'Campus y Getares',
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function SeatIcons({ taken, total }: { taken: number; total: number }) {
  const safeTotal = Math.max(1, Math.min(6, total));
  const safeTaken = Math.max(0, Math.min(safeTotal, taken));
  return (
    <div
      className="inline-flex items-center gap-1"
      aria-label={`${safeTotal - safeTaken} de ${safeTotal} plazas libres`}
    >
      {Array.from({ length: safeTotal }).map((_, idx) => {
        const occupied = idx < safeTaken;
        return (
          <span
            key={idx}
            title={occupied ? 'Plaza ocupada' : 'Plaza libre'}
            className={`w-6 h-6 rounded-[999px] flex items-center justify-center border ${
              occupied
                ? 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                : 'bg-[var(--color-success-soft)] border-[var(--color-success-border)] text-[var(--color-success)]'
            }`}
          >
            {occupied ? (
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </span>
        );
      })}
    </div>
  );
}

export function TrayectosSection({
  rides,
  carpoolPassengersMap = {},
  joiningId = null,
  onToggleCarpoolJoin,
  user,
  userProfile,
  userPrivate,
  isModerator,
  favorites,
  focusTarget,
  onConsumeFocusTarget,
  onToggleFavorite,
  onRequireAuth,
  onReport,
  onNotify,
}: TrayectosSectionProps) {
  const [originFilter, setOriginFilter] = useState<'Todos' | CarpoolOrigin>('Todos');
  const [destFilter, setDestFilter] = useState<'Todos' | CarpoolDestination>('Todos');
  const [search, setSearch] = useState('');
  const [revealedContacts, setRevealedContacts] = useState<Record<string, CarpoolContact | null>>(
    {}
  );
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailRide, setDetailRide] = useState<CarpoolRide | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const savedScrollYRef = useRef<number | null>(null);

  // Publish modal state
  const [origin, setOrigin] = useState<CarpoolOrigin>('La Línea');
  const [destination, setDestination] = useState<CarpoolDestination>('Campus ETSIA / Derecho');
  const [departureTime, setDepartureTime] = useState('08:15');
  const [returnTime, setReturnTime] = useState('14:15');
  const [daysSummary, setDaysSummary] = useState('Lunes a Viernes');
  const [seatsAvailable, setSeatsAvailable] = useState(3);
  const [fuelContribution, setFuelContribution] = useState(2);
  const [notes, setNotes] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [instagram, setInstagram] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const hasActiveFilters =
    originFilter !== 'Todos' || destFilter !== 'Todos' || search.trim().length > 0;

  const clearFilters = () => {
    setOriginFilter('Todos');
    setDestFilter('Todos');
    setSearch('');
  };

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    return rides.filter((r) => {
      if (r.status !== 'active') return false;
      if (originFilter !== 'Todos' && r.origin !== originFilter) return false;
      if (destFilter !== 'Todos' && r.destination !== destFilter) return false;
      if (q) {
        const hay = normalizeText(
          `${r.origin} ${r.destination} ${r.driverName} ${r.notes} ${r.daysSummary} ${r.departureTime}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rides, originFilter, destFilter, search]);

  const openDetail = (ride: CarpoolRide) => {
    savedScrollYRef.current = window.scrollY;
    setDetailRide(ride);
  };

  const closeDetail = () => {
    setDetailRide(null);
    if (savedScrollYRef.current !== null) {
      const y = savedScrollYRef.current;
      savedScrollYRef.current = null;
      window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
    }
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'trayectos') return;
    const target = rides.find((r) => r.id === focusTarget.id);
    if (target) {
      setOriginFilter('Todos');
      setDestFilter('Todos');
      setSearch('');
      setDetailRide(target);
      setHighlightedId(target.id);
      window.setTimeout(() => {
        const el = document.getElementById(`carpool-card-${target.id}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
      window.setTimeout(() => {
        setHighlightedId((curr) => (curr === target.id ? null : curr));
      }, 2400);
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, rides, onConsumeFocusTarget]);

  const openPublishModal = () => {
    if (!user) {
      onNotify('Inicia sesión para publicar tu coche compartido', 'info');
      onRequireAuth();
      return;
    }
    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida', 'error');
      return;
    }
    setWhatsapp(userPrivate?.whatsapp || '');
    setInstagram(userPrivate?.instagram || '');
    setNotes('');
    setModalOpen(true);
  };

  const handleRevealContact = async (ride: CarpoolRide) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (ride.isSeedPreview) {
      setRevealedContacts((prev) => ({
        ...prev,
        [ride.id]: {
          userId: ride.userId,
          whatsapp: ride.whatsapp || '',
          instagram: ride.instagram || '',
        },
      }));
      return;
    }
    setLoadingContactId(ride.id);
    try {
      const contact = await getCarpoolContact(ride.id);
      setRevealedContacts((prev) => ({
        ...prev,
        [ride.id]: contact || { userId: ride.userId, whatsapp: '', instagram: '' },
      }));
    } catch {
      onNotify('No se pudo cargar el contacto del conductor', 'error');
    } finally {
      setLoadingContactId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (notes.trim().length < 5) {
      onNotify('Describe brevemente el punto de salida o paradas', 'error');
      return;
    }
    if (!whatsapp.trim() && !instagram.trim()) {
      onNotify('Indica WhatsApp o Instagram para coordinar el viaje', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await createCarpoolRide({
        userId: user.uid,
        driverName: userProfile?.name || user.displayName || 'Estudiante UCA',
        authorFaculty: userProfile?.faculty,
        origin,
        destination,
        departureTime,
        returnTime,
        daysSummary,
        seatsAvailable,
        fuelContribution,
        notes,
        whatsapp,
        instagram,
      });
      setModalOpen(false);
      onNotify('Trayecto publicado (+20 pts UniLife)');
    } catch {
      onNotify('No pudimos publicar el trayecto. Revisa los campos e inténtalo de nuevo.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Coche compartido y trayectos diarios al campus" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--accent)]">
            Campo de Gibraltar · Ahorra gasolina y aparca fácil
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Coche compartido / Trayectos
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Viajes diarios al campus desde La Línea, Los Barrios, San Roque y Tarifa compartiendo gastos.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-5 h-5" aria-hidden="true" />}
          onClick={openPublishModal}
          className="w-full sm:w-auto shrink-0"
        >
          Publicar trayecto
        </Button>
      </div>

      {/* Always-visible Search + Origin Chips + Destination */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-5 h-5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar origen, parada, conductor u horario..."
              aria-label="Buscar trayectos"
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-11 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            aria-label="Filtrar por destino"
            value={destFilter}
            onChange={(e) => setDestFilter(e.target.value as 'Todos' | CarpoolDestination)}
            className="min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            <option value="Todos">Cualquier campus</option>
            {DESTINATIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div
          role="group"
          aria-label="Filtrar por localidad de salida"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(['Todos', ...CARPOOL_ORIGINS] as const).map((city) => (
            <Chip
              key={city}
              size="sm"
              active={originFilter === city}
              onClick={() => setOriginFilter(city)}
            >
              {city}
            </Chip>
          ))}
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Car className="w-6 h-6" />}
          title={
            hasActiveFilters
              ? 'No hay trayectos que coincidan con tus filtros'
              : 'Todavía no hay trayectos publicados'
          }
          description={
            hasActiveFilters
              ? 'Prueba a limpiar los filtros para ver todos los coches compartidos hacia el campus.'
              : 'Si bajas en coche desde tu localidad al campus, publica tus plazas libres y suma +20 pts.'
          }
          actionLabel={hasActiveFilters ? 'Limpiar filtros' : 'Publicar el primer trayecto'}
          onAction={hasActiveFilters ? clearFilters : openPublishModal}
          secondaryLabel={hasActiveFilters ? 'Publicar trayecto' : undefined}
          onSecondaryAction={hasActiveFilters ? openPublishModal : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((ride) => {
            const contact = revealedContacts[ride.id];
            const canDelete = Boolean(
              user && !ride.isSeedPreview && (ride.userId === user.uid || isModerator)
            );
            const favKey = `carpools:${ride.id}`;
            const isFav = favorites.includes(favKey);
            const {
              takenSeats,
              totalSeats,
              availableSeats,
              isFull,
              isJoined,
              isDriver,
              passengerNames,
            } = getCarpoolSpotsMeta(ride, carpoolPassengersMap, user?.uid);

            return (
              <Card
                as="article"
                id={`carpool-card-${ride.id}`}
                key={ride.id}
                highlighted={highlightedId === ride.id}
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top meta: price + favorite */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="ds-stat text-lg text-[var(--accent)] tabular-nums">
                      {ride.fuelContribution}€{' '}
                      <span className="text-xs font-sans font-semibold text-[var(--text-secondary)]">
                        gasolina
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-[999px] text-xs font-bold tabular-nums ${
                          isFull
                            ? 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                            : 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                        }`}
                      >
                        {isFull ? 'Completo' : `${availableSeats} libres`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(favKey)}
                        aria-label={isFav ? 'Quitar de favoritos' : 'Guardar trayecto en favoritos'}
                        className={`min-w-[40px] min-h-[40px] -mr-2 rounded-[999px] flex items-center justify-center cursor-pointer ${
                          isFav ? 'text-[#BE123C]' : 'text-[var(--text-secondary)] hover:text-[#BE123C]'
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Origin -> Destination Visual Line */}
                  <button
                    type="button"
                    onClick={() => openDetail(ride)}
                    className="w-full text-left rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3.5 cursor-pointer group"
                  >
                    <div className="flex items-stretch gap-3">
                      <div className="flex flex-col items-center py-1 shrink-0" aria-hidden="true">
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)]" />
                        <span className="w-0.5 flex-1 my-1 border-l-2 border-dashed border-[var(--accent-border)]" />
                        <MapPin className="w-4 h-4 text-[var(--accent)]" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display font-extrabold text-base text-[var(--text-primary)] group-hover:text-[var(--accent)] truncate">
                            {ride.origin}
                          </span>
                          <span className="font-display font-extrabold text-sm text-[var(--accent)] tabular-nums shrink-0">
                            {ride.departureTime}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {ride.destination}
                          </span>
                          <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                            Vuelta {ride.returnTime}
                          </span>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                      <span>{ride.daysSummary}</span>
                    </p>
                  </button>

                  {/* Driver Avatar + Seat Icons */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-9 h-9 rounded-[999px] ds-btn-primary text-white text-xs font-extrabold flex items-center justify-center shrink-0"
                      >
                        {ride.driverName.trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {ride.driverName}
                        </p>
                        <FacultyBadge faculty={ride.authorFaculty} compact />
                      </div>
                    </div>

                    <SeatIcons taken={takenSeats} total={totalSeats} />
                  </div>

                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {ride.notes}
                  </p>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                  {passengerNames.length > 0 && (
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      <strong className="text-[var(--text-primary)]">Pasajeros:</strong>{' '}
                      {passengerNames.join(', ')}
                    </p>
                  )}

                  {!user ? (
                    <Button
                      variant="secondary"
                      fullWidth
                      leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                      onClick={onRequireAuth}
                    >
                      Entrar para reservar plaza
                    </Button>
                  ) : (
                    <>
                      {isDriver ? (
                        <div className="w-full py-2.5 px-3 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-bold text-center tabular-nums">
                          Tu trayecto · {takenSeats}/{totalSeats} plazas ocupadas
                        </div>
                      ) : (
                        onToggleCarpoolJoin && (
                          <Button
                            variant={isJoined ? 'danger' : 'primary'}
                            fullWidth
                            loading={joiningId === ride.id}
                            loadingLabel="Actualizando..."
                            disabled={!isJoined && isFull}
                            leftIcon={
                              isJoined ? (
                                <UserMinus className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <UserPlus className="w-4 h-4" aria-hidden="true" />
                              )
                            }
                            onClick={() => void onToggleCarpoolJoin(ride)}
                          >
                            {isJoined
                              ? 'Apuntado · Salir'
                              : isFull
                              ? 'Trayecto completo'
                              : 'Unirme al trayecto'}
                          </Button>
                        )
                      )}

                      {contact ? (
                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={
                              contact.whatsapp
                                ? `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                                    `¡Hola ${ride.driverName}! Te escribo desde UniLife Algeciras por tu trayecto desde ${ride.origin}.`
                                  )}`
                                : '#'
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`min-h-[44px] px-3 rounded-[12px] bg-[#047857] hover:brightness-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 ${
                              !contact.whatsapp ? 'opacity-40 pointer-events-none' : ''
                            }`}
                          >
                            <MessageCircle className="w-4 h-4" aria-hidden="true" />
                            <span>{contact.whatsapp ? 'WhatsApp' : 'Sin WhatsApp'}</span>
                          </a>
                          <a
                            href={
                              contact.instagram
                                ? `https://instagram.com/${contact.instagram.replace('@', '')}`
                                : '#'
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`min-h-[44px] px-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs font-bold flex items-center justify-center truncate ${
                              !contact.instagram ? 'opacity-40 pointer-events-none' : ''
                            }`}
                          >
                            <span>{contact.instagram ? `@${contact.instagram}` : 'Sin IG'}</span>
                          </a>
                        </div>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          fullWidth
                          loading={loadingContactId === ride.id}
                          loadingLabel="Cargando..."
                          leftIcon={<MessageCircle className="w-4 h-4" aria-hidden="true" />}
                          onClick={() => void handleRevealContact(ride)}
                        >
                          Ver contacto del conductor
                        </Button>
                      )}
                    </>
                  )}

                  <div className="flex items-center justify-between pt-0.5">
                    {user && !ride.isSeedPreview ? (
                      <button
                        type="button"
                        onClick={() =>
                          onReport('carpools', ride.id, `${ride.origin} — ${ride.driverName}`)
                        }
                        className="min-h-[36px] px-2 rounded-[8px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--color-error)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reportar</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteContentItem('carpools', ride.id);
                          onNotify('Trayecto eliminado', 'info');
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

      {/* Publish Carpool Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Publicar coche compartido"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Salida desde"
              value={origin}
              onChange={(e) => setOrigin(e.target.value as CarpoolOrigin)}
            >
              {CARPOOL_ORIGINS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Destino UCA"
              value={destination}
              onChange={(e) => setDestination(e.target.value as CarpoolDestination)}
            >
              {DESTINATIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </SelectField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Hora de ida"
              required
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              placeholder="08:15"
            />
            <InputField
              label="Hora de vuelta"
              required
              value={returnTime}
              onChange={(e) => setReturnTime(e.target.value)}
              placeholder="14:15"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <InputField
              label="Días"
              required
              value={daysSummary}
              onChange={(e) => setDaysSummary(e.target.value)}
              placeholder="L-V"
            />
            <InputField
              label="Plazas"
              type="number"
              required
              min={1}
              max={6}
              value={seatsAvailable}
              onChange={(e) => setSeatsAvailable(Number(e.target.value))}
            />
            <InputField
              label="Gasolina (€)"
              type="number"
              required
              min={0}
              max={20}
              step={0.5}
              value={fuelContribution}
              onChange={(e) => setFuelContribution(Number(e.target.value))}
            />
          </div>

          <TextareaField
            label="Punto de recogida y detalles"
            required
            minLength={5}
            maxLength={400}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Salgo desde la rotonda principal y aparco junto a la ETSIA..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="WhatsApp"
              maxLength={24}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="34600112233"
            />
            <InputField
              label="Instagram"
              maxLength={60}
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="usuario_uca"
            />
          </div>

          <Button type="submit" variant="primary" fullWidth loading={submitting} loadingLabel="Publicando...">
            Publicar trayecto
          </Button>
        </form>
      </Modal>

      {/* Detail Carpool Modal */}
      <Modal
        isOpen={Boolean(detailRide)}
        onClose={closeDetail}
        title={detailRide ? `${detailRide.origin} → ${detailRide.destination}` : 'Detalle del trayecto'}
        maxWidthClass="max-w-md"
      >
        {detailRide &&
          (() => {
            const liveRide = rides.find((x) => x.id === detailRide.id) || detailRide;
            const contact = revealedContacts[liveRide.id];
            const favKey = `carpools:${liveRide.id}`;
            const isFav = favorites.includes(favKey);
            const {
              takenSeats,
              totalSeats,
              availableSeats,
              isFull,
              isJoined,
              isDriver,
              passengerNames,
            } = getCarpoolSpotsMeta(liveRide, carpoolPassengersMap, user?.uid);
            return (
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <SeatIcons taken={takenSeats} total={totalSeats} />
                  <span className="ds-stat text-xl text-[var(--accent)] tabular-nums">
                    {liveRide.fuelContribution}€ gasolina
                  </span>
                </div>

                <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-4 space-y-2 text-sm">
                  <p className="font-bold text-[var(--text-primary)]">
                    {liveRide.origin} → {liveRide.destination}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    Ida: <strong className="text-[var(--text-primary)]">{liveRide.departureTime}</strong> · Vuelta:{' '}
                    <strong className="text-[var(--text-primary)]">{liveRide.returnTime}</strong> ({liveRide.daysSummary})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                    <strong className="text-[var(--text-primary)]">
                      Plazas ({availableSeats} libres de {totalSeats}):
                    </strong>{' '}
                    {passengerNames.length > 0 ? passengerNames.join(', ') : 'Sin pasajeros aún'}
                  </p>
                </div>

                <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                  {liveRide.notes}
                </p>

                {!user ? (
                  <Button
                    variant="secondary"
                    fullWidth
                    leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                    onClick={() => {
                      closeDetail();
                      onRequireAuth();
                    }}
                  >
                    Inicia sesión para reservar plaza
                  </Button>
                ) : (
                  <div className="space-y-2">
                    {!isDriver && onToggleCarpoolJoin && (
                      <Button
                        variant={isJoined ? 'danger' : 'primary'}
                        fullWidth
                        loading={joiningId === liveRide.id}
                        disabled={!isJoined && isFull}
                        onClick={() => void onToggleCarpoolJoin(liveRide)}
                      >
                        {isJoined ? 'Salir del trayecto' : isFull ? 'Completo' : 'Unirme al trayecto'}
                      </Button>
                    )}

                    {contact ? (
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={
                            contact.whatsapp
                              ? `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                                  `¡Hola ${liveRide.driverName}! Te escribo desde UniLife Algeciras por tu trayecto desde ${liveRide.origin}.`
                                )}`
                              : '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`min-h-[44px] px-3 rounded-[12px] bg-[#047857] text-white text-xs font-bold flex items-center justify-center gap-1.5 ${
                            !contact.whatsapp ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                          <span>{contact.whatsapp ? 'WhatsApp' : 'Sin WhatsApp'}</span>
                        </a>
                        <a
                          href={
                            contact.instagram
                              ? `https://instagram.com/${contact.instagram.replace('@', '')}`
                              : '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`min-h-[44px] px-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs font-bold flex items-center justify-center ${
                            !contact.instagram ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          <span>{contact.instagram ? `@${contact.instagram}` : 'Sin IG'}</span>
                        </a>
                      </div>
                    ) : (
                      <Button
                        variant="secondary"
                        fullWidth
                        loading={loadingContactId === liveRide.id}
                        onClick={() => void handleRevealContact(liveRide)}
                      >
                        Ver contacto del conductor
                      </Button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current text-[#BE123C]' : ''}`} />
                    }
                    onClick={() => onToggleFavorite(favKey)}
                  >
                    {isFav ? 'Guardado' : 'Favorito'}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={closeDetail}>
                    Cerrar
                  </Button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </section>
  );
}
