import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Flag, Map as MapIcon, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { FacultyBadge } from './FacultyBadge';
import { GuiaRouteBanner } from './GuiaRouteBanner';
import { LocationPickerMap, type PickedLocation } from './LocationPickerMap';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { SpotsMap } from './SpotsMap';
import { BARRIOS, SPOT_CATEGORIES } from '../data/campusData';
import { isValidCoordinates } from '../lib/maps';
import { createSpot, deleteContentItem, updateSpotLocation } from '../services/firestoreService';
import type {
  DeepLinkFocusTarget,
  LocalSpot,
  ReportTargetCollection,
  SpotCategory,
  UserProfile,
} from '../types/unilife';

interface GuiaSectionProps {
  spots: LocalSpot[];
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function GuiaSection({
  spots,
  user,
  userProfile,
  isModerator,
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
  const [busy, setBusy] = useState(false);

  const [editingLocationSpot, setEditingLocationSpot] = useState<LocalSpot | null>(null);
  const [editLocationValue, setEditLocationValue] = useState<PickedLocation | null>(null);
  const [savingLocation, setSavingLocation] = useState(false);

  const filtered = useMemo(
    () =>
      spots.filter(
        (s) =>
          s.status === 'active' &&
          (catFilter === 'Todas' || s.category === catFilter) &&
          (barrioFilter === 'Todos' || s.barrio === barrioFilter)
      ),
    [spots, catFilter, barrioFilter]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      await createSpot({
        name,
        category,
        barrio,
        locationName: spotLocation?.locationName,
        lat: spotLocation?.lat,
        lng: spotLocation?.lng,
        photo,
        price,
        badge,
        description,
        userId: user.uid,
        author: userProfile?.name || user.displayName || 'Estudiante UCA',
        authorFaculty: userProfile?.faculty,
      });
      setModalOpen(false);
      setName('');
      setSpotLocation(null);
      setPhoto('');
      setBadge('');
      setDescription('');
      onNotify('Sitio añadido a la guía de Algeciras');
    } catch {
      onNotify('Error al publicar recomendación', 'error');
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
            setSpotLocation(null);
            setModalOpen(true);
          }}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Recomendar sitio</span>
        </button>
      </div>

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
        </div>
      </div>

      {showMap && <SpotsMap spots={filtered} onFocusCard={handleFocusCard} />}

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
                  <span className="text-emerald-600">{spot.badge}</span>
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
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate">Por {spot.author}</span>
                  <FacultyBadge faculty={spot.authorFaculty} compact />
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

      {/* Add Spot Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Recomendar sitio en Algeciras"
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3">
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
                placeholder="Ej. Tapa gratis"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>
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
              ¿Por qué lo recomiendas?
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
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold"
          >
            {busy ? 'Publicando...' : 'Publicar recomendación'}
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
              <span className="px-2.5 py-1 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                {detailSpot.badge}
              </span>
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
              <p className="text-sm text-slate-700 leading-relaxed pt-1">{detailSpot.description}</p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Recomendado por <strong className="text-slate-800">{detailSpot.author}</strong></span>
                <FacultyBadge faculty={detailSpot.authorFaculty} compact />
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
    </section>
  );
}

