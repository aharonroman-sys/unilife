import React, { useEffect, useMemo, useState } from 'react';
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
  SearchX,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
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
  const [revealedContacts, setRevealedContacts] = useState<Record<string, CarpoolContact | null>>({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailRide, setDetailRide] = useState<CarpoolRide | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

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

  const filtered = useMemo(
    () =>
      rides.filter(
        (r) =>
          r.status === 'active' &&
          (originFilter === 'Todos' || r.origin === originFilter) &&
          (destFilter === 'Todos' || r.destination === destFilter)
      ),
    [rides, originFilter, destFilter]
  );

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'trayectos') return;
    const target = rides.find((r) => r.id === focusTarget.id);
    if (target) {
      setOriginFilter('Todos');
      setDestFilter('Todos');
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
      onNotify('Trayecto publicado (+20 Créditos UniLife)');
    } catch {
      onNotify('Error al publicar el trayecto', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Coche compartido y trayectos diarios al campus">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Campo de Gibraltar · Ahorra gasolina y aparca fácil
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Coche compartido / Trayectos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Viajes diarios al campus desde La Línea, Los Barrios, San Roque y Tarifa compartiendo gastos de combustible.
          </p>
        </div>

        <button
          type="button"
          onClick={openPublishModal}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Publicar trayecto</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 mb-5 sm:mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 sm:pb-0">
          <span className="text-xs font-semibold text-slate-500 mr-1 shrink-0">Origen:</span>
          {(['Todos', ...CARPOOL_ORIGINS] as const).map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setOriginFilter(city)}
              className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                originFilter === city
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {city}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <label htmlFor="carpool-dest" className="text-xs font-semibold text-slate-500 whitespace-nowrap">
            Destino:
          </label>
          <select
            id="carpool-dest"
            value={destFilter}
            onChange={(e) => setDestFilter(e.target.value as 'Todos' | CarpoolDestination)}
            className="flex-1 lg:flex-initial min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="Todos">Cualquier campus</option>
            {DESTINATIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <SearchX className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-bold text-slate-900">No hay trayectos desde esta localidad todavía</h3>
          <p className="text-sm text-slate-500 mt-1">
            Si bajas en coche desde {originFilter === 'Todos' ? 'tu localidad' : originFilter}, publica tus plazas libres.
          </p>
        </div>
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
              <article
                id={`carpool-card-${ride.id}`}
                key={ride.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                  highlightedId === ride.id
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30 shadow-lg'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span
                      className={`px-2 py-0.5 rounded-md inline-flex items-center gap-1 tabular-nums ${
                        isFull
                          ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                          : 'bg-emerald-500/12 text-emerald-600'
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      {isFull
                        ? 'Completo (0 plazas)'
                        : `${availableSeats} ${
                            availableSeats === 1 ? 'plaza libre' : 'plazas libres'
                          }`}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {takenSeats}/{totalSeats} ocupadas
                      </span>
                      <span className="font-bold text-[#2563EB] tabular-nums">
                        {ride.fuelContribution}€ gasolina
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(favKey)}
                        aria-label="Guardar trayecto en favoritos"
                        className={`p-1 rounded-lg cursor-pointer ${
                          isFav ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900 leading-snug inline-flex items-center gap-1.5">
                      <Car className="w-4 h-4 text-[#2563EB] shrink-0" />
                      <span>{ride.origin} → Algeciras</span>
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="text-xs text-slate-500">Conduce {ride.driverName}</span>
                      <FacultyBadge faculty={ride.authorFaculty} compact />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
                    <p className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span>{ride.destination}</span>
                    </p>
                    <p className="text-slate-600 inline-flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span>
                        Ida: <strong>{ride.departureTime}</strong> · Vuelta: <strong>{ride.returnTime}</strong> ({ride.daysSummary})
                      </span>
                    </p>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">{ride.notes}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="space-y-0.5">
                    <p className="text-xs text-slate-600 truncate">
                      <span className="font-semibold text-slate-800">Pasajeros:</span>{' '}
                      {passengerNames.length > 0 ? passengerNames.join(', ') : 'Sin pasajeros aún'}
                    </p>
                    <p
                      className={`text-[11px] font-semibold tabular-nums ${
                        isFull ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                      }`}
                    >
                      {isFull
                        ? `Trayecto completo (${takenSeats}/${totalSeats} plazas ocupadas)`
                        : `${availableSeats} de ${totalSeats} ${
                            totalSeats === 1 ? 'plaza disponible' : 'plazas disponibles'
                          }`}
                    </p>
                  </div>

                  {!user ? (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="w-full min-h-[42px] py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Inicia sesión para reservar plaza</span>
                    </button>
                  ) : (
                    <>
                      {isDriver ? (
                        <div className="w-full py-2 px-3 rounded-xl bg-blue-500/10 border border-blue-500/25 text-[#2563EB] dark:text-blue-300 text-xs font-semibold text-center tabular-nums">
                          Tu trayecto · {takenSeats}/{totalSeats} plazas ocupadas
                        </div>
                      ) : (
                        onToggleCarpoolJoin && (
                          <button
                            type="button"
                            disabled={joiningId === ride.id || (!isJoined && isFull)}
                            onClick={() => void onToggleCarpoolJoin(ride)}
                            className={`w-full min-h-[42px] py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                              isJoined
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer'
                                : isFull
                                ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer'
                            }`}
                          >
                            {isJoined ? (
                              <UserMinus className="w-3.5 h-3.5" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {joiningId === ride.id
                                ? 'Actualizando...'
                                : isJoined
                                ? 'Apuntado · Salir del trayecto'
                                : isFull
                                ? 'Completo'
                                : 'Unirme al trayecto'}
                            </span>
                          </button>
                        )
                      )}

                      {contact ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                            className={`min-h-[40px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              !contact.whatsapp ? 'opacity-40 pointer-events-none' : ''
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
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
                            className={`min-h-[40px] py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              !contact.instagram ? 'opacity-40 pointer-events-none' : ''
                            }`}
                          >
                            <span>{contact.instagram ? `@${contact.instagram}` : 'Sin IG'}</span>
                          </a>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={loadingContactId === ride.id}
                          onClick={() => handleRevealContact(ride)}
                          className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>
                            {loadingContactId === ride.id
                              ? 'Cargando...'
                              : 'Ver contacto del conductor'}
                          </span>
                        </button>
                      )}
                    </>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    {user && !ride.isSeedPreview ? (
                      <button
                        type="button"
                        onClick={() => onReport('carpools', ride.id, `${ride.origin} — ${ride.driverName}`)}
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
                          await deleteContentItem('carpools', ride.id);
                          onNotify('Trayecto eliminado', 'info');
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

      {/* Publish Carpool Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Publicar coche compartido al campus"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Salida desde</label>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value as CarpoolOrigin)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {CARPOOL_ORIGINS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Destino UCA</label>
              <select
                value={destination}
                onChange={(e) => setDestination(e.target.value as CarpoolDestination)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {DESTINATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Hora de ida</label>
              <input
                required
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                placeholder="08:15"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Hora de vuelta</label>
              <input
                required
                value={returnTime}
                onChange={(e) => setReturnTime(e.target.value)}
                placeholder="14:15"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Días</label>
              <input
                required
                value={daysSummary}
                onChange={(e) => setDaysSummary(e.target.value)}
                placeholder="L-V"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Plazas</label>
              <input
                type="number"
                required
                min={1}
                max={6}
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Gasolina (€)</label>
              <input
                type="number"
                required
                min={0}
                max={20}
                step={0.5}
                value={fuelContribution}
                onChange={(e) => setFuelContribution(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Punto de recogida y detalles
            </label>
            <textarea
              required
              minLength={5}
              maxLength={400}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Salgo desde la rotonda principal y aparco junto a la ETSIA..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">WhatsApp</label>
              <input
                maxLength={24}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="34600112233"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Instagram</label>
              <input
                maxLength={60}
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="usuario_uca"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {submitting ? 'Publicando...' : 'Publicar trayecto'}
          </button>
        </form>
      </Modal>

      {/* Detail Carpool Modal */}
      <Modal
        isOpen={Boolean(detailRide)}
        onClose={() => setDetailRide(null)}
        title={detailRide ? `${detailRide.origin} → ${detailRide.destination}` : 'Detalle del trayecto'}
        maxWidthClass="max-w-md"
      >
        {detailRide && (() => {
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
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span
                  className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 tabular-nums ${
                    isFull
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                      : 'bg-emerald-500/12 text-emerald-600'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  {isFull
                    ? `Completo (${takenSeats}/${totalSeats} ocupadas)`
                    : `${availableSeats} ${
                        availableSeats === 1 ? 'plaza libre' : 'plazas libres'
                      } · ${takenSeats}/${totalSeats}`}
                </span>
                <span className="font-bold text-[#2563EB] tabular-nums">
                  {liveRide.fuelContribution}€ aporte gasolina
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>
                  Conduce <strong className="text-slate-900">{liveRide.driverName}</strong>
                </span>
                <FacultyBadge faculty={liveRide.authorFaculty} compact />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span>{liveRide.destination}</span>
                </p>
                <p className="text-slate-600 inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span>
                    Ida: <strong>{liveRide.departureTime}</strong> · Vuelta:{' '}
                    <strong>{liveRide.returnTime}</strong> ({liveRide.daysSummary})
                  </span>
                </p>
                <p className="pt-1 border-t border-slate-200/70 text-slate-600">
                  <strong className="text-slate-900">Pasajeros ({takenSeats}/{totalSeats}):</strong>{' '}
                  {passengerNames.length > 0 ? passengerNames.join(', ') : 'Sin pasajeros aún'}
                </p>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{liveRide.notes}</p>

              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    setDetailRide(null);
                    onRequireAuth();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Inicia sesión para reservar plaza</span>
                </button>
              ) : (
                <div className="space-y-2">
                  {isDriver ? (
                    <div className="w-full py-2 px-3 rounded-xl bg-blue-500/10 border border-blue-500/25 text-[#2563EB] dark:text-blue-300 text-xs font-semibold text-center tabular-nums">
                      Tu trayecto · {takenSeats}/{totalSeats} plazas ocupadas
                    </div>
                  ) : (
                    onToggleCarpoolJoin && (
                      <button
                        type="button"
                        disabled={joiningId === liveRide.id || (!isJoined && isFull)}
                        onClick={() => void onToggleCarpoolJoin(liveRide)}
                        className={`w-full min-h-[42px] py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          isJoined
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer'
                            : isFull
                            ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer'
                        }`}
                      >
                        {isJoined ? (
                          <UserMinus className="w-3.5 h-3.5" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {joiningId === liveRide.id
                            ? 'Actualizando...'
                            : isJoined
                            ? 'Apuntado · Salir del trayecto'
                            : isFull
                            ? 'Completo'
                            : 'Unirme al trayecto'}
                        </span>
                      </button>
                    )
                  )}

                  {contact ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                        className={`py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 ${
                          !contact.whatsapp ? 'opacity-40 pointer-events-none' : ''
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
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
                        className={`py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 ${
                          !contact.instagram ? 'opacity-40 pointer-events-none' : ''
                        }`}
                      >
                        <span>{contact.instagram ? `@${contact.instagram}` : 'Sin IG'}</span>
                      </a>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingContactId === liveRide.id}
                      onClick={() => void handleRevealContact(liveRide)}
                      className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>
                        {loadingContactId === liveRide.id
                          ? 'Cargando...'
                          : 'Ver contacto del conductor'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(favKey)}
                  className={`text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    isFav ? 'text-rose-500' : 'text-slate-500 hover:text-rose-500'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                  <span>{isFav ? 'Guardado en favoritos' : 'Guardar favorito'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailRide(null)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </section>
  );
}
