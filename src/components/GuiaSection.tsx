import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Building2, Clock, Flag, Map as MapIcon, MapPin, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { FacultyBadge } from './FacultyBadge';
import { formatEur, GooglePayCheckoutModal } from './GooglePayCheckoutModal';
import { GuiaRouteBanner } from './GuiaRouteBanner';
import { LocationPickerMap, type PickedLocation } from './LocationPickerMap';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { SpotsMap } from './SpotsMap';
import { BARRIOS, SPOT_CATEGORIES } from '../data/campusData';
import { GOOGLE_MAPS_API_KEY, isValidCoordinates } from '../lib/maps';
import {
  createSpot,
  DEFAULT_PUBLICATION_FEES,
  deleteContentItem,
  updateSpotLocation,
} from '../services/firestoreService';
import type {
  DeepLinkFocusTarget,
  LocalSpot,
  PublicationFeesConfig,
  ReportTargetCollection,
  SpotCategory,
  UserProfile,
} from '../types/unilife';

interface GuiaSectionProps {
  spots: LocalSpot[];
  mySubmissions?: LocalSpot[];
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  isBusinessUser?: boolean;
  publicationFees?: PublicationFeesConfig;
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function GuiaSection({
  spots,
  mySubmissions = [],
  user,
  userProfile,
  isModerator,
  isBusinessUser = false,
  publicationFees = DEFAULT_PUBLICATION_FEES,
  focusTarget,
  onConsumeFocusTarget,
  onRequireAuth,
  onReport,
  onNotify,
}: GuiaSectionProps) {
  const [catFilter, setCatFilter] = useState<'Todas' | SpotCategory>('Todas');
  const [barrioFilter, setBarrioFilter] = useState('Todos');
  const [showMap, setShowMap] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailSpot, setDetailSpot] = useState<LocalSpot | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<SpotCategory>(SPOT_CATEGORIES[0]);
  const [barrio, setBarrio] = useState<string>(BARRIOS[0]);
  const [spotLocation, setSpotLocation] = useState<PickedLocation | null>(null);
  const [photo, setPhoto] = useState('');
  const [price, setPrice] = useState<'€' | '€€' | '€€€'>('€');
  const [badge, setBadge] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [conditions, setConditions] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingDraftId, setPendingDraftId] = useState<string | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<{ id: string; title: string } | null>(null);

  const guiaFeeEur = publicationFees.precio_publicacion_guia;

  const [editingLocationSpot, setEditingLocationSpot] = useState<LocalSpot | null>(null);
  const [editLocationValue, setEditLocationValue] = useState<PickedLocation | null>(null);
  const [savingLocation, setSavingLocation] = useState(false);

  const filtered = useMemo(
    () =>
      spots.filter(
        (s) =>
          (s.status === 'active' || s.status === 'approved') &&
          (catFilter === 'Todas' || s.category === catFilter) &&
          (barrioFilter === 'Todos' || s.barrio === barrioFilter)
      ),
    [spots, catFilter, barrioFilter]
  );

  const resetFormFields = () => {
    setName('');
    setSpotLocation(null);
    setPhoto('');
    setBadge('');
    setDescription('');
    setSchedule('');
    setConditions('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      const businessDisplayName = (
        userProfile?.businessName ||
        userProfile?.name ||
        user.displayName ||
        name
      ).trim();
      const createdOrUpdatedId = await createSpot({
        existingDraftId: isBusinessUser ? pendingDraftId || undefined : undefined,
        name,
        category,
        barrio,
        locationName: spotLocation?.locationName,
        lat: spotLocation?.lat,
        lng: spotLocation?.lng,
        photo,
        price,
        badge: badge.trim() || (isBusinessUser ? 'Oferta UCA' : 'Recomendado'),
        description,
        userId: user.uid,
        author: isBusinessUser
          ? businessDisplayName
          : userProfile?.name || user.displayName || 'Estudiante UCA',
        authorFaculty: isBusinessUser ? undefined : userProfile?.faculty,
        authorRole: isBusinessUser ? 'business' : userProfile?.role || 'student',
        ...(isBusinessUser
          ? {
              businessName: businessDisplayName,
              businessEmail: businessEmail.trim() || userProfile?.businessEmail || user.email || '',
              businessPhone: businessPhone.trim() || userProfile?.businessPhone || '',
              schedule: schedule.trim(),
              conditions: conditions.trim(),
            }
          : {}),
      });

      if (isBusinessUser) {
        // Keep form state & photo untouched while Google Pay is in progress!
        setPendingDraftId(createdOrUpdatedId);
        setCheckoutTarget({
          id: createdOrUpdatedId,
          title: name.trim() || 'Local en Guía Estudiantil',
        });
      } else {
        setModalOpen(false);
        resetFormFields();
        onNotify('Sitio añadido a la guía de Algeciras');
      }
    } catch {
      onNotify(
        isBusinessUser
          ? 'No se pudo preparar el local para el pago. Tus datos siguen guardados.'
          : 'Error al publicar recomendación',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const openEditLocationModal = (spot: LocalSpot) => {
    setEditingLocationSpot(spot);
    if (isValidCoordinates(spot.lat, spot.lng)) {
      setEditLocationValue({
        locationName: spot.locationName || spot.barrio,
        lat: spot.lat as number,
        lng: spot.lng as number,
      });
    } else {
      setEditLocationValue(null);
    }
  };

  const handleSaveEditedLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLocationSpot) return;
    setSavingLocation(true);
    try {
      await updateSpotLocation(editingLocationSpot.id, editLocationValue);
      setEditingLocationSpot(null);
      onNotify(
        editLocationValue
          ? 'Ubicación del sitio actualizada'
          : 'Ubicación eliminada del sitio',
        'success'
      );
    } catch {
      onNotify('No se pudo actualizar la ubicación', 'error');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleFocusCard = (spotId: string) => {
    setHighlightedId(spotId);
    const el = document.getElementById(`spot-card-${spotId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === spotId ? null : curr));
    }, 2400);
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'guia') return;
    const target = spots.find((s) => s.id === focusTarget.id);
    if (target) {
      setCatFilter('Todas');
      setBarrioFilter('Todos');
      setDetailSpot(target);
      window.setTimeout(() => handleFocusCard(target.id), 90);
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, spots, onConsumeFocusTarget]);

  return (
    <section aria-label="Guía estudiantil y bares en Algeciras">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Sitios clave en Algeciras · Recomendado por estudiantes
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Guía Estudiantil y Bares
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Dónde comer barato entre clases, cafeterías con enchufes, copisterías y ocio.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) {
              onNotify('Inicia sesión para recomendar un sitio', 'info');
              onRequireAuth();
              return;
            }
            if (userProfile?.isBanned) {
              onNotify('Tu cuenta está suspendida', 'error');
              return;
            }
            setPendingDraftId(null);
            setSpotLocation(null);
            if (isBusinessUser) {
              setBusinessEmail(userProfile?.businessEmail || user.email || '');
              setBusinessPhone(userProfile?.businessPhone || '');
            }
            setModalOpen(true);
          }}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isBusinessUser ? 'Publicar mi local' : 'Recomendar sitio'}</span>
        </button>
      </div>

      {isBusinessUser && mySubmissions.length > 0 && (
        <div className="mb-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#2563EB]" />
              <span>Tus locales en Guía Estudiantil ({mySubmissions.length})</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {mySubmissions.map((sub) => {
              const isUnpaid = sub.status === 'pendiente_pago';
              const isPublished = sub.status === 'approved' || sub.status === 'active';
              return (
                <div
                  key={sub.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{sub.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {sub.category} · {sub.barrio} · {sub.price}
                      {typeof sub.paidAmountEur === 'number'
                        ? ` · Pagado ${formatEur(sub.paidAmountEur)}`
                        : ''}
                    </p>
                    {sub.status === 'rejected' && sub.rejectionReason && (
                      <p className="text-xs text-rose-600 mt-1">
                        Motivo: {sub.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        isPublished
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : sub.status === 'rejected'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {isPublished
                        ? 'Publicado'
                        : isUnpaid
                        ? 'Pendiente de pago'
                        : sub.status === 'rejected'
                        ? 'Rechazado'
                        : 'Pendiente de revisión'}
                    </span>
                    {isUnpaid && (
                      <button
                        type="button"
                        onClick={() =>
                          setCheckoutTarget({
                            id: sub.id,
                            title: sub.name,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3 h-3" />
                        <span>Pagar {formatEur(guiaFeeEur)}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <GuiaRouteBanner showMap={showMap} onToggleMap={() => setShowMap((prev) => !prev)} />

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(['Todas', ...SPOT_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`shrink-0 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                catFilter === cat
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
          <select
            value={barrioFilter}
            onChange={(e) => setBarrioFilter(e.target.value)}
            className="flex-1 md:flex-initial min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shrink-0 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="Todos">Todas las zonas</option>
            {BARRIOS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          {GOOGLE_MAPS_API_KEY && (
            <button
              type="button"
              onClick={() => setShowMap((prev) => !prev)}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showMap
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{showMap ? 'Ocultar mapa' : 'Ver mapa'}</span>
            </button>
          )}
        </div>
      </div>

      {showMap && GOOGLE_MAPS_API_KEY && <SpotsMap spots={filtered} onFocusCard={handleFocusCard} />}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <MapPin className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-900">Todavía no hay sitios en esta zona</h3>
          <p className="text-sm text-slate-500 mt-1">
            Prueba otra categoría o añade el primer lugar recomendado del campus.
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {filtered.map((spot) => {
          const canDelete = Boolean(
            user && !spot.isSeedPreview && (spot.userId === user.uid || isModerator)
          );
          const canEditLocation = Boolean(
            user && !spot.isSeedPreview && spot.userId === user.uid
          );
          const hasCoords = isValidCoordinates(spot.lat, spot.lng);

          return (
            <article
              id={`spot-card-${spot.id}`}
              key={spot.id}
              className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                highlightedId === spot.id
                  ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30 shadow-lg'
                  : 'border-slate-200'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-emerald-600">{spot.badge}</span>
                    {spot.authorRole === 'business' && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-[#2563EB] text-[10px] font-bold">
                        Local verificado
                      </span>
                    )}
                  </div>
                  <span className="text-slate-700 font-mono">{spot.price}</span>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setDetailSpot(spot)}
                    className="text-left group cursor-pointer"
                  >
                    <h2 className="font-display font-bold text-lg text-slate-900 group-hover:text-[#2563EB] leading-snug transition-colors">
                      {spot.name}
                    </h2>
                  </button>
                  <p className="text-xs font-medium text-[#2563EB] mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {spot.category} · {spot.barrio}
                    </span>
                  </p>
                </div>

                {spot.locationName && (
                  <p className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1 max-w-full">
                    <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span className="truncate">{spot.locationName}</span>
                  </p>
                )}

                {spot.photo && (
                  <img
                    src={spot.photo}
                    alt={spot.name}
                    className="w-full h-36 object-cover rounded-xl border border-slate-100"
                  />
                )}

                <p className="text-sm text-slate-600 leading-relaxed">{spot.description}</p>

                {(spot.schedule || spot.conditions) && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs text-slate-600 space-y-1">
                    {spot.schedule && (
                      <p className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                        <span>{spot.schedule}</span>
                      </p>
                    )}
                    {spot.conditions && (
                      <p className="text-slate-500">{spot.conditions}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate">
                    {spot.authorRole === 'business'
                      ? spot.businessName || spot.author
                      : `Por ${spot.author}`}
                  </span>
                  {spot.authorRole !== 'business' && (
                    <FacultyBadge faculty={spot.authorFaculty} compact />
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {canEditLocation && (
                    <button
                      type="button"
                      onClick={() => openEditLocationModal(spot)}
                      className="text-[11px] font-semibold text-[#2563EB] hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      {hasCoords ? 'Editar ubicación' : 'Añadir ubicación'}
                    </button>
                  )}
                  {user && !spot.isSeedPreview && (
                    <button
                      type="button"
                      onClick={() => onReport('spots', spot.id, spot.name)}
                      className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                    >
                      <Flag className="w-3 h-3" /> Reportar
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteContentItem('spots', spot.id);
                        onNotify('Sitio eliminado', 'info');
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
      )}

      {/* Add Spot Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!checkoutTarget) {
            setModalOpen(false);
            setPendingDraftId(null);
          }
        }}
        title={
          isBusinessUser
            ? 'Publicar local en Guía Estudiantil (Empresario)'
            : 'Recomendar sitio en Algeciras'
        }
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3">
          {isBusinessUser && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-800 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[#2563EB]">Tarifa de publicación en Guía Estudiantil</p>
                <p className="text-slate-600 mt-0.5">
                  Pago único mediante Google Pay / Google Wallet tras completar este formulario.
                </p>
              </div>
              <span className="shrink-0 font-display text-base font-extrabold text-slate-900 tabular-nums">
                {formatEur(guiaFeeEur)}
              </span>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nombre del local o sitio
            </label>
            <input
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Cafetería La Marina"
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
                onChange={(e) => setCategory(e.target.value as SpotCategory)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {SPOT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Zona / Barrio
              </label>
              <select
                value={barrio}
                onChange={(e) => setBarrio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {BARRIOS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <LocationPickerMap
            value={spotLocation}
            onChange={setSpotLocation}
            onNotify={onNotify}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Rango de precios
              </label>
              <select
                value={price}
                onChange={(e) => setPrice(e.target.value as '€' | '€€' | '€€€')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="€">€ (Muy económico)</option>
                <option value="€€">€€ (Precio medio)</option>
                <option value="€€€">€€€ (Especial)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Etiqueta destacada
              </label>
              <input
                required
                minLength={2}
                maxLength={60}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder={isBusinessUser ? 'Ej. 10% dto. UCA' : 'Ej. Tapa gratis'}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {isBusinessUser && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Horario de apertura
                  </label>
                  <input
                    maxLength={200}
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    placeholder="Ej. L-V 08:30-21:00"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Condiciones / Promo UCA
                  </label>
                  <input
                    maxLength={400}
                    value={conditions}
                    onChange={(e) => setConditions(e.target.value)}
                    placeholder="Ej. Enseñando carnet universitario"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Correo de contacto
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                    placeholder="contacto@negocio.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="tel"
                    required
                    minLength={6}
                    maxLength={24}
                    value={businessPhone}
                    onChange={(e) => setBusinessPhone(e.target.value)}
                    placeholder="600 123 456"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          <PhotoPicker
            value={photo}
            onChange={setPhoto}
            facingMode="environment"
            shape="wide"
            label="Fotografía del lugar (opcional · galería o cámara)"
            onNotify={onNotify}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isBusinessUser ? 'Descripción del local y servicios' : '¿Por qué lo recomiendas?'}
            </label>
            <textarea
              required
              minLength={5}
              maxLength={600}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Buen café, precios baratos, enchufes..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isBusinessUser && <Wallet className="w-4 h-4" />}
            <span>
              {busy
                ? isBusinessUser
                  ? 'Preparando pago...'
                  : 'Publicando...'
                : isBusinessUser
                ? guiaFeeEur > 0
                  ? `Continuar al pago (${formatEur(guiaFeeEur)})`
                  : 'Publicar gratis (0,00 €)'
                : 'Publicar recomendación'}
            </span>
          </button>
        </form>
      </Modal>

      {/* Edit Spot Location Modal */}
      <Modal
        isOpen={Boolean(editingLocationSpot)}
        onClose={() => setEditingLocationSpot(null)}
        maxWidthClass="max-w-md"
        title="Ubicación del sitio"
      >
        <form onSubmit={handleSaveEditedLocation} className="p-4 sm:p-5 space-y-4">
          <p className="text-xs text-slate-600">
            Añade o ajusta la dirección exacta de{' '}
            <strong>{editingLocationSpot?.name}</strong> para que aparezca en el mapa de la guía.
          </p>
          <LocationPickerMap
            value={editLocationValue}
            onChange={setEditLocationValue}
            onNotify={onNotify}
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingLocationSpot(null)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingLocation}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {savingLocation ? 'Guardando...' : 'Guardar ubicación'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Spot Detail Modal (Deep-Link / Click View) */}
      <Modal
        isOpen={Boolean(detailSpot)}
        onClose={() => setDetailSpot(null)}
        title={detailSpot?.name || 'Detalle del sitio'}
        maxWidthClass="max-w-lg"
      >
        {detailSpot && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  {detailSpot.badge}
                </span>
                {detailSpot.authorRole === 'business' && (
                  <span className="px-2.5 py-1 rounded-md bg-blue-500/12 text-[#2563EB] font-bold">
                    Local verificado
                  </span>
                )}
              </div>
              <span className="font-mono text-sm font-bold text-slate-800">{detailSpot.price}</span>
            </div>

            {detailSpot.photo && (
              <img
                src={detailSpot.photo}
                alt={detailSpot.name}
                className="w-full h-48 object-cover rounded-xl border border-slate-200"
              />
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {detailSpot.category} · {detailSpot.barrio}
                </span>
              </p>
              {detailSpot.locationName && (
                <p className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                  Dirección: {detailSpot.locationName}
                </p>
              )}
              {(detailSpot.schedule || detailSpot.conditions) && (
                <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 space-y-1">
                  {detailSpot.schedule && (
                    <p>
                      <strong>Horario:</strong> {detailSpot.schedule}
                    </p>
                  )}
                  {detailSpot.conditions && (
                    <p>
                      <strong>Condiciones:</strong> {detailSpot.conditions}
                    </p>
                  )}
                </div>
              )}
              {detailSpot.authorRole === 'business' &&
                (detailSpot.businessPhone || detailSpot.businessEmail) && (
                  <div className="text-xs text-slate-700 bg-blue-50/50 border border-blue-100 rounded-lg px-3 py-2 space-y-0.5">
                    {detailSpot.businessPhone && (
                      <p>
                        <strong>Tel / WhatsApp:</strong> {detailSpot.businessPhone}
                      </p>
                    )}
                    {detailSpot.businessEmail && (
                      <p>
                        <strong>Email:</strong> {detailSpot.businessEmail}
                      </p>
                    )}
                  </div>
                )}
              <p className="text-sm text-slate-700 leading-relaxed pt-1">{detailSpot.description}</p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  {detailSpot.authorRole === 'business' ? 'Publicado por ' : 'Recomendado por '}
                  <strong className="text-slate-800">
                    {detailSpot.authorRole === 'business'
                      ? detailSpot.businessName || detailSpot.author
                      : detailSpot.author}
                  </strong>
                </span>
                {detailSpot.authorRole !== 'business' && (
                  <FacultyBadge faculty={detailSpot.authorFaculty} compact />
                )}
              </div>

              <div className="flex items-center gap-2">
                {user && !detailSpot.isSeedPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailSpot;
                      setDetailSpot(null);
                      onReport('spots', target.id, target.name);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Reportar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailSpot(null)}
                  className="px-4 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <GooglePayCheckoutModal
        isOpen={Boolean(checkoutTarget)}
        section="guia"
        listingId={checkoutTarget?.id || ''}
        listingTitle={checkoutTarget?.title || ''}
        amountEur={guiaFeeEur}
        onClose={() => setCheckoutTarget(null)}
        onSuccess={() => {
          setCheckoutTarget(null);
          setPendingDraftId(null);
          resetFormFields();
          setModalOpen(false);
        }}
        onNotify={onNotify}
      />
    </section>
  );
}

