import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  BedDouble,
  Building2,
  ChevronDown,
  Clock,
  Compass,
  Flag,
  Heart,
  Home,
  Lock,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Button, Chip, EmptyState } from './ui';
import { buildAbsoluteItemUrl } from '../lib/routing';
import { FacultyBadge } from './FacultyBadge';
import { formatEur, GooglePayCheckoutModal } from './GooglePayCheckoutModal';
import {
  HousingPerimeterMap,
  type PerimeterSearchCenter,
} from './HousingPerimeterMap';
import { LocationPickerMap, type PickedLocation } from './LocationPickerMap';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';
import {
  BARRIOS,
  computeCompatibility,
  HABITS_OPTIONS,
  HOUSING_ZONE_FILTERS,
} from '../data/campusData';
import {
  computeDistanceMeters,
  formatDistance,
  GOOGLE_MAPS_API_KEY,
  isValidCoordinates,
  PERIMETER_OPTIONS_KM,
  requestCurrentBrowserCoordinates,
} from '../lib/maps';
import {
  createHousingListing,
  DEFAULT_PUBLICATION_FEES,
  deleteContentItem,
  getHousingContact,
  updateHousingLocation,
} from '../services/firestoreService';
import type {
  DeepLinkFocusTarget,
  HousingContact,
  HousingListing,
  PublicationFeesConfig,
  ReportTargetCollection,
  UserPrivateInfo,
  UserProfile,
} from '../types/unilife';

