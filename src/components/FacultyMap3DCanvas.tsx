import { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  setWorkerUrl,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// Ensure Vite-bundled ESM worker resolves reliably in dev, preview, Android WebView & Vercel
setWorkerUrl(maplibreWorkerUrl);
import {
  ALGECIRAS_OVERVIEW_CAMERA,
  FACULTY_MAP_LOCATIONS,
  GTA_FLIGHT_CONFIG,
  MAP_3D_LOAD_TIMEOUT_MS,
  MAP_3D_STYLE_URL,
  type FacultyMapLocation,
} from '../lib/facultyMapConfig';
import type { StudyFacultyThemeKey } from './StudyMotifsOverlay';

export interface FacultyMap3DCanvasProps {
  focusedFacultyId: StudyFacultyThemeKey | null;
  confirmedFacultyId: StudyFacultyThemeKey | null;
  isDark: boolean;
  reducedMotion: boolean;
  onSelectPin: (loc: FacultyMapLocation) => void;
  onMapReady: () => void;
  onFlightStateChange: (flying: boolean) => void;
  onMapUnavailable: (reason: string) => void;
}

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function getMotifSvgMarkup(id: StudyFacultyThemeKey): string {
  if (id === 'etsia') {
    // Engineering numbers / integral & gear symbol
    return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V4L20 20H4Z"/><path d="M8 16V11L13 16H8Z"/></svg>`;
  }
  if (id === 'enfermeria') {
    // Syringe motif
    return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/></svg>`;
  }
  // Open book motif for Derecho
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>`;
}

function getMotifMiniDetail(id: StudyFacultyThemeKey): string {
  if (id === 'etsia') return '∫ 01';
  if (id === 'enfermeria') return 'Rx';
  return '§';
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function computeResponsiveOverviewCamera(map: MapLibreMap) {
  try {
    const bounds = new LngLatBounds();
    for (const loc of FACULTY_MAP_LOCATIONS) {
      bounds.extend([loc.coordinates.lng, loc.coordinates.lat]);
    }
    const containerW = map.getContainer()?.clientWidth || 560;
    const isNarrow = containerW < 440;
    const fitted = map.cameraForBounds(bounds, {
      padding: {
        top: isNarrow ? 78 : 82,
        bottom: isNarrow ? 54 : 58,
        left: isNarrow ? 54 : 76,
        right: isNarrow ? 54 : 76,
      },
      maxZoom: isNarrow ? 11.95 : 12.35,
    });
    if (fitted && fitted.center) {
      return {
        center: fitted.center,
        zoom: typeof fitted.zoom === 'number' ? fitted.zoom : ALGECIRAS_OVERVIEW_CAMERA.zoom,
        pitch: ALGECIRAS_OVERVIEW_CAMERA.pitch,
        bearing: ALGECIRAS_OVERVIEW_CAMERA.bearing,
      };
    }
  } catch {
    // Fall back to static overview camera
  }
  return {
    center: ALGECIRAS_OVERVIEW_CAMERA.center,
    zoom: ALGECIRAS_OVERVIEW_CAMERA.zoom,
    pitch: ALGECIRAS_OVERVIEW_CAMERA.pitch,
    bearing: ALGECIRAS_OVERVIEW_CAMERA.bearing,
  };
}

function ensure3DBuildingsLayer(map: MapLibreMap): void {
  try {
    const style = map.getStyle();
    if (!style || !Array.isArray(style.layers)) return;

    const existingExtrusion = style.layers.find((l) => l.type === 'fill-extrusion');
    // Keep base colors in light-mode palette so dark-mode CSS inversion renders deep slate buildings
    const buildingColor = '#dbe4f0';
    const buildingHighlight = '#94a3b8';

    if (existingExtrusion) {
      try {
        map.setLayerZoomRange(existingExtrusion.id, 12.2, 24);
        map.setPaintProperty(existingExtrusion.id, 'fill-extrusion-opacity', 0.88);
        map.setPaintProperty(existingExtrusion.id, 'fill-extrusion-color', [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'render_height'], 12],
          0,
          buildingColor,
          25,
          buildingHighlight,
        ]);
      } catch {
        // Keep upstream style paint properties if expressions differ
      }
      return;
    }

    // Fallback: locate a vector source that provides OpenMapTiles buildings
    const sources = style.sources || {};
    const vectorSourceId = Object.keys(sources).find(
      (key) => sources[key] && sources[key].type === 'vector'
    );
    if (!vectorSourceId) return;

    const firstSymbolLayer = style.layers.find(
      (l) => l.type === 'symbol' && l.layout && 'text-field' in l.layout
    );

    map.addLayer(
      {
        id: 'unilife-3d-buildings',
        source: vectorSourceId,
        'source-layer': 'building',
        type: 'fill-extrusion',
        minzoom: 12.2,
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 10],
            0,
            buildingColor,
            25,
            buildingHighlight,
          ],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 10],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.86,
        },
      },
      firstSymbolLayer?.id
    );
  } catch {
    // Non-fatal: 2.5D tilted map still works cleanly even if extrusion tuning is skipped
  }
}

