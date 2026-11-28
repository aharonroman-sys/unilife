import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Circle,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';
import {
  ALGECIRAS_CENTER,
  computeDistanceMeters,
  formatDistance,
  GOOGLE_MAPS_API_KEY,
  isValidCoordinates,
  type LatLngPoint,
} from '../lib/maps';
import type { HousingListing } from '../types/unilife';

export interface PerimeterSearchCenter {
  label: string;
  lat: number;
  lng: number;
}

interface HousingPerimeterMapProps {
  listings: HousingListing[];
  searchCenter: PerimeterSearchCenter | null;
  radiusKm: number;
  geometryLib?: google.maps.GeometryLibrary | null;
  onUpdateSearchCenter?: (center: PerimeterSearchCenter) => void;
  onFocusCard?: (housingId: string) => void;
}

function PerimeterViewportSync({
  searchCenter,
  radiusKm,
  plottedPoints,
}: {
  searchCenter: PerimeterSearchCenter | null;
  radiusKm: number;
  plottedPoints: LatLngPoint[];
}) {
  const map = useMap('housing-perimeter-map');

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;

    if (searchCenter) {
      const latDelta = radiusKm / 111.32;
      const lngDelta =
        radiusKm / (111.32 * Math.max(0.2, Math.cos((searchCenter.lat * Math.PI) / 180)));
      const bounds = new google.maps.LatLngBounds(
        { lat: searchCenter.lat - latDelta, lng: searchCenter.lng - lngDelta },
        { lat: searchCenter.lat + latDelta, lng: searchCenter.lng + lngDelta }
      );
      map.fitBounds(bounds, 36);
      return;
    }

    if (plottedPoints.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      plottedPoints.forEach((p) => bounds.extend(p));
      if (plottedPoints.length === 1) {
        map.panTo(plottedPoints[0]);
        map.setZoom(15);
      } else {
        map.fitBounds(bounds, 48);
      }
    } else {
      map.panTo(ALGECIRAS_CENTER);
      map.setZoom(14);
    }
  }, [map, searchCenter, radiusKm, plottedPoints]);

  return null;
}

