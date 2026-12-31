import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Eye,
  List,
  Map as MapIcon,
} from 'lucide-react';
import type { CanonicalFaculty } from '../lib/faculty';
import {
  FACULTY_MAP_LOCATIONS,
  findFacultyMapLocation,
  type FacultyMapLocation,
} from '../lib/facultyMapConfig';
import { PartyConfettiOverlay } from './PartyConfettiOverlay';
import { StudyMotifsOverlay, type StudyFacultyThemeKey } from './StudyMotifsOverlay';

const LazyFacultyMap3DCanvas = lazy(() => import('./FacultyMap3DCanvas'));

export interface FacultyMap3DSelectorProps {
  /** Currently saved/selected canonical faculty value */
  selectedFaculty: string;
  /** Called with exact CanonicalFaculty string when user confirms a faculty */
  onConfirmFaculty: (faculty: CanonicalFaculty) => void;
  /** 'compact' for AuthModal, 'full' for ProfileOnboardingModal */
  variant?: 'compact' | 'full';
  /** Optional callback when user toggles "Elegir sin mapa" */
  onSkipMap?: () => void;
}

function readDomIsDark(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return root.getAttribute('data-theme') === 'dark' || root.classList.contains('dark');
}

function readDomIsParty(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.querySelector('[data-mode]');
  return el?.getAttribute('data-mode') === 'party';
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

function FacultyMotifIcon({ id, className = 'w-4 h-4' }: { id: StudyFacultyThemeKey; className?: string }) {
  if (id === 'etsia') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20V4L20 20H4Z" />
        <path d="M8 16V11L13 16H8Z" />
      </svg>
    );
  }
  if (id === 'enfermeria') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m18 2 4 4" />
        <path d="m17 7 3-3" />
        <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5" />
        <path d="m9 11 4 4" />
        <path d="m5 19-3 3" />
        <path d="m14 4 6 6" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z" />
      <path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function getMotifMiniLabel(id: StudyFacultyThemeKey): string {
  if (id === 'etsia') return '∫ π 01';
  if (id === 'enfermeria') return 'Rx · SpO₂';
  return '§ · Art.';
}

