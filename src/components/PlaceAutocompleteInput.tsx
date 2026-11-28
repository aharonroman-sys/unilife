import React, { useEffect, useId, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, X } from 'lucide-react';
import {
  ALGECIRAS_CENTER,
  dispatchQuotaExceeded,
  GOOGLE_MAPS_API_KEY,
  isQuotaError,
  type LatLngPoint,
} from '../lib/maps';

export interface SelectedPlaceResult {
  label: string;
  location: LatLngPoint;
}

interface PlaceAutocompleteInputProps {
  value: string;
  onInputChange?: (value: string) => void;
  onPlaceSelect: (place: SelectedPlaceResult) => void;
  onClear?: () => void;
  placeholder?: string;
  disabled?: boolean;
  biasCenter?: LatLngPoint;
  className?: string;
}

export function PlaceAutocompleteInput({
  value,
  onInputChange,
  onPlaceSelect,
  onClear,
  placeholder = 'Buscar calle, facultad o zona en Algeciras...',
  disabled = false,
  biasCenter = ALGECIRAS_CENTER,
  className = '',
}: PlaceAutocompleteInputProps) {
  const placesLib = useMapsLibrary('places');
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingPlace, setIsFetchingPlace] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!placesLib || !GOOGLE_MAPS_API_KEY || disabled) return;

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    // Do not re-query if user hasn't edited away from externally selected value
    if (trimmed === value.trim() && !isOpen) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }

        setIsLoading(true);
        const request: google.maps.places.AutocompleteRequest = {
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['es'],
          locationBias: {
            center: biasCenter,
            radius: 15000,
          },
        };

        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        if (cancelled) return;
        const list = Array.isArray(res?.suggestions) ? res.suggestions : [];
        setSuggestions(list);
        setIsOpen(list.length > 0);
      } catch (err) {
        if (!cancelled) {
          setSuggestions([]);
          if (isQuotaError(err)) {
            dispatchQuotaExceeded();
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, query, value, disabled, isOpen, biasCenter]);

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;

    setIsFetchingPlace(true);
    setIsOpen(false);

    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });

      const loc = place.location;
      if (!loc) {
        setIsFetchingPlace(false);
        return;
      }

      const label =
        place.formattedAddress ||
        place.displayName ||
        suggestion.placePrediction.text?.text ||
        query;

      const coords: LatLngPoint = {
        lat: loc.lat(),
        lng: loc.lng(),
      };

      setQuery(label);
      onInputChange?.(label);
      onPlaceSelect({ label, location: coords });

      // Reset session token after fetchFields consumes the session
      sessionTokenRef.current = null;
      setSuggestions([]);
    } catch (err) {
      if (isQuotaError(err)) {
        dispatchQuotaExceeded();
      }
    } finally {
      setIsFetchingPlace(false);
    }
  };

  const handleClearClick = () => {
    setQuery('');
    setSuggestions([]);
    setIsOpen(false);
    sessionTokenRef.current = null;
    onInputChange?.('');
    onClear?.();
  };

  const hasMapsKey = Boolean(GOOGLE_MAPS_API_KEY);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none shrink-0" />
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          disabled={disabled || !hasMapsKey}
          value={query}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            onInputChange?.(next);
            if (next.trim().length >= 2) {
              setIsOpen(true);
            } else {
              setIsOpen(false);
              setSuggestions([]);
            }
          }}
          placeholder={
            hasMapsKey
              ? placeholder
              : 'Configura VITE_GOOGLE_MAPS_API_KEY para autocompletar direcciones'
          }
          className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
        />

        {isLoading || isFetchingPlace ? (
          <Loader2 className="w-4 h-4 text-[#2563EB] animate-spin absolute right-3 pointer-events-none" />
        ) : (
          query && (
            <button
              type="button"
              onClick={handleClearClick}
              aria-label="Limpiar búsqueda de ubicación"
              className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </div>

      {isOpen && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-slate-100"
        >
          {suggestions.map((s, idx) => {
            const mainText = s.placePrediction?.mainText?.text;
            const secondaryText = s.placePrediction?.secondaryText?.text;
            const fullText = s.placePrediction?.text?.text || 'Ubicación';
            return (
              <li
                key={s.placePrediction?.placeId || idx}
                role="option"
                aria-selected={false}
              >
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(s)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/70 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                      {mainText || fullText}
                    </p>
                    {secondaryText && (
                      <p className="text-[11px] text-slate-500 truncate">{secondaryText}</p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