function addCampusGroundBeacons(map: MapLibreMap): void {
  try {
    if (map.getSource('unilife-faculty-beacons')) return;
    map.addSource('unilife-faculty-beacons', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: FACULTY_MAP_LOCATIONS.map((loc) => ({
          type: 'Feature',
          properties: {
            id: loc.id,
            color: loc.accentColor,
          },
          geometry: {
            type: 'Point',
            coordinates: [loc.coordinates.lng, loc.coordinates.lat],
          },
        })),
      },
    });

    map.addLayer({
      id: 'unilife-faculty-beacon-glow',
      type: 'circle',
      source: 'unilife-faculty-beacons',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 16, 17, 36],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.22,
        'circle-blur': 0.6,
        'circle-pitch-alignment': 'map',
      },
    });

    map.addLayer({
      id: 'unilife-faculty-beacon-ring',
      type: 'circle',
      source: 'unilife-faculty-beacons',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 9, 17, 22],
        'circle-color': 'transparent',
        'circle-stroke-width': 2.5,
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-opacity': 0.8,
        'circle-pitch-alignment': 'map',
      },
    });
  } catch {
    // Non-fatal visual enhancement
  }
}

function updateMarkerElements(
  markerBtns: Record<string, HTMLButtonElement>,
  focusedId: StudyFacultyThemeKey | null,
  confirmedId: StudyFacultyThemeKey | null
) {
  for (const loc of FACULTY_MAP_LOCATIONS) {
    const btn = markerBtns[loc.id];
    if (!btn) continue;
    const isFocused = focusedId === loc.id;
    const isConfirmed = confirmedId === loc.id;
    btn.dataset.focused = isFocused ? 'true' : 'false';
    btn.dataset.confirmed = isConfirmed ? 'true' : 'false';
    btn.setAttribute('aria-pressed', isFocused ? 'true' : 'false');
    const markerWrapper = btn.closest('.maplibregl-marker') as HTMLElement | null;
    if (markerWrapper) {
      markerWrapper.style.zIndex = isFocused ? '20' : isConfirmed ? '10' : '5';
    }
  }
}