function MapLoadingSkeleton({ heightClass }: { heightClass: string }) {
  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden bg-[var(--bg-subtle)] flex flex-col items-center justify-center p-4`}
      role="status"
      aria-live="polite"
    >
      {/* Subtle 3D tilted perspective grid preview */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          transform: 'perspective(420px) rotateX(48deg) scale(1.35)',
          transformOrigin: 'center 70%',
        }}
      />

      {/* Three placeholder faculty pin silhouettes */}
      <div aria-hidden="true" className="relative z-10 flex items-center gap-3 mb-3">
        <span className="h-7 w-16 rounded-full ds-skeleton border border-[var(--border-subtle)]" />
        <span className="h-7 w-20 rounded-full ds-skeleton border border-[var(--border-subtle)]" />
        <span className="h-7 w-18 rounded-full ds-skeleton border border-[var(--border-subtle)]" />
      </div>

      <div className="relative z-10 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)] text-xs font-bold text-[var(--text-secondary)]">
        <Compass className="w-4 h-4 text-[var(--accent)] animate-spin" aria-hidden="true" />
        <span>Cargando vista 3D de Algeciras...</span>
      </div>
    </div>
  );
}

class MapErrorBoundary extends React.Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onError: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export function FacultyMap3DSelector({
  selectedFaculty,
  onConfirmFaculty,
  variant = 'full',
  onSkipMap,
}: FacultyMap3DSelectorProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [isDark, setIsDark] = useState<boolean>(readDomIsDark);
  const [isPartyMode, setIsPartyMode] = useState<boolean>(readDomIsParty);

  const [useListOnly, setUseListOnly] = useState(false);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [isFlying, setIsFlying] = useState(false);

  // `focusedId` controls which faculty the 3D camera zooms to; null = aerial overview of Algeciras
  const [focusedId, setFocusedId] = useState<StudyFacultyThemeKey | null>(null);
  const [motifBurstKey, setMotifBurstKey] = useState(0);
  const [confirmedFlash, setConfirmedFlash] = useState<StudyFacultyThemeKey | null>(null);

  const confirmedLoc = findFacultyMapLocation(selectedFaculty);
  const confirmedId: StudyFacultyThemeKey | null = confirmedLoc?.id ?? null;
  const focusedLoc = focusedId
    ? FACULTY_MAP_LOCATIONS.find((f) => f.id === focusedId) ?? null
    : null;

  // Sync light/dark and party/study themes with document
  useEffect(() => {
    const sync = () => {
      setIsDark(readDomIsDark());
      setIsPartyMode(readDomIsParty());
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    });
    const modeEl = document.querySelector('[data-mode]');
    if (modeEl) {
      observer.observe(modeEl, {
        attributes: true,
        attributeFilter: ['data-mode'],
      });
    }
    return () => observer.disconnect();
  }, []);

  const handleSelectPinOrCard = useCallback(
    (loc: FacultyMapLocation) => {
      setMotifBurstKey((k) => k + 1);
      if (useListOnly || mapUnavailable) {
        // In fallback list mode, tapping a card immediately confirms the faculty
        onConfirmFaculty(loc.canonicalValue);
        setConfirmedFlash(loc.id);
        return;
      }
      setFocusedId(loc.id);
      setConfirmedFlash(null);
    },
    [useListOnly, mapUnavailable, onConfirmFaculty]
  );

  const handleConfirmFocused = useCallback(
    (loc: FacultyMapLocation) => {
      onConfirmFaculty(loc.canonicalValue);
      setConfirmedFlash(loc.id);
      setMotifBurstKey((k) => k + 1);
    },
    [onConfirmFaculty]
  );

  const handleResetOverview = useCallback(() => {
    setFocusedId(null);
    setConfirmedFlash(null);
  }, []);

  const handleMapUnavailable = useCallback(() => {
    setMapUnavailable(true);
    setMapReady(false);
    setIsFlying(false);
  }, []);

  const handleSkipMap = useCallback(() => {
    setUseListOnly(true);
    setIsFlying(false);
    onSkipMap?.();
  }, [onSkipMap]);

  const showMap = !useListOnly && !mapUnavailable;
  const heightClass =
    variant === 'compact' ? 'h-[260px] sm:h-[310px]' : 'h-[300px] sm:h-[360px]';

  return (
    <section
      aria-label="Selector interactivo de facultad en Algeciras"
      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)] overflow-hidden"
    >
      {/* Top Bar: Title + Always-visible "Elegir sin mapa" / "Ver mapa 3D" escape hatch */}
      <div className="px-3.5 py-2.5 sm:px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-sm sm:text-base font-extrabold text-[var(--text-primary)] leading-tight">
            Elige tu facultad en Algeciras
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {showMap
              ? 'Toca una facultad en el mapa 3D o en las tarjetas de abajo.'
              : 'Selecciona tu facultad en la lista.'}
          </p>
        </div>

        {showMap ? (
          <button
            type="button"
            onClick={handleSkipMap}
            className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-page)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <List className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>Elegir sin mapa</span>
          </button>
        ) : !mapUnavailable ? (
          <button
            type="button"
            onClick={() => {
              setUseListOnly(false);
              setFocusedId(null);
            }}
            className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:brightness-95 text-xs font-bold text-[var(--accent)] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ver mapa 3D</span>
          </button>
        ) : null}
      </div>

      {/* 3D Interactive Map Viewport */}
      {showMap && (
        <div className={`relative w-full ${heightClass} bg-[var(--bg-subtle)] overflow-hidden`}>
          {/* Skeleton shown while chunk & vector tiles initialize */}
          {!mapReady && (
            <div className="absolute inset-0 z-20">
              <MapLoadingSkeleton heightClass={heightClass} />
            </div>
          )}

          <MapErrorBoundary onError={handleMapUnavailable}>
            <Suspense fallback={<MapLoadingSkeleton heightClass={heightClass} />}>
              <LazyFacultyMap3DCanvas
                focusedFacultyId={focusedId}
                confirmedFacultyId={confirmedId}
                isDark={isDark}
                reducedMotion={reducedMotion}
                onSelectPin={handleSelectPinOrCard}
                onMapReady={() => setMapReady(true)}
                onFlightStateChange={setIsFlying}
                onMapUnavailable={handleMapUnavailable}
              />
            </Suspense>
          </MapErrorBoundary>

          {/* Top-left floating overview reset button when zoomed into a faculty */}
          {mapReady && focusedLoc && (
            <div className="absolute top-3 left-3 z-20">
              <button
                type="button"
                onClick={handleResetOverview}
                className="min-h-[44px] px-3.5 py-2 rounded-[999px] bg-[var(--bg-card)]/95 backdrop-blur-xs border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Eye className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span>Ver las 3</span>
              </button>
            </div>
          )}

          {/* Subtle GTA V-inspired aerial focus HUD during flight (hidden under reduced motion) */}
          {mapReady && isFlying && !reducedMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            >
              <div className="unilife-map3d-flight-reticle" />
              {focusedLoc && (
                <span className="absolute top-3 right-3 px-3 py-1 rounded-[999px] bg-slate-950/80 text-white text-xs font-bold tracking-wide shadow-sm">
                  {focusedLoc.shortName} · Algeciras
                </span>
              )}
            </div>
          )}

          {/* Confirmation Card when a faculty is focused and camera arrives (or immediately in reduced motion) */}
          {mapReady && focusedLoc && (!isFlying || reducedMotion) && (
            <div
              key={`confirm-${focusedLoc.id}`}
              className={`absolute inset-x-2.5 bottom-2.5 sm:inset-x-3 sm:bottom-3 z-20 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)]/96 backdrop-blur-sm shadow-[var(--shadow-elevated)] p-3 sm:p-3.5 overflow-hidden ${
                reducedMotion ? 'animate-fade-in' : 'animate-modal-enter'
              }`}
            >
              {/* Thematic decorations: confetti in Party mode, numbers/books/syringes in Study mode */}
              {isPartyMode ? (
                <PartyConfettiOverlay burstKey={motifBurstKey} seed={1} />
              ) : (
                <StudyMotifsOverlay
                  facultyKey={focusedLoc.id}
                  studyKey={motifBurstKey}
                  seed={1}
                />
              )}

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-[10px] text-white flex items-center justify-center shrink-0 shadow-xs"
                    style={{ backgroundColor: focusedLoc.accentColor }}
                  >
                    <FacultyMotifIcon id={focusedLoc.id} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display text-sm sm:text-base font-extrabold text-[var(--text-primary)] leading-tight">
                        {focusedLoc.shortName}
                      </span>
                      <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        {getMotifMiniLabel(focusedLoc.id)}
                      </span>
                      {confirmedId === focusedLoc.id && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--color-success-soft)] text-[var(--color-success)]">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Elegida</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {focusedLoc.displayName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetOverview}
                    className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-page)] text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    Ver las 3
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmFocused(focusedLoc)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[10px] ds-btn-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer flex-1 sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
                  >
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {confirmedId === focusedLoc.id
                        ? 'Facultad elegida'
                        : 'Elegir esta facultad'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Always-accessible Synchronized 3-Faculty Cards (works with or without touching the map) */}
      <div className="p-3 sm:p-3.5 bg-[var(--bg-card)]">
        <div
          role="group"
          aria-label="Facultades de Algeciras"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
        >
          {FACULTY_MAP_LOCATIONS.map((loc) => {
            const isConfirmed = confirmedId === loc.id;
            const isFocused = showMap && focusedId === loc.id;
            const justConfirmed = confirmedFlash === loc.id;

            return (
              <button
                key={loc.id}
                type="button"
                aria-pressed={isConfirmed}
                onClick={() => handleSelectPinOrCard(loc)}
                className={`relative overflow-hidden min-h-[52px] px-3 py-2.5 rounded-[12px] border text-left transition-all duration-150 flex items-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  isConfirmed
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-card)]'
                    : isFocused
                    ? 'border-[var(--accent-border)] bg-[var(--bg-subtle)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {!showMap && isConfirmed && (
                  isPartyMode ? (
                    <PartyConfettiOverlay burstKey={motifBurstKey} seed={2} />
                  ) : (
                    <StudyMotifsOverlay
                      facultyKey={loc.id}
                      studyKey={motifBurstKey}
                      seed={2}
                    />
                  )
                )}

                <span
                  className="relative z-10 w-8 h-8 rounded-[10px] text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: loc.accentColor }}
                >
                  <FacultyMotifIcon id={loc.id} className="w-4 h-4" />
                </span>

                <div className="relative z-10 min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {loc.shortName}
                    </span>
                    {isConfirmed && (
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--accent-fill)] text-white shrink-0 ${
                          justConfirmed && !reducedMotion ? 'scale-105' : ''
                        }`}
                        aria-label="Seleccionada"
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {loc.canonicalValue}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default FacultyMap3DSelector;
