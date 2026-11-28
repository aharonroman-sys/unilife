import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';
import {
  ALGECIRAS_CENTER,
  GOOGLE_MAPS_API_KEY,
  isValidCoordinates,
  type LatLngPoint,
} from '../lib/maps';
import type { LocalSpot } from '../types/unilife';

interface SpotsMapProps {
  spots: LocalSpot[];
  onFocusCard?: (spotId: string) => void;
}

function SpotsViewportSync({ points }: { points: LatLngPoint[] }) {
  const map = useMap('spots-guide-map');

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    if (points.length === 0) {
      map.panTo(ALGECIRAS_CENTER);
      map.setZoom(14);
      return;
    }
    if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(16);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 48);
  }, [map, points]);

  return null;
}

export function SpotsMap({ spots, onFocusCard }: SpotsMapProps) {
  const apiStatus = useApiLoadingStatus();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [markerRefs, setMarkerRefs] = useState<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});

  const geotaggedSpots = spots.filter((s) => isValidCoordinates(s.lat, s.lng));
  const points: LatLngPoint[] = geotaggedSpots.map((s) => ({
    lat: s.lat as number,
    lng: s.lng as number,
  }));

  const selectedSpot = geotaggedSpots.find((s) => s.id === selectedId) || null;

  useEffect(() => {
    if (selectedId && !selectedSpot) {
      setSelectedId(null);
    }
  }, [selectedId, selectedSpot]);

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6 text-center text-sm text-slate-600">
        Configura <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_GOOGLE_MAPS_API_KEY</code> para visualizar el mapa de la guía en Algeciras.
      </div>
    );
  }

  if (
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="bg-amber-50 rounded-2xl border border-amber-200 p-5 mb-6 text-center text-xs sm:text-sm text-amber-900">
        No se pudo cargar el mapa en este momento. Los sitios recomendados siguen visibles abajo.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-6 shadow-xs">
      <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50/70">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
          Mapa de sitios recomendados en Algeciras
        </span>
        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
          {geotaggedSpots.length}{' '}
          {geotaggedSpots.length === 1 ? 'sitio con ubicación exacta' : 'sitios con ubicación exacta'}
        </span>
      </div>

      <div className="h-[300px] sm:h-[340px] w-full relative bg-slate-100">
        <GoogleMap
          id="spots-guide-map"
          mapId="DEMO_MAP_ID"
          defaultCenter={ALGECIRAS_CENTER}
          defaultZoom={14}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={() => setSelectedId(null)}
        >
          <SpotsViewportSync points={points} />

          {geotaggedSpots.map((spot) => {
            const isSelected = selectedId === spot.id;
            return (
              <AdvancedMarker
                key={spot.id}
                ref={(el) => {
                  if (markerRefs[spot.id] !== el) {
                    setMarkerRefs((prev) => ({ ...prev, [spot.id]: el }));
                  }
                }}
                position={{ lat: spot.lat as number, lng: spot.lng as number }}
                clickable
                zIndex={isSelected ? 40 : 10}
                title={`${spot.name} (${spot.price})`}
                onClick={() => setSelectedId(spot.id)}
              >
                <Pin
                  background="#2563EB"
                  borderColor="#1E40AF"
                  glyphColor="#FFFFFF"
                  glyphText={spot.price}
                  scale={isSelected ? 1.2 : 1.05}
                />
              </AdvancedMarker>
            );
          })}

          {selectedSpot && (
            <InfoWindow
              anchor={markerRefs[selectedSpot.id]}
              position={{
                lat: selectedSpot.lat as number,
                lng: selectedSpot.lng as number,
              }}
              onCloseClick={() => setSelectedId(null)}
              headerContent={
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {selectedSpot.name}
                </span>
              }
            >
              <div className="max-w-[220px] space-y-1.5 text-xs text-slate-600 pr-1">
                <p className="font-semibold text-[#2563EB]">
                  {selectedSpot.category} · {selectedSpot.price}
                </p>
                <p className="text-slate-700 line-clamp-2">
                  {selectedSpot.locationName || selectedSpot.barrio}
                </p>
                {onFocusCard && (
                  <button
                    type="button"
                    onClick={() => {
                      onFocusCard(selectedSpot.id);
                      setSelectedId(null);
                    }}
                    className="mt-1 inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <span>Ver recomendación</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </div>
  );
}
