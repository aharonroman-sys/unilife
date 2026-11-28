import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Compass, Loader2, MapPin, Trash2 } from 'lucide-react';
import {
  ALGECIRAS_CENTER,
  GOOGLE_MAPS_API_KEY,
  isValidCoordinates,
  requestCurrentBrowserCoordinates,
  type LatLngPoint,
} from '../lib/maps';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';

export interface PickedLocation {
  locationName: string;
  lat: number;
  lng: number;
}

interface LocationPickerMapProps {
  value: PickedLocation | null;
  onChange: (next: PickedLocation | null) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  mapIdKey?: string;
}

function PickerCameraController({ center }: { center: LatLngPoint | null }) {
  const map = useMap('location-picker-map');

  useEffect(() => {
    if (!map || !center) return;
    map.panTo(center);
    const currentZoom = map.getZoom() ?? 13;
    if (currentZoom < 15) {
      map.setZoom(15);
    }
  }, [map, center]);

  return null;
}

export function LocationPickerMap({
  value,
  onChange,
  onNotify,
}: LocationPickerMapProps) {
  const apiStatus = useApiLoadingStatus();
  const [searchText, setSearchText] = useState(value?.locationName || '');
  const [locatingGps, setLocatingGps] = useState(false);

  useEffect(() => {
    setSearchText(value?.locationName || '');
  }, [value?.locationName]);

  const hasPin = Boolean(value && isValidCoordinates(value.lat, value.lng));
  const pinCenter: LatLngPoint = hasPin
    ? { lat: value!.lat, lng: value!.lng }
    : ALGECIRAS_CENTER;

  const handleUseCurrentGps = async () => {
    setLocatingGps(true);
    try {
      const coords = await requestCurrentBrowserCoordinates();
      const next: PickedLocation = {
        locationName: searchText.trim() || 'Mi ubicación actual (GPS)',
        lat: coords.lat,
        lng: coords.lng,
      };
      setSearchText(next.locationName);
      onChange(next);
      onNotify?.('Ubicación fijada con tu GPS', 'success');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo acceder al GPS. Permite el permiso de ubicación o marca el punto en el mapa.';
      onNotify?.(message, 'error');
    } finally {
      setLocatingGps(false);
    }
  };

  const handlePointChange = (lat: number, lng: number, fallbackLabel?: string) => {
    const nextLabel =
      fallbackLabel ??
      (searchText.trim() ||
        `Punto marcado en Algeciras (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    setSearchText(nextLabel);
    onChange({
      locationName: nextLabel.slice(0, 160),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    });
  };

  const canRenderMap =
    Boolean(GOOGLE_MAPS_API_KEY) &&
    apiStatus !== APILoadingStatus.FAILED &&
    apiStatus !== APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>Ubicación exacta para búsqueda por cercanía (opcional)</span>
        </label>
        {hasPin && (
          <button
            type="button"
            onClick={() => {
              setSearchText('');
              onChange(null);
            }}
            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            Quitar
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <PlaceAutocompleteInput
          className="flex-1"
          value={searchText}
          onInputChange={(text) => {
            setSearchText(text);
            if (hasPin && value) {
              onChange({
                ...value,
                locationName: text.slice(0, 160),
              });
            }
          }}
          onPlaceSelect={({ label, location }) => {
            setSearchText(label);
            onChange({
              locationName: label.slice(0, 160),
              lat: Number(location.lat.toFixed(6)),
              lng: Number(location.lng.toFixed(6)),
            });
          }}
          onClear={() => {
            setSearchText('');
            onChange(null);
          }}
          placeholder="Busca calle, Av. España, ETSIA, plaza..."
        />

        <button
          type="button"
          onClick={handleUseCurrentGps}
          disabled={locatingGps}
          className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
        >
          {locatingGps ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
          ) : (
            <Compass className="w-3.5 h-3.5 text-[#2563EB]" />
          )}
          <span>Usar mi GPS</span>
        </button>
      </div>

      {canRenderMap ? (
        <div className="h-52 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
          <GoogleMap
            id="location-picker-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={pinCenter}
            defaultZoom={hasPin ? 15 : 14}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(e) => {
              const ll = e.detail.latLng;
              if (!ll) return;
              handlePointChange(ll.lat, ll.lng);
            }}
          >
            <PickerCameraController center={hasPin ? pinCenter : null} />
            {hasPin && (
              <AdvancedMarker
                position={pinCenter}
                draggable
                title="Arrastra para ajustar la ubicación exacta"
                onDragEnd={(e) => {
                  const ll = e.latLng;
                  if (!ll) return;
                  handlePointChange(ll.lat(), ll.lng());
                }}
              >
                <Pin background="#2563EB" borderColor="#1E40AF" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">
          {!GOOGLE_MAPS_API_KEY
            ? 'El mapa interactivo aparecerá en cuanto esté configurada la clave de Google Maps. Aún puedes fijar tu ubicación con el botón GPS.'
            : 'El mapa no está disponible temporalmente. Puedes fijar tus coordenadas con "Usar mi GPS".'}
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        {hasPin
          ? `Ubicación guardada: ${value!.locationName || 'Punto seleccionado'} (${value!.lat.toFixed(4)}, ${value!.lng.toFixed(4)}). Puedes tocar o arrastrar el pin en el mapa para ajustar.`
          : 'Busca una dirección arriba, pulsa en el mapa para soltar el pin o usa tu GPS.'}
      </p>
    </div>
  );
}