export function HousingPerimeterMap({
  listings,
  searchCenter,
  radiusKm,
  geometryLib,
  onUpdateSearchCenter,
  onFocusCard,
}: HousingPerimeterMapProps) {
  const apiStatus = useApiLoadingStatus();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [markerRefs, setMarkerRefs] = useState<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});

  const geotaggedListings = listings.filter((item) =>
    isValidCoordinates(item.lat, item.lng)
  );
  const plottedPoints: LatLngPoint[] = geotaggedListings.map((item) => ({
    lat: item.lat as number,
    lng: item.lng as number,
  }));

  const selectedItem =
    geotaggedListings.find((item) => item.id === selectedId) || null;

  useEffect(() => {
    if (selectedId && !selectedItem) {
      setSelectedId(null);
    }
  }, [selectedId, selectedItem]);

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6 text-center text-sm text-slate-600">
        Configura <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_GOOGLE_MAPS_API_KEY</code> para visualizar el mapa interactivo de perímetro en Algeciras.
      </div>
    );
  }

  if (
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="bg-amber-50 rounded-2xl border border-amber-200 p-5 mb-6 text-center text-xs sm:text-sm text-amber-900">
        No se pudo cargar Google Maps en este momento. El listado de pisos sigue funcionando con cálculo de distancias exacto.
      </div>
    );
  }

  const distanceToSelected =
    selectedItem && searchCenter
      ? computeDistanceMeters(
          searchCenter,
          { lat: selectedItem.lat as number, lng: selectedItem.lng as number },
          geometryLib
        )
      : null;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-6 shadow-xs">
      <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>
            {searchCenter ? (
              <>
                Perímetro de <strong className="text-slate-900">{radiusKm} km</strong> alrededor de{' '}
                <strong className="text-slate-900">{searchCenter.label}</strong>
              </>
            ) : (
              'Mostrando anuncios con ubicación exacta en Algeciras'
            )}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
          {geotaggedListings.length}{' '}
          {geotaggedListings.length === 1 ? 'anuncio geolocalizado' : 'anuncios geolocalizados'}
          {onUpdateSearchCenter ? ' · Toca el mapa para mover el centro' : ''}
        </span>
      </div>

      <div className="h-[340px] sm:h-[390px] w-full relative bg-slate-100">
        <GoogleMap
          id="housing-perimeter-map"
          mapId="DEMO_MAP_ID"
          defaultCenter={
            searchCenter
              ? { lat: searchCenter.lat, lng: searchCenter.lng }
              : ALGECIRAS_CENTER
          }
          defaultZoom={14}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(e) => {
            setSelectedId(null);
            if (!onUpdateSearchCenter || !e.detail.latLng) return;
            const ll = e.detail.latLng;
            onUpdateSearchCenter({
              label: `Zona marcada (${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)})`,
              lat: Number(ll.lat.toFixed(6)),
              lng: Number(ll.lng.toFixed(6)),
            });
          }}
        >
          <PerimeterViewportSync
            searchCenter={searchCenter}
            radiusKm={radiusKm}
            plottedPoints={plottedPoints}
          />

          {searchCenter && (
            <>
              <Circle
                center={{ lat: searchCenter.lat, lng: searchCenter.lng }}
                radius={radiusKm * 1000}
                strokeColor="#2563EB"
                strokeOpacity={0.85}
                strokeWeight={2}
                fillColor="#3B82F6"
                fillOpacity={0.14}
                clickable={false}
              />
              <AdvancedMarker
                position={{ lat: searchCenter.lat, lng: searchCenter.lng }}
                draggable={Boolean(onUpdateSearchCenter)}
                title={`Centro de búsqueda: ${searchCenter.label}`}
                zIndex={50}
                onDragEnd={(e) => {
                  if (!onUpdateSearchCenter || !e.latLng) return;
                  const lat = e.latLng.lat();
                  const lng = e.latLng.lng();
                  onUpdateSearchCenter({
                    label: `Zona marcada (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
                    lat: Number(lat.toFixed(6)),
                    lng: Number(lng.toFixed(6)),
                  });
                }}
              >
                <Pin
                  background="#0F172A"
                  borderColor="#020617"
                  glyphColor="#FFFFFF"
                  glyphText="🎯"
                  scale={1.15}
                />
              </AdvancedMarker>
            </>
          )}

          {geotaggedListings.map((item) => {
            const pos = { lat: item.lat as number, lng: item.lng as number };
            const isOffering = item.type === 'offering';
            const isSelected = selectedId === item.id;
            return (
              <AdvancedMarker
                key={item.id}
                ref={(el) => {
                  if (markerRefs[item.id] !== el) {
                    setMarkerRefs((prev) => ({ ...prev, [item.id]: el }));
                  }
                }}
                position={pos}
                clickable
                zIndex={isSelected ? 40 : 10}
                title={item.title || `${item.name} (${item.budget}€/mes)`}
                onClick={() => setSelectedId(item.id)}
              >
                <Pin
                  background={isOffering ? '#2563EB' : '#059669'}
                  borderColor={isOffering ? '#1D4ED8' : '#047857'}
                  glyphColor="#FFFFFF"
                  glyphText={`${item.budget}€`}
                  scale={isSelected ? 1.2 : 1.05}
                />
              </AdvancedMarker>
            );
          })}

          {selectedItem && (
            <InfoWindow
              anchor={markerRefs[selectedItem.id]}
              position={{
                lat: selectedItem.lat as number,
                lng: selectedItem.lng as number,
              }}
              onCloseClick={() => setSelectedId(null)}
              headerContent={
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {selectedItem.type === 'offering' && selectedItem.title
                    ? selectedItem.title
                    : `${selectedItem.name}, ${selectedItem.age} años`}
                </span>
              }
            >
              <div className="max-w-[220px] space-y-1.5 text-xs text-slate-600 pr-1">
                <p className="font-semibold text-[#2563EB] tabular-nums">
                  {selectedItem.type === 'seeking' ? 'Presupuesto máx ' : ''}
                  {selectedItem.budget}€/mes
                  {distanceToSelected !== null
                    ? ` · a ${formatDistance(distanceToSelected)}`
                    : ''}
                </p>
                <p className="text-slate-700 line-clamp-2">
                  {selectedItem.locationName || selectedItem.barrio}
                </p>
                <p className="text-[11px] text-slate-500">
                  {selectedItem.name} · {selectedItem.faculty}
                </p>
                {onFocusCard && (
                  <button
                    type="button"
                    onClick={() => {
                      onFocusCard(selectedItem.id);
                      setSelectedId(null);
                    }}
                    className="mt-1 inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <span>Ver anuncio</span>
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
