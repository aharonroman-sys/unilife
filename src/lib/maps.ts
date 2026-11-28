export interface LatLngPoint {
  lat: number;
  lng: number;
}

export const GOOGLE_MAPS_API_KEY: string = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
  (typeof __GOOGLE_MAPS_API_KEY__ !== 'undefined' ? __GOOGLE_MAPS_API_KEY__ : '')
).trim();

// Standard viewport default center for Algeciras (Campus Bahía de Algeciras area)
export const ALGECIRAS_CENTER: LatLngPoint = {
  lat: 36.1315,
  lng: -5.448,
};

export const PERIMETER_OPTIONS_KM = [0.5, 1, 2, 3, 5, 10] as const;

export function isValidCoordinates(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isQuotaError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '').toUpperCase();
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? String((err as { status?: unknown }).status).toUpperCase()
      : '';
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code).toUpperCase()
      : '';

  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OVERQUOTAMAPERROR') ||
    msg.includes('QUOTAEXCEEDEDERROR') ||
    msg.includes('429') ||
    status === 'RESOURCE_EXHAUSTED' ||
    status === 'OVER_QUERY_LIMIT' ||
    code === 'RESOURCE_EXHAUSTED' ||
    code === '429'
  );
}

export function dispatchQuotaExceeded(): void {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

export function computeDistanceMeters(
  a: LatLngPoint,
  b: LatLngPoint,
  geometryLib?: google.maps.GeometryLibrary | null
): number {
  if (geometryLib?.spherical && typeof google.maps !== 'undefined' && google.maps.LatLng) {
    try {
      return geometryLib.spherical.computeDistanceBetween(
        new google.maps.LatLng(a.lat, a.lng),
        new google.maps.LatLng(b.lat, b.lng)
      );
    } catch {
      // Fallback to Haversine below
    }
  }

  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`;
  }
  const km = meters / 1000;
  return `${km.toFixed(km >= 10 ? 0 : 1).replace('.', ',')} km`;
}

export async function requestCurrentBrowserCoordinates(): Promise<LatLngPoint> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Tu navegador no admite geolocalización.');
  }

  const getPos = (options: PositionOptions) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

  try {
    const pos = await getPos({
      enableHighAccuracy: true,
      timeout: 5500,
      maximumAge: 30000,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(6)),
      lng: Number(pos.coords.longitude.toFixed(6)),
    };
  } catch (err) {
    const geoErr = err as GeolocationPositionError | undefined;
    // If high-accuracy GPS failed due to unavailable/timeout (codes 2 or 3), fall back to Wi-Fi/network accuracy
    if (geoErr && (geoErr.code === 2 || geoErr.code === 3)) {
      try {
        const fallbackPos = await getPos({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 120000,
        });
        return {
          lat: Number(fallbackPos.coords.latitude.toFixed(6)),
          lng: Number(fallbackPos.coords.longitude.toFixed(6)),
        };
      } catch (fallbackErr) {
        const fbCode = (fallbackErr as GeolocationPositionError | undefined)?.code;
        if (fbCode === 1) {
          throw new Error(
            'Permiso de ubicación denegado. Actívalo en tu navegador o toca un punto en el mapa.'
          );
        }
        throw new Error(
          'No pudimos detectar tu señal de ubicación. Toca un punto en el mapa o busca una calle.'
        );
      }
    }

    if (geoErr?.code === 1) {
      throw new Error(
        'Permiso de ubicación denegado. Actívalo en tu navegador o marca tu zona en el mapa.'
      );
    }

    throw new Error(
      'No se pudo obtener tu ubicación. Toca un punto en el mapa o busca una calle.'
    );
  }
}