interface PisosSectionProps {
  listings: HousingListing[];
  mySubmissions?: HousingListing[];
  user: User | null;
  userProfile: UserProfile | null;
  userPrivate: UserPrivateInfo | null;
  isModerator: boolean;
  isBusinessUser?: boolean;
  publicationFees?: PublicationFeesConfig;
  favorites: string[];
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onToggleFavorite: (itemKey: string) => void;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PisosSection({
  listings,
  mySubmissions = [],
  user,
  userProfile,
  userPrivate,
  isModerator,
  isBusinessUser = false,
  publicationFees = DEFAULT_PUBLICATION_FEES,
  favorites,
  focusTarget,
  onConsumeFocusTarget,
  onToggleFavorite,
  onRequireAuth,
  onReport,
  onNotify,
}: PisosSectionProps) {
  const geometryLib = useMapsLibrary('geometry');

  const [subTab, setSubTab] = useState<'seeking' | 'offering'>('seeking');
  const [searchQuery, setSearchQuery] = useState('');
  const [barrio, setBarrio] = useState('Todos');
  const [maxBudget, setMaxBudget] = useState(450);
  const [ritmo, setRitmo] = useState('Todos');
  const [ambiente, setAmbiente] = useState('Todos');
  const [orden, setOrden] = useState('Todos');
  const [otrosFilter, setOtrosFilter] = useState<string[]>([]);
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'compat' | 'budget-asc' | 'distance' | 'recent'>('compat');

  // Location & perimeter search state
  const [searchLocationInput, setSearchLocationInput] = useState('');
  const [searchCenter, setSearchCenter] = useState<PerimeterSearchCenter | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(2);
  const [showMap, setShowMap] = useState(false);
  const [locatingSearch, setLocatingSearch] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeAdvancedFiltersCount =
    (barrio !== 'Todos' ? 1 : 0) +
    (maxBudget < 450 ? 1 : 0) +
    (ritmo !== 'Todos' ? 1 : 0) +
    (ambiente !== 'Todos' ? 1 : 0) +
    (orden !== 'Todos' ? 1 : 0) +
    otrosFilter.length +
    selectedZones.length;

  const [revealedContacts, setRevealedContacts] = useState<Record<string, HousingContact | null>>({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [detailListing, setDetailListing] = useState<HousingListing | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const savedScrollYRef = React.useRef<number | null>(null);

  const openDetailListing = (listing: HousingListing) => {
    savedScrollYRef.current = window.scrollY;
    setDetailListing(listing);
  };

  const closeDetailListing = () => {
    setDetailListing(null);
    if (savedScrollYRef.current !== null) {
      const y = savedScrollYRef.current;
      savedScrollYRef.current = null;
      window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
    }
  };

  // Edit-location modal state
  const [editingLocationItem, setEditingLocationItem] = useState<HousingListing | null>(null);
  const [editLocationValue, setEditLocationValue] = useState<PickedLocation | null>(null);
  const [savingLocation, setSavingLocation] = useState(false);

  // Publish modal form state
  const [formTitle, setFormTitle] = useState('');
  const [formName, setFormName] = useState('');
  const [formAge, setFormAge] = useState(20);
  const [formFaculty, setFormFaculty] = useState('');
  const [formBudget, setFormBudget] = useState(260);
  const [formBarrio, setFormBarrio] = useState<string>(BARRIOS[0]);
  const [formZoneTags, setFormZoneTags] = useState<string[]>([]);
  const [formLocation, setFormLocation] = useState<PickedLocation | null>(null);
  const [formPhoto, setFormPhoto] = useState('');
  const [formBio, setFormBio] = useState('');
  const [formRitmo, setFormRitmo] = useState(HABITS_OPTIONS.ritmo[2]);
  const [formAmbiente, setFormAmbiente] = useState(HABITS_OPTIONS.ambiente[2]);
  const [formOrden, setFormOrden] = useState(HABITS_OPTIONS.orden[1]);
  const [formOtros, setFormOtros] = useState<string[]>(['No fumador']);
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formInstagram, setFormInstagram] = useState('');
  const [formBusinessEmail, setFormBusinessEmail] = useState('');
  const [formSchedule, setFormSchedule] = useState('');
  const [formConditions, setFormConditions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingDraftId, setPendingDraftId] = useState<string | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<{
    id: string;
    title: string;
    isDraftSaved: boolean;
  } | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<{
    loaded: boolean;
    environment: 'TEST' | 'PRODUCTION';
    stripeElementsReady: boolean;
    pisosFeeEur: number | null;
    error: string | null;
  }>({
    loaded: false,
    environment: 'TEST',
    stripeElementsReady: false,
    pisosFeeEur: null,
    error: null,
  });

  const requiresListingPayment = isBusinessUser;
  const pisosFeeEur =
    typeof paymentConfig.pisosFeeEur === 'number'
      ? paymentConfig.pisosFeeEur
      : publicationFees.precio_publicacion_pisos;
  const hasClientStripePubKey = /^pk_(test|live)_[a-zA-Z0-9]+$/.test(
    (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim()
  );
  const isStripeCheckoutReady = Boolean(
    paymentConfig.stripeElementsReady && hasClientStripePubKey
  );

  useEffect(() => {
    if (!modalOpen || !requiresListingPayment) return;
    let cancelled = false;
    fetch('/api/payments/config')
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        const text = await res.text();
        if (!contentType.includes('application/json') && /^\s*</.test(text)) {
          throw new Error('Configuración de pagos no disponible.');
        }
        return JSON.parse(text) as {
          environment?: string;
          stripeElementsReady?: boolean;
          fees?: { precio_publicacion_pisos?: number };
        };
      })
      .then((cfg) => {
        if (cancelled) return;
        const fee = cfg.fees?.precio_publicacion_pisos;
        setPaymentConfig({
          loaded: true,
          environment: cfg.environment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST',
          stripeElementsReady: Boolean(cfg.stripeElementsReady),
          pisosFeeEur:
            typeof fee === 'number' && Number.isFinite(fee) && fee >= 0
              ? Math.round(fee * 100) / 100
              : null,
          error: null,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setPaymentConfig({
          loaded: true,
          environment: 'TEST',
          stripeElementsReady: false,
          pisosFeeEur: null,
          error: 'No se pudo conectar con la pasarela de pago Stripe.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [modalOpen, requiresListingPayment]);

  const openPublishModal = () => {
    if (!user) {
      onNotify('Inicia sesión para publicar tu perfil o habitación', 'info');
      onRequireAuth();
      return;
    }
    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida y no puede publicar', 'error');
      return;
    }
    if (isBusinessUser) {
      setSubTab('offering');
    }
    setPendingDraftId(null);
    setFormTitle('');
    setFormName(
      isBusinessUser
        ? userProfile?.businessName || userProfile?.name || user.displayName || ''
        : userProfile?.name || user.displayName || ''
    );
    setFormAge(isBusinessUser ? 30 : userProfile?.age || 20);
    setFormFaculty(isBusinessUser ? 'Propietario / Inmobiliaria' : userProfile?.faculty || 'ETSIA - Ingeniería');
    setFormBudget(260);
    setFormBarrio(isBusinessUser ? BARRIOS[0] : userProfile?.barrio || BARRIOS[0]);
    setFormZoneTags([]);
    setFormLocation(null);
    setFormPhoto(!isBusinessUser && subTab === 'seeking' ? userProfile?.photo || '' : '');
    setFormBio('');
    setFormRitmo(userProfile?.habits?.ritmo || HABITS_OPTIONS.ritmo[2]);
    setFormAmbiente(userProfile?.habits?.ambiente || HABITS_OPTIONS.ambiente[2]);
    setFormOrden(userProfile?.habits?.orden || HABITS_OPTIONS.orden[1]);
    setFormOtros(userProfile?.habits?.otros || ['No fumador']);
    setFormWhatsapp(userProfile?.businessPhone || userPrivate?.whatsapp || '');
    setFormInstagram(userPrivate?.instagram || '');
    setFormBusinessEmail(userProfile?.businessEmail || user.email || '');
    setFormSchedule('');
    setFormConditions('');
    setModalOpen(true);
  };

  const openEditLocationModal = (item: HousingListing) => {
    setEditingLocationItem(item);
    if (isValidCoordinates(item.lat, item.lng)) {
      setEditLocationValue({
        locationName: item.locationName || item.barrio,
        lat: item.lat as number,
        lng: item.lng as number,
      });
    } else {
      setEditLocationValue(null);
    }
  };

  const handleSaveEditedLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLocationItem) return;
    setSavingLocation(true);
    try {
      await updateHousingLocation(editingLocationItem.id, editLocationValue);
      setEditingLocationItem(null);
      onNotify(
        editLocationValue
          ? 'Ubicación del anuncio actualizada'
          : 'Ubicación eliminada del anuncio',
        'success'
      );
    } catch {
      onNotify('No se pudo actualizar la ubicación', 'error');
    } finally {
      setSavingLocation(false);
    }
  };

  const toggleOtrosFilter = (tag: string) => {
    setOtrosFilter((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  const toggleZoneFilter = (zone: string) => {
    setSelectedZones((prev) =>
      prev.includes(zone) ? prev.filter((x) => x !== zone) : [...prev, zone]
    );
  };

  const clearLocationSearch = () => {
    setSearchLocationInput('');
    setSearchCenter(null);
    if (sortBy === 'distance') {
      setSortBy('compat');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setBarrio('Todos');
    setMaxBudget(450);
    setRitmo('Todos');
    setAmbiente('Todos');
    setOrden('Todos');
    setOtrosFilter([]);
    setSelectedZones([]);
    clearLocationSearch();
  };

  const handleSearchCurrentGps = async () => {
    setLocatingSearch(true);
    try {
      const coords = await requestCurrentBrowserCoordinates();
      const next: PerimeterSearchCenter = {
        label: 'Mi ubicación actual',
        lat: coords.lat,
        lng: coords.lng,
      };
      setSearchLocationInput(next.label);
      setSearchCenter(next);
      setShowMap(true);
      setSortBy('distance');
      onNotify(`Buscando en un radio de ${radiusKm} km alrededor de ti`, 'info');
    } catch (err) {
      setShowMap(true);
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo obtener tu ubicación. Toca un punto en el mapa o busca una calle arriba.';
      onNotify(message, 'error');
    } finally {
      setLocatingSearch(false);
    }
  };

  const { filtered, distancesById, hiddenWithoutCoordsCount } = useMemo(() => {
    const normQuery = searchQuery
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const preLocation = listings.filter((item) => {
      if (item.status !== 'active' && item.status !== 'approved') return false;
      if (item.type !== subTab) return false;
      if (normQuery) {
        const hay = `${item.title || ''} ${item.name} ${item.barrio} ${item.locationName || ''} ${item.bio} ${item.faculty} ${(item.zoneTags || []).join(' ')}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!hay.includes(normQuery)) return false;
      }
      if (barrio !== 'Todos' && item.barrio !== barrio) return false;
      if (Number(item.budget) > Number(maxBudget)) return false;
      if (ritmo !== 'Todos' && item.habits?.ritmo !== ritmo) return false;
      if (ambiente !== 'Todos' && item.habits?.ambiente !== ambiente) return false;
      if (orden !== 'Todos' && item.habits?.orden !== orden) return false;
      if (otrosFilter.length > 0) {
        const itemOtros = item.habits?.otros || [];
        if (!otrosFilter.every((t) => itemOtros.includes(t))) return false;
      }
      if (selectedZones.length > 0) {
        const hay = `${item.barrio} ${item.locationName || ''} ${item.bio} ${(item.zoneTags || []).join(' ')}`.toLowerCase();
        const matchesZone = selectedZones.every((zone) => {
          if ((item.zoneTags || []).includes(zone)) return true;
          if (zone === 'Cerca de ETSIA / Centro') {
            return hay.includes('etsia') || hay.includes('centro') || hay.includes('ontañón') || hay.includes('puyol');
          }
          if (zone === 'Zona Getares / Playa') {
            return hay.includes('getares') || hay.includes('playa') || hay.includes('rinconcillo');
          }
          if (zone === 'Cerca de Estación / Bus') {
            return hay.includes('estación') || hay.includes('estacion') || hay.includes('bus') || hay.includes('renfe');
          }
          if (zone === 'Fácil aparcamiento') {
            return hay.includes('aparc') || hay.includes('parking') || hay.includes('garaje');
          }
          return false;
        });
        if (!matchesZone) return false;
      }
      return true;
    });

    const dists: Record<string, number> = {};
    let withoutCoords = 0;

    if (searchCenter) {
      for (const item of preLocation) {
        if (isValidCoordinates(item.lat, item.lng)) {
          dists[item.id] = computeDistanceMeters(
            searchCenter,
            { lat: item.lat as number, lng: item.lng as number },
            geometryLib
          );
        } else {
          withoutCoords += 1;
        }
      }
    }

    const withinPerimeter = searchCenter
      ? preLocation.filter(
          (item) =>
            typeof dists[item.id] === 'number' &&
            dists[item.id] <= radiusKm * 1000
        )
      : preLocation;

    const sorted = [...withinPerimeter].sort((a, b) => {
      if (sortBy === 'distance' && searchCenter) {
        const da = dists[a.id] ?? Number.MAX_SAFE_INTEGER;
        const db = dists[b.id] ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      if (sortBy === 'budget-asc') return Number(a.budget) - Number(b.budget);
      if (sortBy === 'compat' && userProfile?.habits) {
        const ca = computeCompatibility(userProfile.habits, a.habits) || 0;
        const cb = computeCompatibility(userProfile.habits, b.habits) || 0;
        if (cb !== ca) return cb - ca;
      }
      if (searchCenter) {
        const da = dists[a.id] ?? Number.MAX_SAFE_INTEGER;
        const db = dists[b.id] ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      return 0;
    });

    return {
      filtered: sorted,
      distancesById: dists,
      hiddenWithoutCoordsCount: withoutCoords,
    };
  }, [
    listings,
    subTab,
    searchQuery,
    barrio,
    maxBudget,
    ritmo,
    ambiente,
    orden,
    otrosFilter,
    selectedZones,
    sortBy,
    userProfile,
    searchCenter,
    radiusKm,
    geometryLib,
  ]);

  const handleFocusCard = (housingId: string) => {
    setHighlightedId(housingId);
    const el = document.getElementById(`housing-card-${housingId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === housingId ? null : curr));
    }, 2400);
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'pisos') return;
    const target = listings.find((l) => l.id === focusTarget.id);
    if (target) {
      setSubTab(target.type);
      setBarrio('Todos');
      setMaxBudget(450);
      setRitmo('Todos');
      setAmbiente('Todos');
      setOrden('Todos');
      setOtrosFilter([]);
      setSelectedZones([]);
      setSearchLocationInput('');
      setSearchCenter(null);
      setDetailListing(target);
      window.setTimeout(() => handleFocusCard(target.id), 90);
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, listings, onConsumeFocusTarget]);

  const handleRevealContact = async (item: HousingListing) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (item.isSeedPreview) {
      setRevealedContacts((prev) => ({
        ...prev,
        [item.id]: {
          userId: item.userId,
          whatsapp: item.whatsapp || '',
          instagram: item.instagram || '',
        },
      }));
      return;
    }
    setLoadingContactId(item.id);
    try {
      const contact = await getHousingContact(item.id);
      setRevealedContacts((prev) => ({
        ...prev,
        [item.id]: contact || { userId: item.userId, whatsapp: '', instagram: '' },
      }));
    } catch {
      onNotify('No se pudieron cargar los datos de contacto', 'error');
    } finally {
      setLoadingContactId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (formBio.trim().length < 10) {
      onNotify('Escribe al menos 10 caracteres en la descripción', 'error');
      return;
    }

    const effectiveType = isBusinessUser ? 'offering' : subTab;
    const mustPayBeforePublish = isBusinessUser;
    const listingTitle = formTitle.trim() || `Piso en ${formBarrio} (${formBudget}€/mes)`;

    setSubmitting(true);
    try {
      if (mustPayBeforePublish) {
        let cfgReady = isStripeCheckoutReady;
        let cfgFee = pisosFeeEur;
        let cfgLoaded = paymentConfig.loaded;

        if (!cfgLoaded || !cfgReady) {
          try {
            const res = await fetch('/api/payments/config');
            const contentType = res.headers.get('content-type') || '';
            const text = await res.text();
            if (!contentType.includes('application/json') && /^\s*</.test(text)) {
              throw new Error('Respuesta no JSON desde /api/payments/config');
            }
            const cfg = JSON.parse(text) as {
              environment?: string;
              stripeElementsReady?: boolean;
              fees?: { precio_publicacion_pisos?: number };
            };
            const serverFee = cfg.fees?.precio_publicacion_pisos;
            cfgFee =
              typeof serverFee === 'number' && Number.isFinite(serverFee) && serverFee >= 0
                ? Math.round(serverFee * 100) / 100
                : pisosFeeEur;
            cfgReady = Boolean(cfg.stripeElementsReady && hasClientStripePubKey);
            cfgLoaded = true;
            setPaymentConfig({
              loaded: true,
              environment: cfg.environment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST',
              stripeElementsReady: Boolean(cfg.stripeElementsReady),
              pisosFeeEur: cfgFee,
              error: null,
            });
          } catch {
            setPaymentConfig({
              loaded: true,
              environment: 'TEST',
              stripeElementsReady: false,
              pisosFeeEur: null,
              error: 'No se pudo conectar con la pasarela de pago Stripe.',
            });
            onNotify(
              'La pasarela de pago Stripe no está disponible. El anuncio no se ha publicado y tus datos siguen guardados.',
              'error'
            );
            return;
          }
        }

        if (cfgFee > 0 && !cfgReady) {
          onNotify(
            'Stripe no está configurado en este entorno. Por seguridad, el anuncio no se ha publicado de forma gratuita.',
            'error'
          );
          return;
        }
      }

      if (isBusinessUser) {
        const businessDisplayName = (
          formName ||
          userProfile?.businessName ||
          userProfile?.name ||
          user.displayName ||
          'Propietario'
        ).trim();
        const createdOrUpdatedId = await createHousingListing({
          existingDraftId: pendingDraftId || undefined,
          type: 'offering',
          userId: user.uid,
          title: formTitle,
          name: businessDisplayName,
          age: 30,
          faculty: 'Propietario / Inmobiliaria',
          authorRole: 'business',
          businessName: businessDisplayName,
          businessEmail:
            formBusinessEmail.trim() || userProfile?.businessEmail || user.email || '',
          businessPhone: formWhatsapp.trim() || userProfile?.businessPhone || '',
          schedule: formSchedule.trim(),
          conditions: formConditions.trim(),
          budget: formBudget,
          barrio: formBarrio,
          zoneTags: formZoneTags,
          locationName: formLocation?.locationName,
          lat: formLocation?.lat,
          lng: formLocation?.lng,
          photo: formPhoto,
          bio: formBio,
          habits: {
            ritmo: 'Horario comercial',
            ambiente: 'Trato profesional',
            orden: 'Normal',
            otros: [],
          },
          whatsapp: formWhatsapp,
          instagram: formInstagram,
        });

        // Keep form data & photos intact until Stripe confirms payment.
        setPendingDraftId(createdOrUpdatedId);
        setCheckoutTarget({
          id: createdOrUpdatedId,
          title: listingTitle,
          isDraftSaved: true,
        });
        return;
      }

      if (effectiveType === 'offering') {
        await createHousingListing({
          type: 'offering',
          userId: user.uid,
          title: formTitle,
          name: formName,
          age: formAge,
          faculty: formFaculty,
          authorFaculty: userProfile?.faculty,
          authorRole: userProfile?.role || 'student',
          budget: formBudget,
          barrio: formBarrio,
          zoneTags: formZoneTags,
          locationName: formLocation?.locationName,
          lat: formLocation?.lat,
          lng: formLocation?.lng,
          photo: formPhoto,
          bio: formBio,
          habits: {
            ritmo: formRitmo,
            ambiente: formAmbiente,
            orden: formOrden,
            otros: formOtros,
          },
          whatsapp: formWhatsapp,
          instagram: formInstagram,
        });

        setModalOpen(false);
        onNotify('Anuncio publicado en tiempo real');
        return;
      }

      await createHousingListing({
        type: 'seeking',
        userId: user.uid,
        name: formName,
        age: formAge,
        faculty: formFaculty,
        authorFaculty: userProfile?.faculty,
        authorRole: userProfile?.role || 'student',
        budget: formBudget,
        barrio: formBarrio,
        zoneTags: formZoneTags,
        locationName: formLocation?.locationName,
        lat: formLocation?.lat,
        lng: formLocation?.lng,
        photo: formPhoto,
        bio: formBio,
        habits: {
          ritmo: formRitmo,
          ambiente: formAmbiente,
          orden: formOrden,
          otros: formOtros,
        },
        whatsapp: formWhatsapp,
        instagram: formInstagram,
      });

      setModalOpen(false);
      onNotify('Anuncio publicado en tiempo real');
    } catch {
      onNotify(
        mustPayBeforePublish
          ? 'No se pudo preparar el anuncio para el pago. Tus datos siguen guardados.'
          : 'Error al publicar el anuncio',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Pisos y compañeros en Algeciras">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Campus Bahía de Algeciras · Match de convivencia
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Pisos y Compis en Algeciras
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Encuentra compañeros universitarios con tu mismo ritmo de estudio, orden y zona.
          </p>
        </div>

        <button
          type="button"
          onClick={openPublishModal}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>
            {isBusinessUser
              ? 'Publicar piso / habitación'
              : subTab === 'seeking'
              ? 'Publicar mi perfil'
              : 'Publicar habitación'}
          </span>
        </button>
      </div>

      {isBusinessUser && mySubmissions.length > 0 && (
        <div className="mb-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2563EB]" />
            <span>Tus anuncios de Pisos ({mySubmissions.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {mySubmissions.map((sub) => {
              const isUnpaid = sub.status === 'pendiente_pago';
              const isPublished = sub.status === 'approved' || sub.status === 'active';
              const titleText = sub.title || `${sub.name} (${sub.barrio})`;
              return (
                <div
                  key={sub.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{titleText}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {sub.barrio} · {sub.budget}€/mes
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
                            title: titleText,
                            isDraftSaved: true,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3 h-3" />
                        <span>Pagar {formatEur(pisosFeeEur)}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Segmented Switch + Sort */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/70 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('seeking')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              subTab === 'seeking'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Busco habitación o compi
          </button>
          <button
            type="button"
            onClick={() => setSubTab('offering')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              subTab === 'offering'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tengo habitación libre
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-1 sm:flex-initial">
            <label htmlFor="pisos-sort" className="text-xs font-medium text-slate-500 whitespace-nowrap">
              Ordenar:
            </label>
            <select
              id="pisos-sort"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'compat' | 'budget-asc' | 'distance' | 'recent')
              }
              className="flex-1 sm:flex-initial min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {searchCenter && <option value="distance">Más cercanos</option>}
              <option value="compat">Mayor compatibilidad</option>
              <option value="budget-asc">Menor precio</option>
              <option value="recent">Más recientes</option>
            </select>
          </div>

          {GOOGLE_MAPS_API_KEY && (
            <button
              type="button"
              onClick={() => setShowMap((prev) => !prev)}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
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

      {/* Filters & Perimeter Search Bar */}
      <div className="bg-white rounded-[12px] border border-[var(--border-subtle)] p-3.5 sm:p-4 mb-5 sm:mb-6 space-y-3 sm:space-y-4">
        {/* Always-visible search bar + quick price chips */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-5 h-5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por zona, calle, facultad o descripción..."
              aria-label="Buscar pisos y compañeros"
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-11 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filtro rápido de precio"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {[
              { label: 'Hasta 250€', val: 250 },
              { label: 'Hasta 300€', val: 300 },
              { label: 'Hasta 350€', val: 350 },
              { label: 'Todos', val: 450 },
            ].map((chip) => (
              <Chip
                key={chip.val}
                size="sm"
                active={maxBudget === chip.val}
                onClick={() => setMaxBudget(chip.val)}
              >
                {chip.label}
              </Chip>
            ))}
          </div>
        </div>

        {GOOGLE_MAPS_API_KEY && (
        <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5 sm:p-3">
          <div className="flex flex-col lg:flex-row lg:items-end gap-2.5">
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Buscar por ubicación en Algeciras (cercanía)
              </label>
              <PlaceAutocompleteInput
                value={searchLocationInput}
                onInputChange={setSearchLocationInput}
                onPlaceSelect={({ label, location }) => {
                  setSearchLocationInput(label);
                  setSearchCenter({
                    label,
                    lat: location.lat,
                    lng: location.lng,
                  });
                  setShowMap(true);
                  setSortBy('distance');
                }}
                onClear={clearLocationSearch}
                placeholder="Ej. ETSIA, Plaza Alta, El Saladillo, Av. España..."
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
              <div className="w-28 sm:w-32">
                <label
                  htmlFor="pisos-radius"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Perímetro
                </label>
                <select
                  id="pisos-radius"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {PERIMETER_OPTIONS_KM.map((km) => (
                    <option key={km} value={km}>
                      {km < 1 ? `${km * 1000} m` : `${km} km`}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleSearchCurrentGps}
                disabled={locatingSearch}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Compass className="w-4 h-4 text-[#2563EB]" />
                <span>{locatingSearch ? 'Ubicando...' : 'Mi ubicación'}</span>
              </button>

              {searchCenter && (
                <button
                  type="button"
                  onClick={clearLocationSearch}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-200/70 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Quitar zona</span>
                </button>
              )}
            </div>
          </div>

          {searchCenter && (
            <p className="text-[11px] text-[#2563EB] font-medium mt-2">
              Filtrando anuncios dentro de {radiusKm < 1 ? `${radiusKm * 1000} m` : `${radiusKm} km`} de{' '}
              <strong>{searchCenter.label}</strong> ({filtered.length}{' '}
              {filtered.length === 1 ? 'resultado' : 'resultados'})
            </p>
          )}
        </div>
        )}

        <button
          type="button"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          aria-expanded={mobileFiltersOpen}
          className="md:hidden w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
            <span>Filtros de barrio, presupuesto y convivencia</span>
            {activeAdvancedFiltersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[10px] font-bold tabular-nums">
                {activeAdvancedFiltersCount}
              </span>
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              mobileFiltersOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className={`${mobileFiltersOpen ? 'block' : 'hidden md:block'} space-y-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Barrio</label>
            <select
              value={barrio}
              onChange={(e) => setBarrio(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="Todos">Todos los barrios</option>
              {BARRIOS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Presupuesto máx:{' '}
              <span className="text-[#2563EB] font-bold tabular-nums">{maxBudget}€/mes</span>
            </label>
            <input
              type="range"
              min={180}
              max={450}
              step={10}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              className="w-full accent-[#2563EB] mt-2 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Ritmo</label>
            <select
              value={ritmo}
              onChange={(e) => setRitmo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="Todos">Cualquiera</option>
              {HABITS_OPTIONS.ritmo.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Ambiente</label>
            <select
              value={ambiente}
              onChange={(e) => setAmbiente(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="Todos">Cualquiera</option>
              {HABITS_OPTIONS.ambiente.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Orden</label>
            <select
              value={orden}
              onChange={(e) => setOrden(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="Todos">Cualquiera</option>
              {HABITS_OPTIONS.orden.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Hyperlocal Algeciras Zone Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-slate-500">Zonas clave:</span>
          {HOUSING_ZONE_FILTERS.map((zone) => {
            const active = selectedZones.includes(zone);
            return (
              <button
                key={zone}
                type="button"
                onClick={() => toggleZoneFilter(zone)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {zone}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Preferencias:</span>
            {HABITS_OPTIONS.otros.map((tag) => {
              const active = otrosFilter.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleOtrosFilter(tag)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[36px] text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            Restablecer filtros
          </button>
        </div>
        </div>
      </div>

      {searchCenter && hiddenWithoutCoordsCount > 0 && (
        <div className="mb-5 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-900">
          <span>
            Hay <strong>{hiddenWithoutCoordsCount}</strong>{' '}
            {hiddenWithoutCoordsCount === 1
              ? 'anuncio previo sin ubicación exacta guardada'
              : 'anuncios previos sin ubicación exacta guardada'}{' '}
            que no aparecen en la búsqueda por perímetro.
          </span>
          <button
            type="button"
            onClick={clearLocationSearch}
            className="font-semibold text-[#2563EB] hover:underline self-start sm:self-auto cursor-pointer"
          >
            Ver todos los anuncios
          </button>
        </div>
      )}

      {showMap && GOOGLE_MAPS_API_KEY && (
        <HousingPerimeterMap
          listings={filtered}
          searchCenter={searchCenter}
          radiusKm={radiusKm}
          geometryLib={geometryLib}
          onUpdateSearchCenter={(next) => {
            setSearchLocationInput(next.label);
            setSearchCenter(next);
            setSortBy('distance');
          }}
          onFocusCard={handleFocusCard}
        />
      )}

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Home className="w-6 h-6" />}
          title={
            searchCenter
              ? `Sin anuncios dentro de ${radiusKm < 1 ? `${radiusKm * 1000} m` : `${radiusKm} km`}`
              : 'No hay pisos que coincidan con tus filtros'
          }
          description={
            searchCenter
              ? 'Amplía el radio de búsqueda o limpia los filtros para ver todos los pisos disponibles.'
              : 'Prueba a limpiar los filtros o publica tu anuncio para encontrar compañeros en Algeciras.'
          }
          actionLabel="Limpiar filtros"
          onAction={resetFilters}
          secondaryLabel={isBusinessUser ? 'Publicar piso' : 'Publicar anuncio'}
          onSecondaryAction={openPublishModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((item) => {
            const compat = userProfile?.habits
              ? computeCompatibility(userProfile.habits, item.habits)
              : null;
            const contact = revealedContacts[item.id];
            const canEditOrDelete = Boolean(
              user && !item.isSeedPreview && (item.userId === user.uid || isModerator)
            );
            const hasPhoto = Boolean(item.photo && !brokenImages[item.id]);
            const distanceMeters =
              typeof distancesById[item.id] === 'number' ? distancesById[item.id] : null;
            const hasCoords = isValidCoordinates(item.lat, item.lng);

            return (
              <article
                id={`housing-card-${item.id}`}
                key={item.id}
                className={`bg-[var(--bg-card)] rounded-[12px] border overflow-hidden flex flex-col transition-all duration-150 hover:shadow-[var(--shadow-elevated)] ${
                  highlightedId === item.id
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="relative aspect-[4/3] bg-[var(--bg-subtle)] overflow-hidden">
                  {hasPhoto ? (
                    <img
                      src={item.photo}
                      alt={item.title || item.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[var(--accent-soft)] flex flex-col items-center justify-center p-4 text-center">
                      <Home className="w-9 h-9 text-[var(--accent)] opacity-75 mb-2" aria-hidden="true" />
                      <span className="text-xs font-bold text-[var(--accent)] line-clamp-1">
                        {item.barrio}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                  <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-1 rounded-[999px] bg-slate-950/80 text-white text-xs font-bold">
                      {item.type === 'seeking' ? 'Busca piso' : 'Habitación libre'}
                    </span>
                    {item.authorRole === 'business' && (
                      <span className="px-2.5 py-1 rounded-[999px] bg-[#2563EB] text-white text-xs font-bold">
                        Anunciante
                      </span>
                    )}
                  </div>

                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    {distanceMeters !== null && (
                      <span className="px-2.5 py-1 rounded-[999px] bg-slate-950/80 text-white text-xs font-bold inline-flex items-center gap-1 tabular-nums">
                        <MapPin className="w-3.5 h-3.5 text-blue-300" aria-hidden="true" />
                        {formatDistance(distanceMeters)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(`housing:${item.id}`)}
                      aria-label="Guardar en favoritos"
                      className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[999px] bg-slate-950/75 cursor-pointer transition-colors ${
                        favorites.includes(`housing:${item.id}`)
                          ? 'text-rose-400'
                          : 'text-white/90 hover:text-rose-300'
                      }`}
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          favorites.includes(`housing:${item.id}`) ? 'fill-current' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openDetailListing(item)}
                    className="absolute bottom-3 left-4 right-4 text-left text-white cursor-pointer group"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="ds-stat text-2xl text-white tabular-nums leading-none">
                        {item.type === 'seeking' ? '≤ ' : ''}
                        {item.budget}€
                        <span className="text-xs font-sans font-semibold text-white/85">/mes</span>
                      </span>
                      <span className="text-xs font-bold text-white/90 inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.barrio}</span>
                      </span>
                    </div>
                    <h2 className="font-display font-extrabold text-base sm:text-lg leading-snug truncate mt-1 group-hover:underline">
                      {item.type === 'offering' && item.title
                        ? item.title
                        : `${item.name}, ${item.age} años`}
                    </h2>
                  </button>
                </div>

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    {/* Key Room / Zone / Compatibility icons strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[999px] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                          <BedDouble className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          <span>{item.type === 'offering' ? 'Habitación' : 'Busca hab.'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[999px] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                          <Users className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          <span>{item.authorRole === 'business' ? 'Propietario' : `${item.age} años`}</span>
                        </span>
                      </div>
                      {item.authorRole !== 'business' && compat !== null && (
                        <span
                          className={`px-2.5 py-1 rounded-[999px] font-extrabold tabular-nums ${
                            compat >= 80
                              ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                              : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          }`}
                        >
                          {compat}% match
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.authorRole === 'business' ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/10 text-[#2563EB]">
                          Anunciante
                        </span>
                      ) : (
                        <FacultyBadge faculty={item.authorFaculty || item.faculty} compact />
                      )}
                      {item.zoneTags?.slice(0, 2).map((zt) => (
                        <span
                          key={zt}
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600"
                        >
                          {zt}
                        </span>
                      ))}
                    </div>

                    {item.locationName && (
                      <p className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1 max-w-full">
                        <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                        <span className="truncate">{item.locationName}</span>
                      </p>
                    )}

                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                      {item.bio}
                    </p>

                    {item.authorRole === 'business' ? (
                      (item.schedule || item.conditions) && (
                        <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                          {item.schedule && (
                            <p className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                              <span>{item.schedule}</span>
                            </p>
                          )}
                          {item.conditions && (
                            <p className="text-slate-500">{item.conditions}</p>
                          )}
                        </div>
                      )
                    ) : (
                      <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                        <p>
                          <span className="text-slate-400">Convivencia:</span>{' '}
                          {item.habits?.ritmo} · {item.habits?.ambiente} · Orden{' '}
                          {item.habits?.orden}
                        </p>
                        {item.habits?.otros && item.habits.otros.length > 0 && (
                          <p className="text-slate-500">{item.habits.otros.join(' · ')}</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    {!user ? (
                      <button
                        type="button"
                        onClick={onRequireAuth}
                        className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Inicia sesión para ver contacto</span>
                      </button>
                    ) : contact ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <a
                          href={
                            contact.whatsapp
                              ? `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                                  `¡Hola ${item.name}! Te escribo desde UniLife Algeciras por tu anuncio de piso.`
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
                        disabled={loadingContactId === item.id}
                        onClick={() => handleRevealContact(item)}
                        className="w-full py-2.5 px-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>
                          {loadingContactId === item.id
                            ? 'Cargando contacto...'
                            : 'Ver WhatsApp e Instagram'}
                        </span>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-3">
                        {user && !item.isSeedPreview ? (
                          <button
                            type="button"
                            onClick={() =>
                              onReport('housing', item.id, item.title || `${item.name} (${item.barrio})`)
                            }
                            className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Flag className="w-3 h-3" />
                            Reportar
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={async () => {
                            const url = buildAbsoluteItemUrl('pisos', item.id);
                            try {
                              await navigator.clipboard.writeText(url);
                              onNotify('Enlace del piso copiado', 'success');
                            } catch {
                              onNotify(`Enlace: ${url}`, 'info');
                            }
                          }}
                          className="text-[11px] font-medium text-slate-400 hover:text-[#2563EB] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Share2 className="w-3 h-3" />
                          Compartir
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        {user && !item.isSeedPreview && item.userId === user.uid && (
                          <button
                            type="button"
                            onClick={() => openEditLocationModal(item)}
                            className="text-[11px] font-semibold text-[#2563EB] hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            {hasCoords ? 'Editar ubicación' : 'Añadir ubicación'}
                          </button>
                        )}

                        {canEditOrDelete && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteContentItem('housing', item.id);
                                onNotify('Anuncio eliminado', 'info');
                              } catch {
                                onNotify('Error al eliminar anuncio', 'error');
                              }
                            }}
                            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Eliminar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Publish Housing Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!checkoutTarget) {
            setModalOpen(false);
            setPendingDraftId(null);
          }
        }}
        maxWidthClass="max-w-md"
        title={
          isBusinessUser
            ? 'Publicar piso en alquiler (Empresario)'
            : subTab === 'offering'
            ? 'Publicar habitación libre'
            : 'Publicar perfil buscando piso'
        }
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3">
          {requiresListingPayment && (
            <div className="space-y-2">
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-500/12 border border-blue-200 dark:border-blue-500/35 text-xs text-slate-800 dark:text-slate-200 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#2563EB] dark:text-blue-400">
                    Tarifa de publicación: {formatEur(pisosFeeEur)}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Pago único con Stripe Elements (IVA incluido) antes de publicar el anuncio.
                    {paymentConfig.loaded && paymentConfig.environment === 'TEST' && (
                      <span className="ml-1 inline-block font-semibold text-amber-700 dark:text-amber-300">
                        · Modo TEST
                      </span>
                    )}
                  </p>
                </div>
                <span className="shrink-0 font-display text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatEur(pisosFeeEur)}
                </span>
              </div>
              {paymentConfig.loaded && pisosFeeEur > 0 && !isStripeCheckoutReady && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200">
                  {paymentConfig.error ||
                    'Stripe no está completamente configurado en este entorno. No podrás publicar gratis en silencio hasta que la pasarela esté activa.'}
                </div>
              )}
            </div>
          )}

          {(subTab === 'offering' || isBusinessUser) && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Título del piso o habitación
              </label>
              <input
                required
                maxLength={120}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ej. Piso luminoso de 3 habitaciones junto a la ETSIA"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          )}

          {isBusinessUser ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Propietario / Inmobiliaria
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Precio mensual (€/mes)
                </label>
                <input
                  type="number"
                  required
                  min={50}
                  max={2000}
                  value={formBudget}
                  onChange={(e) => setFormBudget(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre</label>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Edad</label>
                  <input
                    type="number"
                    required
                    min={16}
                    max={99}
                    value={formAge}
                    onChange={(e) => setFormAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Facultad / Grado
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={formFaculty}
                    onChange={(e) => setFormFaculty(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {subTab === 'offering' ? 'Precio (€/mes)' : 'Presupuesto máx (€/mes)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    max={2000}
                    value={formBudget}
                    onChange={(e) => setFormBudget(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Barrio de Algeciras
            </label>
            <select
              value={formBarrio}
              onChange={(e) => setFormBarrio(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            >
              {BARRIOS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Zonas destacadas en Algeciras
            </label>
            <div className="flex flex-wrap gap-2">
              {HOUSING_ZONE_FILTERS.map((zt) => (
                <label
                  key={zt}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={formZoneTags.includes(zt)}
                    onChange={(e) =>
                      setFormZoneTags((prev) =>
                        e.target.checked ? [...prev, zt] : prev.filter((x) => x !== zt)
                      )
                    }
                    className="accent-[#2563EB]"
                  />
                  <span>{zt}</span>
                </label>
              ))}
            </div>
          </div>

          <LocationPickerMap
            value={formLocation}
            onChange={setFormLocation}
            onNotify={onNotify}
          />

          <PhotoPicker
            value={formPhoto}
            onChange={setFormPhoto}
            facingMode={!isBusinessUser && subTab === 'seeking' ? 'user' : 'environment'}
            shape={!isBusinessUser && subTab === 'seeking' ? 'square' : 'wide'}
            allowMii={!isBusinessUser && subTab === 'seeking'}
            initialMiiConfig={userProfile?.miiConfig}
            label={
              !isBusinessUser && subTab === 'seeking'
                ? 'Tu foto o Avatar Mii (opcional)'
                : 'Foto de la habitación o piso (galería o cámara)'
            }
            onNotify={onNotify}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Descripción (mínimo 10 caracteres)
            </label>
            <textarea
              required
              minLength={10}
              maxLength={800}
              rows={3}
              value={formBio}
              onChange={(e) => setFormBio(e.target.value)}
              placeholder={
                isBusinessUser
                  ? 'Describe número de habitaciones, equipamiento, gastos incluidos...'
                  : 'Cuéntanos cómo es el piso o tu estilo de convivencia...'
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          {isBusinessUser ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Horario / Disponibilidad
                  </label>
                  <input
                    maxLength={200}
                    value={formSchedule}
                    onChange={(e) => setFormSchedule(e.target.value)}
                    placeholder="Ej. Visitas L-V tardes · Curso 26/27"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Condiciones de alquiler
                  </label>
                  <input
                    maxLength={400}
                    value={formConditions}
                    onChange={(e) => setFormConditions(e.target.value)}
                    placeholder="Ej. Fianza 1 mes · WiFi incluido"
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
                    value={formBusinessEmail}
                    onChange={(e) => setFormBusinessEmail(e.target.value)}
                    placeholder="contacto@inmobiliaria.es"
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
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(e.target.value)}
                    placeholder="34600112233"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Ritmo
                  </label>
                  <select
                    value={formRitmo}
                    onChange={(e) => setFormRitmo(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs"
                  >
                    {HABITS_OPTIONS.ritmo.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Ambiente
                  </label>
                  <select
                    value={formAmbiente}
                    onChange={(e) => setFormAmbiente(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs"
                  >
                    {HABITS_OPTIONS.ambiente.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Orden
                  </label>
                  <select
                    value={formOrden}
                    onChange={(e) => setFormOrden(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs"
                  >
                    {HABITS_OPTIONS.orden.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                {HABITS_OPTIONS.otros.map((o) => (
                  <label key={o} className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={formOtros.includes(o)}
                      onChange={(e) =>
                        setFormOtros((prev) =>
                          e.target.checked ? [...prev, o] : prev.filter((x) => x !== o)
                        )
                      }
                      className="accent-[#2563EB]"
                    />
                    {o}
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    WhatsApp (con prefijo)
                  </label>
                  <input
                    maxLength={24}
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(e.target.value)}
                    placeholder="34600112233"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Instagram
                  </label>
                  <input
                    maxLength={60}
                    value={formInstagram}
                    onChange={(e) => setFormInstagram(e.target.value)}
                    placeholder="usuario_uca"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {requiresListingPayment && <Wallet className="w-4 h-4" />}
            <span>
              {submitting
                ? requiresListingPayment
                  ? 'Preparando pago...'
                  : 'Publicando...'
                : requiresListingPayment
                ? pisosFeeEur > 0
                  ? `Continuar al pago (${formatEur(pisosFeeEur)})`
                  : 'Publicar gratis (0,00 €)'
                : 'Publicar anuncio'}
            </span>
          </button>
        </form>
      </Modal>

      {/* Edit Listing Location Modal */}
      <Modal
        isOpen={Boolean(editingLocationItem)}
        onClose={() => setEditingLocationItem(null)}
        maxWidthClass="max-w-md"
        title="Ubicación del anuncio"
      >
        <form onSubmit={handleSaveEditedLocation} className="p-4 sm:p-5 space-y-4">
          <p className="text-xs text-slate-600">
            Añade o ajusta la calle/zona exacta para que otros estudiantes te encuentren al buscar por perímetro en Algeciras.
          </p>
          <LocationPickerMap
            value={editLocationValue}
            onChange={setEditLocationValue}
            onNotify={onNotify}
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingLocationItem(null)}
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

      {/* Housing Detail Modal (Deep-Link / Quick View) */}
      <Modal
        isOpen={Boolean(detailListing)}
        onClose={closeDetailListing}
        maxWidthClass="max-w-lg"
        title={
          detailListing
            ? detailListing.type === 'offering' && detailListing.title
              ? detailListing.title
              : `${detailListing.name}, ${detailListing.age} años`
            : 'Detalle del anuncio'
        }
      >
        {detailListing && (() => {
          const compat = userProfile?.habits
            ? computeCompatibility(userProfile.habits, detailListing.habits)
            : null;
          const contact = revealedContacts[detailListing.id];
          const hasPhoto = Boolean(detailListing.photo && !brokenImages[detailListing.id]);
          const isFav = favorites.includes(`housing:${detailListing.id}`);

          return (
            <div className="p-4 sm:p-5 space-y-4">
              {hasPhoto && (
                <img
                  src={detailListing.photo}
                  alt={detailListing.title || detailListing.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-52 object-cover rounded-xl border border-slate-200"
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-blue-500/12 text-[#2563EB]">
                    {detailListing.type === 'seeking' ? 'Buscando piso' : 'Habitación libre'}
                  </span>
                  <span className="text-slate-600">{detailListing.barrio}</span>
                </div>
                <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {detailListing.type === 'seeking' ? 'Máx ' : ''}
                  {detailListing.budget}€/mes
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {detailListing.authorRole === 'business' ? (
                    <>
                      <span className="font-semibold text-slate-800">
                        {detailListing.businessName || detailListing.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-[#2563EB] text-[10px] font-bold">
                        Anunciante
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-800">
                        {detailListing.name} · {detailListing.age} años
                      </span>
                      <FacultyBadge faculty={detailListing.authorFaculty || detailListing.faculty} compact />
                    </>
                  )}
                </div>
                {detailListing.authorRole !== 'business' && compat !== null && (
                  <span
                    className={`font-bold tabular-nums ${
                      compat >= 80
                        ? 'text-emerald-600'
                        : compat >= 65
                        ? 'text-[#2563EB]'
                        : 'text-amber-600'
                    }`}
                  >
                    {compat}% match contigo
                  </span>
                )}
              </div>

              {detailListing.locationName && (
                <p className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span>{detailListing.locationName}</span>
                </p>
              )}

              <p className="text-sm text-slate-700 leading-relaxed">{detailListing.bio}</p>

              {detailListing.authorRole === 'business' ? (
                (detailListing.schedule || detailListing.conditions || detailListing.businessEmail) && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
                    {detailListing.schedule && (
                      <p>
                        <strong className="text-slate-900">Disponibilidad / Horario:</strong>{' '}
                        {detailListing.schedule}
                      </p>
                    )}
                    {detailListing.conditions && (
                      <p>
                        <strong className="text-slate-900">Condiciones:</strong>{' '}
                        {detailListing.conditions}
                      </p>
                    )}
                    {detailListing.businessEmail && (
                      <p>
                        <strong className="text-slate-900">Email:</strong>{' '}
                        {detailListing.businessEmail}
                      </p>
                    )}
                  </div>
                )
              ) : (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
                  <p>
                    <strong className="text-slate-900">Convivencia:</strong>{' '}
                    {detailListing.habits?.ritmo} · {detailListing.habits?.ambiente} · Orden{' '}
                    {detailListing.habits?.orden}
                  </p>
                  {detailListing.habits?.otros && detailListing.habits.otros.length > 0 && (
                    <p className="text-slate-500">{detailListing.habits.otros.join(' · ')}</p>
                  )}
                </div>
              )}

              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    setDetailListing(null);
                    onRequireAuth();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Inicia sesión para ver contacto</span>
                </button>
              ) : contact ? (
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={
                      contact.whatsapp
                        ? `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                            `¡Hola ${detailListing.name}! Te escribo desde UniLife Algeciras por tu anuncio de piso.`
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
                  disabled={loadingContactId === detailListing.id}
                  onClick={() => void handleRevealContact(detailListing)}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    {loadingContactId === detailListing.id
                      ? 'Cargando contacto...'
                      : 'Ver WhatsApp e Instagram'}
                  </span>
                </button>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(`housing:${detailListing.id}`)}
                    className={`text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isFav ? 'text-rose-500' : 'text-slate-500 hover:text-rose-500'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    <span>{isFav ? 'Guardado' : 'Favorito'}</span>
                  </button>
                  {user && !detailListing.isSeedPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        const t = detailListing;
                        setDetailListing(null);
                        onReport('housing', t.id, t.title || `${t.name} (${t.barrio})`);
                      }}
                      className="text-xs font-semibold text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Reportar</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailListing(null)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <GooglePayCheckoutModal
        isOpen={Boolean(checkoutTarget)}
        section="pisos"
        listingId={checkoutTarget?.id || ''}
        listingTitle={checkoutTarget?.title || ''}
        amountEur={pisosFeeEur}
        requireStripeElements={true}
        isDraftSaved={checkoutTarget?.isDraftSaved ?? true}
        onClose={() => setCheckoutTarget(null)}
        onSuccess={() => {
          setCheckoutTarget(null);
          setPendingDraftId(null);
          setModalOpen(false);
        }}
        onNotify={onNotify}
      />
    </section>
  );
}
