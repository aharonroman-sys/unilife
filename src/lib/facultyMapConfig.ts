import type { CanonicalFaculty } from './faculty';
import type { StudyFacultyThemeKey } from '../components/StudyMotifsOverlay';

export interface FacultyMapLocation {
  id: StudyFacultyThemeKey;
  /** Exact canonical value saved in Firestore & sessionStorage — must match FACULTY_OPTIONS */
  canonicalValue: CanonicalFaculty;
  shortName: string;
  displayName: string;
  /** Real Algeciras coordinates (WGS84). Edit here if a pin needs fine-tuning. */
  coordinates: {
    lat: number;
    lng: number;
  };
  /** Flagged true when the exact building entrance coordinate should be double-checked by the maintainer */
  needsCoordinateReview?: boolean;
  /** Accessible AA-compliant accent color (used on white pill text or dark ring) */
  accentColor: string;
  accentLight: string;
  camera: {
    zoom: number;
    pitch: number;
    bearing: number;
  };
}

/**
 * OpenFreeMap Liberty vector style (BSD/open data, free tier with no API key required,
 * includes OpenMapTiles `building` / `building-3d` height data for 3D extrusion).
 */
export const MAP_3D_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * Maximum time to wait for WebGL map + tiles before silently falling back to the list view.
 * Prevents registration from ever blocking on slow networks or restricted WebViews.
 */
export const MAP_3D_LOAD_TIMEOUT_MS = 6500;

/**
 * Initial aerial 3D camera over Algeciras framing all three UCA faculties.
 * MapLibre expects [lng, lat].
 */
export const ALGECIRAS_OVERVIEW_CAMERA = {
  center: [-5.4492, 36.1228] as [number, number],
  zoom: 12.15,
  pitch: 44,
  bearing: -12,
};

/**
 * GTA V-style character-switch camera flight parameters (1.2s–2.0s smooth parabolic arc).
 */
export const GTA_FLIGHT_CONFIG = {
  durationMs: 1550,
  curve: 1.9,
  overviewDurationMs: 1150,
  overviewCurve: 1.45,
} as const;

/**
 * SINGLE CONFIGURATION SOURCE FOR FACULTY COORDINATES IN ALGECIRAS.
 * Adjust `lat` / `lng` here if any campus entrance needs millimeter precision.
 */
export const FACULTY_MAP_LOCATIONS: readonly FacultyMapLocation[] = [
  {
    id: 'etsia',
    canonicalValue: 'ETSIA (Ingeniería)',
    shortName: 'ETSI',
    displayName: 'Escuela Técnica Superior de Ingeniería de Algeciras',
    // Verified UCA coordinate (Av. Ramón Puyol / Campus Bahía de Algeciras)
    coordinates: {
      lat: 36.136825,
      lng: -5.453497,
    },
    needsCoordinateReview: false,
    accentColor: '#2563EB',
    accentLight: '#60A5FA',
    camera: {
      zoom: 17.2,
      pitch: 62,
      bearing: 26,
    },
  },
  {
    id: 'enfermeria',
    canonicalValue: 'Enfermería (Getares)',
    shortName: 'Enfermería',
    displayName: 'Facultad de Enfermería',
    // Verified UCA coordinate (zona Hospital Punta de Europa / San García)
    coordinates: {
      lat: 36.11202,
      lng: -5.445,
    },
    needsCoordinateReview: false,
    accentColor: '#047857',
    accentLight: '#34D399',
    camera: {
      zoom: 17.2,
      pitch: 60,
      bearing: -24,
    },
  },
  {
    id: 'derecho',
    canonicalValue: 'Derecho / ADE',
    shortName: 'Derecho',
    displayName: 'Facultad de Derecho (sede Algeciras)',
    // TODO(VERIFICAR): Coordenada aproximada de la sede de Derecho en Algeciras
    // (Edificio I+D+i / Campus Tecnológico, Av. Capitán Ontañón). Ajustar aquí si cambia la entrada exacta.
    coordinates: {
      lat: 36.136332,
      lng: -5.447917,
    },
    needsCoordinateReview: true,
    accentColor: '#B45309',
    accentLight: '#FBBF24',
    camera: {
      zoom: 17.3,
      pitch: 62,
      bearing: -36,
    },
  },
] as const;

export function findFacultyMapLocation(
  canonicalOrRaw?: string | null
): FacultyMapLocation | undefined {
  if (!canonicalOrRaw) return undefined;
  const lower = canonicalOrRaw.toLowerCase();
  if (lower.includes('enferm') || lower.includes('getares')) {
    return FACULTY_MAP_LOCATIONS.find((f) => f.id === 'enfermeria');
  }
  if (
    lower.includes('derecho') ||
    lower.includes('rrll') ||
    lower.includes('ade') ||
    lower.includes('relaciones')
  ) {
    return FACULTY_MAP_LOCATIONS.find((f) => f.id === 'derecho');
  }
  if (lower.includes('etsi') || lower.includes('ingenier')) {
    return FACULTY_MAP_LOCATIONS.find((f) => f.id === 'etsia');
  }
  return undefined;
}
