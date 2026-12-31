import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Building2,
  Clock,
  Coffee,
  Flag,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { FacultyBadge } from './FacultyBadge';
import { formatEur, GooglePayCheckoutModal } from './GooglePayCheckoutModal';
import { GuiaRouteBanner } from './GuiaRouteBanner';
import { LocationPickerMap, type PickedLocation } from './LocationPickerMap';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { SpotsMap } from './SpotsMap';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  InputField,
  SelectField,
  TextareaField,
} from './ui';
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

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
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
  const [search, setSearch] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailSpot, setDetailSpot] = useState<LocalSpot | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const savedScrollYRef = useRef<number | null>(null);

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

  const hasActiveFilters =
    catFilter !== 'Todas' || barrioFilter !== 'Todos' || search.trim().length > 0;

  const clearFilters = () => {
    setCatFilter('Todas');
    setBarrioFilter('Todos');
    setSearch('');
  };

  const filtered = useMemo(() => {
    const q = normalizeSearch(search.trim());
    return spots.filter((s) => {
      if (s.status !== 'active' && s.status !== 'approved') return false;
      if (catFilter !== 'Todas' && s.category !== catFilter) return false;
      if (barrioFilter !== 'Todos' && s.barrio !== barrioFilter) return false;
      if (q) {
        const hay = normalizeSearch(
          `${s.name} ${s.category} ${s.barrio} ${s.badge} ${s.description} ${s.locationName || ''}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [spots, catFilter, barrioFilter, search]);

  const openDetail = (spot: LocalSpot) => {
    savedScrollYRef.current = window.scrollY;
    setDetailSpot(spot);
  };

  const closeDetail = () => {
    setDetailSpot(null);
    if (savedScrollYRef.current !== null) {
      const y = savedScrollYRef.current;
      savedScrollYRef.current = null;
      window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
    }
  };

  const resetFormFields = () => {
    setName('');
    setSpotLocation(null);
    setPhoto('');
    setBadge('');
    setDescription('');
    setSchedule('');
    setConditions('');
  };

  const handleOpenAddModal = () => {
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
        setPendingDraftId(createdOrUpdatedId);
        setCheckoutTarget({
          id: createdOrUpdatedId,
          title: name.trim() || 'Local en Guía Estudiantil',
        });
      } else {
        setModalOpen(false);
        resetFormFields();
        onNotify('Sitio añadido a la guía de Algeciras (+10 pts UniLife)');
      }
    } catch {
      onNotify(
        isBusinessUser
          ? 'No pudimos preparar el local para el pago. Tus datos siguen guardados.'
          : 'No pudimos publicar tu recomendación. Revisa los datos e inténtalo de nuevo.',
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
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
      setSearch('');
      setDetailSpot(target);
      window.setTimeout(() => handleFocusCard(target.id), 90);
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, spots, onConsumeFocusTarget]);

  return (
    <section aria-label="Guía estudiantil y bares en Algeciras" className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--accent)]">
            Algeciras · Recomendado por estudiantes
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Guía Estudiantil y Bares
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Bares y tapas baratas, cafeterías con enchufes, copisterías y ocio nocturno.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-5 h-5" aria-hidden="true" />}
          onClick={handleOpenAddModal}
          className="w-full sm:w-auto shrink-0"
        >
          {isBusinessUser ? 'Publicar mi local' : 'Recomendar sitio'}
        </Button>
      </div>

      {/* Business Own Submissions Status */}
      {isBusinessUser && mySubmissions.length > 0 && (
        <Card padding="md" className="space-y-3">
          <h2 className="font-display font-extrabold text-base text-[var(--text-primary)] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
            <span>Tus locales en Guía Estudiantil ({mySubmissions.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mySubmissions.map((sub) => {
              const isUnpaid = sub.status === 'pendiente_pago';
              const isPublished = sub.status === 'approved' || sub.status === 'active';
              return (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {sub.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {sub.category} · {sub.barrio} · {sub.price}
                      {typeof sub.paidAmountEur === 'number'
                        ? ` · Pagado ${formatEur(sub.paidAmountEur)}`
                        : ''}
                    </p>
                    {sub.status === 'rejected' && sub.rejectionReason && (
                      <p className="text-xs font-semibold text-[var(--color-error)] mt-1">
                        Motivo: {sub.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-[999px] text-xs font-bold ${
                        isPublished
                          ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                          : sub.status === 'rejected'
                          ? 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {isPublished
                        ? 'Publicado'
                        : isUnpaid
                        ? 'Pendiente de pago'
                        : sub.status === 'rejected'
                        ? 'Rechazado'
                        : 'En revisión'}
                    </span>
                    {isUnpaid && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Wallet className="w-4 h-4" aria-hidden="true" />}
                        onClick={() =>
                          setCheckoutTarget({
                            id: sub.id,
                            title: sub.name,
                          })
                        }
                      >
                        Pagar {formatEur(guiaFeeEur)}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <GuiaRouteBanner showMap={showMap} onToggleMap={() => setShowMap((prev) => !prev)} />

      {/* Always-visible Search + Category Chips + Zone Select */}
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
              placeholder="Buscar bar, cafetería, zona u oferta..."
              aria-label="Buscar locales y bares"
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

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Filtrar por zona"
              value={barrioFilter}
              onChange={(e) => setBarrioFilter(e.target.value)}
              className="flex-1 md:flex-initial min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="Todos">Todas las zonas</option>
              {BARRIOS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            {GOOGLE_MAPS_API_KEY && (
              <Button
                variant={showMap ? 'primary' : 'secondary'}
                size="md"
                leftIcon={<MapIcon className="w-4 h-4" aria-hidden="true" />}
                onClick={() => setShowMap((prev) => !prev)}
              >
                {showMap ? 'Ocultar mapa' : 'Mapa'}
              </Button>
            )}
          </div>
        </div>

        <div
          role="group"
          aria-label="Categorías de guía"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(['Todas', ...SPOT_CATEGORIES] as const).map((cat) => (
            <Chip
              key={cat}
              size="sm"
              active={catFilter === cat}
              onClick={() => setCatFilter(cat)}
            >
              {cat}
            </Chip>
          ))}
        </div>
      </Card>

      {showMap && GOOGLE_MAPS_API_KEY && <SpotsMap spots={filtered} onFocusCard={handleFocusCard} />}

      {/* Spots Grid or Empty State */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-6 h-6" />}
          title={
            hasActiveFilters
              ? 'No encontramos locales con esos filtros'
              : 'Todavía no hay sitios recomendados aquí'
          }
          description={
            hasActiveFilters
              ? 'Limpia los filtros para ver todos los bares, cafeterías y servicios de Algeciras.'
              : 'Aquí aparecerán los bares, cafeterías con enchufes y ofertas locales para estudiantes UCA.'
          }
          actionLabel={
            hasActiveFilters
              ? 'Limpiar filtros'
              : isBusinessUser
              ? 'Publicar mi local'
              : 'Recomendar el primer sitio'
          }
          onAction={hasActiveFilters ? clearFilters : handleOpenAddModal}
          secondaryLabel={hasActiveFilters ? (isBusinessUser ? 'Publicar local' : 'Recomendar sitio') : undefined}
          onSecondaryAction={hasActiveFilters ? handleOpenAddModal : undefined}
        />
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
              <Card
                as="article"
                id={`spot-card-${spot.id}`}
                key={spot.id}
                padding="none"
                highlighted={highlightedId === spot.id}
                className="overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* 4:3 Protagonist Photo with reserved aspect ratio (zero CLS) */}
                  <button
                    type="button"
                    onClick={() => openDetail(spot)}
                    aria-label={`Ver ficha de ${spot.name}`}
                    className="relative block w-full aspect-[4/3] bg-[var(--bg-subtle)] overflow-hidden cursor-pointer group"
                  >
                    {spot.photo ? (
                      <img
                        src={spot.photo}
                        alt={spot.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-250 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[var(--accent)] bg-[var(--accent-soft)]">
                        <Coffee className="w-10 h-10 opacity-75" aria-hidden="true" />
                        <span className="text-xs font-bold">{spot.category}</span>
                      </div>
                    )}

                    {/* Offer Chip over photo */}
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-[999px] bg-[var(--bg-card)]/95 text-[var(--color-success)] text-xs font-extrabold shadow-[var(--shadow-card)] max-w-[72%] truncate">
                      <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{spot.badge}</span>
                    </span>

                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-[999px] bg-slate-950/80 text-white font-mono text-xs font-bold">
                      {spot.price}
                    </span>
                  </button>

                  {/* Card Body */}
                  <div className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className="text-[var(--accent)] truncate">{spot.category}</span>
                      {spot.authorRole === 'business' && (
                        <span className="px-2 py-0.5 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold shrink-0">
                          Verificado
                        </span>
                      )}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => openDetail(spot)}
                        className="text-left group cursor-pointer w-full"
                      >
                        <h2 className="font-display font-extrabold text-lg sm:text-xl text-[var(--text-primary)] group-hover:text-[var(--accent)] leading-snug transition-colors">
                          {spot.name}
                        </h2>
                      </button>
                      <p className="text-xs font-semibold text-[var(--text-secondary)] mt-1 inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                        <span>{spot.barrio}</span>
                        {spot.locationName ? (
                          <span className="truncate">· {spot.locationName}</span>
                        ) : null}
                      </p>
                    </div>

                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                      {spot.description}
                    </p>

                    {spot.schedule && (
                      <p className="text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                        <span className="truncate">{spot.schedule}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    onClick={() => openDetail(spot)}
                  >
                    Ver ficha, horario y ofertas
                  </Button>

                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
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
                    <div className="flex items-center gap-1 shrink-0">
                      {canEditLocation && (
                        <button
                          type="button"
                          onClick={() => openEditLocationModal(spot)}
                          aria-label={hasCoords ? 'Editar ubicación' : 'Añadir ubicación'}
                          className="min-h-[36px] px-2 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mapa</span>
                        </button>
                      )}
                      {user && !spot.isSeedPreview && (
                        <button
                          type="button"
                          onClick={() => onReport('spots', spot.id, spot.name)}
                          aria-label={`Reportar ${spot.name}`}
                          className="min-h-[36px] px-2 rounded-[8px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--color-error)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteContentItem('spots', spot.id);
                            onNotify('Sitio eliminado', 'info');
                          }}
                          aria-label={`Eliminar ${spot.name}`}
                          className="min-h-[36px] px-2 rounded-[8px] text-xs font-bold text-[var(--color-error)] hover:bg-[var(--color-error-soft)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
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
            ? 'Publicar local en Guía Estudiantil'
            : 'Recomendar sitio en Algeciras'
        }
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5">
          {isBusinessUser && (
            <div className="p-3.5 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[var(--accent)]">
                  Tarifa de publicación en Guía Estudiantil
                </p>
                <p className="text-[var(--text-secondary)] mt-0.5">
                  Pago único seguro tras completar este formulario.
                </p>
              </div>
              <span className="shrink-0 font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums">
                {formatEur(guiaFeeEur)}
              </span>
            </div>
          )}

          <InputField
            label="Nombre del local o sitio"
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Cafetería La Marina"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Categoría"
              value={category}
              onChange={(e) => setCategory(e.target.value as SpotCategory)}
            >
              {SPOT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>

            <SelectField
              label="Zona / Barrio"
              value={barrio}
              onChange={(e) => setBarrio(e.target.value)}
            >
              {BARRIOS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </SelectField>
          </div>

          <LocationPickerMap
            value={spotLocation}
            onChange={setSpotLocation}
            onNotify={onNotify}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Rango de precios"
              value={price}
              onChange={(e) => setPrice(e.target.value as '€' | '€€' | '€€€')}
            >
              <option value="€">€ (Muy económico)</option>
              <option value="€€">€€ (Precio medio)</option>
              <option value="€€€">€€€ (Especial)</option>
            </SelectField>

            <InputField
              label="Oferta o etiqueta destacada"
              required
              minLength={2}
              maxLength={60}
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder={isBusinessUser ? 'Ej. 10% dto. UCA' : 'Ej. Tapa gratis'}
            />
          </div>

          {isBusinessUser && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InputField
                  label="Horario de apertura"
                  maxLength={200}
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value)}
                  placeholder="Ej. L-V 08:30-21:00"
                />
                <InputField
                  label="Condiciones / Promo UCA"
                  maxLength={400}
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  placeholder="Ej. Enseñando carnet universitario"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InputField
                  label="Correo de contacto"
                  type="email"
                  required
                  maxLength={160}
                  value={businessEmail}
                  onChange={(e) => setBusinessEmail(e.target.value)}
                  placeholder="contacto@negocio.com"
                />
                <InputField
                  label="Teléfono / WhatsApp"
                  type="tel"
                  required
                  minLength={6}
                  maxLength={24}
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  placeholder="600 123 456"
                />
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

          <TextareaField
            label={
              isBusinessUser ? 'Descripción del local y servicios' : '¿Por qué lo recomiendas?'
            }
            required
            minLength={5}
            maxLength={600}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Buen café, precios baratos, enchufes..."
          />

          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={busy}
            loadingLabel={isBusinessUser ? 'Preparando pago...' : 'Publicando...'}
            leftIcon={isBusinessUser ? <Wallet className="w-5 h-5" aria-hidden="true" /> : undefined}
          >
            {isBusinessUser
              ? guiaFeeEur > 0
                ? `Continuar al pago (${formatEur(guiaFeeEur)})`
                : 'Publicar gratis (0,00 €)'
              : 'Publicar recomendación'}
          </Button>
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
          <p className="text-sm text-[var(--text-secondary)]">
            Añade o ajusta la dirección exacta de{' '}
            <strong className="text-[var(--text-primary)]">{editingLocationSpot?.name}</strong> para
            que aparezca en el mapa de la guía.
          </p>
          <LocationPickerMap
            value={editLocationValue}
            onChange={setEditLocationValue}
            onNotify={onNotify}
          />
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setEditingLocationSpot(null)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={savingLocation}
              loadingLabel="Guardando..."
            >
              Guardar ubicación
            </Button>
          </div>
        </form>
      </Modal>

      {/* Spot Detail Modal (Ficha completa con horario, ubicación, ofertas y puntos) */}
      <Modal
        isOpen={Boolean(detailSpot)}
        onClose={closeDetail}
        title={detailSpot?.name || 'Ficha del sitio'}
        maxWidthClass="max-w-lg"
      >
        {detailSpot && (
          <div className="p-4 sm:p-5 space-y-4">
            {/* 4:3 Photo */}
            {detailSpot.photo && (
              <div className="aspect-[4/3] w-full rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <img
                  src={detailSpot.photo}
                  alt={detailSpot.name}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Offer & Price Chips */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] text-xs font-extrabold">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{detailSpot.badge}</span>
                </span>
                {detailSpot.authorRole === 'business' && (
                  <span className="px-3 py-1 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold">
                    Local verificado
                  </span>
                )}
              </div>
              <span className="font-mono text-sm font-extrabold text-[var(--text-primary)] px-2.5 py-1 rounded-[999px] bg-[var(--bg-subtle)]">
                {detailSpot.price}
              </span>
            </div>

            {/* Structured info blocks: Ubicación, Horario, Ofertas, Puntos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3 space-y-1">
                <p className="text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  <span>Ubicación</span>
                </p>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {detailSpot.barrio}
                </p>
                {detailSpot.locationName && (
                  <p className="text-xs text-[var(--text-secondary)]">{detailSpot.locationName}</p>
                )}
              </div>

              <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3 space-y-1">
                <p className="text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  <span>Horario</span>
                </p>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {detailSpot.schedule || 'Consultar en el local'}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{detailSpot.category}</p>
              </div>
            </div>

            {detailSpot.conditions && (
              <div className="rounded-[12px] bg-[var(--color-success-soft)] border border-[var(--color-success-border)] p-3.5 space-y-1">
                <p className="text-xs font-bold text-[var(--color-success)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Oferta y condiciones</span>
                </p>
                <p className="text-sm text-[var(--text-primary)]">{detailSpot.conditions}</p>
              </div>
            )}

            <div className="rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-border)] p-3 flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
              <Award className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>
                Los puntos por entradas confirmadas en eventos y fiestas se acreditan automáticamente en tu ranking UniLife.
              </span>
            </div>

            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              {detailSpot.description}
            </p>

            {detailSpot.authorRole === 'business' &&
              (detailSpot.businessPhone || detailSpot.businessEmail) && (
                <div className="rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-primary)] space-y-1">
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

            <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span>
                  {detailSpot.authorRole === 'business' ? 'Publicado por ' : 'Recomendado por '}
                  <strong className="text-[var(--text-primary)]">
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
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Flag className="w-4 h-4" aria-hidden="true" />}
                    onClick={() => {
                      const target = detailSpot;
                      closeDetail();
                      onReport('spots', target.id, target.name);
                    }}
                  >
                    Reportar
                  </Button>
                )}
                <Button variant="primary" size="sm" onClick={closeDetail}>
                  Cerrar
                </Button>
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