export default function FacultyMap3DCanvas({
  focusedFacultyId,
  confirmedFacultyId,
  isDark,
  reducedMotion,
  onSelectPin,
  onMapReady,
  onFlightStateChange,
  onMapUnavailable,
}: FacultyMap3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const markerBtnsRef = useRef<Record<string, HTMLButtonElement>>({});
  const loadedRef = useRef(false);
  const [mapLoadedTick, setMapLoadedTick] = useState(0);
  const failedRef = useRef(false);
  const flightSafetyTimerRef = useRef<number | null>(null);
  const initialFocusHandledRef = useRef(false);

  // Keep latest callbacks & selection in refs so map instance is never recreated on re-render
  const onSelectPinRef = useRef(onSelectPin);
  const onMapReadyRef = useRef(onMapReady);
  const onFlightStateChangeRef = useRef(onFlightStateChange);
  const onMapUnavailableRef = useRef(onMapUnavailable);
  const focusedFacultyIdRef = useRef(focusedFacultyId);
  const confirmedFacultyIdRef = useRef(confirmedFacultyId);
  onSelectPinRef.current = onSelectPin;
  onMapReadyRef.current = onMapReady;
  onFlightStateChangeRef.current = onFlightStateChange;
  onMapUnavailableRef.current = onMapUnavailable;
  focusedFacultyIdRef.current = focusedFacultyId;
  confirmedFacultyIdRef.current = confirmedFacultyId;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!checkWebGLSupport()) {
      failedRef.current = true;
      onMapUnavailableRef.current('webgl-unsupported');
      return;
    }

    loadedRef.current = false;
    failedRef.current = false;

    const triggerUnavailable = (reason: string) => {
      if (loadedRef.current || failedRef.current) return;
      failedRef.current = true;
      onMapUnavailableRef.current(reason);
    };

    const loadTimeout = window.setTimeout(() => {
      triggerUnavailable('load-timeout');
    }, MAP_3D_LOAD_TIMEOUT_MS);

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: MAP_3D_STYLE_URL,
        center: ALGECIRAS_OVERVIEW_CAMERA.center,
        zoom: ALGECIRAS_OVERVIEW_CAMERA.zoom,
        pitch: ALGECIRAS_OVERVIEW_CAMERA.pitch,
        bearing: ALGECIRAS_OVERVIEW_CAMERA.bearing,
        maxPitch: 68,
        minZoom: 11.2,
        maxZoom: 18.6,
        attributionControl: false,
        dragRotate: true,
        pitchWithRotate: true,
        cooperativeGestures: false,
      });
    } catch {
      window.clearTimeout(loadTimeout);
      triggerUnavailable('init-error');
      return;
    }

    mapRef.current = map;

    map.addControl(
      new AttributionControl({ compact: true }),
      'bottom-right'
    );

    map.on('load', () => {
      if (failedRef.current) return;
      window.clearTimeout(loadTimeout);
      loadedRef.current = true;

      ensure3DBuildingsLayer(map);
      addCampusGroundBeacons(map);

      // Build interactive 3D faculty pins
      const createdMarkers: MapLibreMarker[] = [];
      const btnMap: Record<string, HTMLButtonElement> = {};

      for (const loc of FACULTY_MAP_LOCATIONS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'unilife-map3d-pin';
        btn.dataset.faculty = loc.id;
        btn.style.setProperty('--pin-accent', loc.accentColor);
        btn.style.setProperty('--pin-accent-light', loc.accentLight);
        btn.setAttribute(
          'aria-label',
          `Volar a ${loc.shortName} — ${loc.displayName}`
        );

        const pill = document.createElement('span');
        pill.className = 'unilife-map3d-pin-pill';

        const iconSpan = document.createElement('span');
        iconSpan.className = 'unilife-map3d-pin-icon';
        iconSpan.innerHTML = getMotifSvgMarkup(loc.id);

        const labelSpan = document.createElement('span');
        labelSpan.className = 'unilife-map3d-pin-label';
        labelSpan.textContent = loc.shortName;

        const motifSpan = document.createElement('span');
        motifSpan.className = 'unilife-map3d-pin-motif';
        motifSpan.setAttribute('aria-hidden', 'true');
        motifSpan.textContent = getMotifMiniDetail(loc.id);

        pill.append(iconSpan, labelSpan, motifSpan);

        const stem = document.createElement('span');
        stem.className = 'unilife-map3d-pin-stem';
        stem.setAttribute('aria-hidden', 'true');

        const anchor = document.createElement('span');
        anchor.className = 'unilife-map3d-pin-anchor';
        anchor.setAttribute('aria-hidden', 'true');

        btn.append(pill, stem, anchor);

        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onSelectPinRef.current(loc);
        });

        const marker = new MapLibreMarker({
          element: btn,
          anchor: 'bottom',
        })
          .setLngLat([loc.coordinates.lng, loc.coordinates.lat])
          .addTo(map);

        createdMarkers.push(marker);
        btnMap[loc.id] = btn;
      }

      markersRef.current = createdMarkers;
      markerBtnsRef.current = btnMap;
      updateMarkerElements(btnMap, focusedFacultyIdRef.current, confirmedFacultyIdRef.current);

      // Fit all three faculties cleanly within desktop or narrow mobile viewports on initial load
      if (!focusedFacultyIdRef.current) {
        map.jumpTo(computeResponsiveOverviewCamera(map));
      }

      // Keep attribution collapsed to the compact (i) button on mobile until tapped
      const attribEl = container.querySelector('.maplibregl-ctrl-attrib');
      if (attribEl) {
        attribEl.classList.remove('maplibregl-compact-show');
        attribEl.removeAttribute('open');
      }

      setMapLoadedTick((t) => t + 1);
      onMapReadyRef.current();
    });

    map.on('error', (ev) => {
      // If the map hasn't even loaded its initial style/tiles, fall back cleanly
      if (!loadedRef.current) {
        const msg = ev?.error?.message || 'style-load-error';
        window.clearTimeout(loadTimeout);
        triggerUnavailable(msg);
      }
    });

    const handleMoveEnd = () => {
      if (flightSafetyTimerRef.current !== null) {
        window.clearTimeout(flightSafetyTimerRef.current);
        flightSafetyTimerRef.current = null;
      }
      onFlightStateChangeRef.current(false);
    };

    map.on('moveend', handleMoveEnd);

    // ResizeObserver keeps WebGL canvas crisp inside responsive modals and Android WebView
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            try {
              map.resize();
            } catch {
              // Ignore resize during teardown
            }
          })
        : null;
    resizeObserver?.observe(container);

    return () => {
      window.clearTimeout(loadTimeout);
      if (flightSafetyTimerRef.current !== null) {
        window.clearTimeout(flightSafetyTimerRef.current);
        flightSafetyTimerRef.current = null;
      }
      resizeObserver?.disconnect();
      for (const m of markersRef.current) {
        m.remove();
      }
      markersRef.current = [];
      markerBtnsRef.current = {};
      try {
        map.remove();
      } catch {
        // Ignore cleanup errors
      }
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync pin active/confirmed styling whenever selection changes
  useEffect(() => {
    updateMarkerElements(markerBtnsRef.current, focusedFacultyId, confirmedFacultyId);
  }, [focusedFacultyId, confirmedFacultyId]);

  // Execute GTA V-style parabolic camera flight when focusedFacultyId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    // Avoid firing an unnecessary initial overview flight on first mount when null
    if (!initialFocusHandledRef.current && focusedFacultyId === null) {
      initialFocusHandledRef.current = true;
      return;
    }
    initialFocusHandledRef.current = true;

    const target = focusedFacultyId
      ? FACULTY_MAP_LOCATIONS.find((f) => f.id === focusedFacultyId)
      : null;

    if (flightSafetyTimerRef.current !== null) {
      window.clearTimeout(flightSafetyTimerRef.current);
      flightSafetyTimerRef.current = null;
    }

    if (target) {
      const destination = {
        center: [target.coordinates.lng, target.coordinates.lat] as [number, number],
        zoom: target.camera.zoom,
        pitch: target.camera.pitch,
        bearing: target.camera.bearing,
      };

      if (reducedMotion) {
        onFlightStateChangeRef.current(false);
        map.jumpTo(destination);
      } else {
        onFlightStateChangeRef.current(true);
        map.stop();
        map.flyTo({
          ...destination,
          curve: GTA_FLIGHT_CONFIG.curve,
          duration: GTA_FLIGHT_CONFIG.durationMs,
          easing: easeInOutCubic,
          essential: true,
        });
        flightSafetyTimerRef.current = window.setTimeout(() => {
          onFlightStateChangeRef.current(false);
        }, GTA_FLIGHT_CONFIG.durationMs + 250);
      }
    } else {
      const overview = computeResponsiveOverviewCamera(map);

      if (reducedMotion) {
        onFlightStateChangeRef.current(false);
        map.jumpTo(overview);
      } else {
        onFlightStateChangeRef.current(true);
        map.stop();
        map.flyTo({
          ...overview,
          curve: GTA_FLIGHT_CONFIG.overviewCurve,
          duration: GTA_FLIGHT_CONFIG.overviewDurationMs,
          easing: easeInOutCubic,
          essential: true,
        });
        flightSafetyTimerRef.current = window.setTimeout(() => {
          onFlightStateChangeRef.current(false);
        }, GTA_FLIGHT_CONFIG.overviewDurationMs + 250);
      }
    }
  }, [focusedFacultyId, reducedMotion, mapLoadedTick]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full unilife-map3d-canvas ${isDark ? 'unilife-map3d-dark' : ''}`}
      role="region"
      aria-label="Mapa 3D interactivo de las facultades de Algeciras"
    />
  );
}
