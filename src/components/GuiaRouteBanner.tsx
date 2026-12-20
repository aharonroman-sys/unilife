import { useState, type CSSProperties } from 'react';
import { Compass, Map as MapIcon, RotateCcw } from 'lucide-react';
import { GOOGLE_MAPS_API_KEY } from '../lib/maps';

interface GuiaRouteBannerProps {
  showMap: boolean;
  onToggleMap: () => void;
}

const WAYPOINTS = [
  { id: 'etsia', label: 'Campus ETSIA', x: 74, y: 122, delay: '0.15s', color: '#2563EB' },
  { id: 'biblioteca', label: 'Cafeterías & Copisterías', x: 245, y: 74, delay: '0.75s', color: '#0EA5E9' },
  { id: 'plaza-alta', label: 'Plaza Alta · Bares', x: 435, y: 108, delay: '1.35s', color: '#F59E0B' },
  { id: 'getares', label: 'Getares · Ocio', x: 615, y: 54, delay: '1.95s', color: '#10B981' },
] as const;

const ROUTE_PATH = 'M 74 122 C 135 120, 175 64, 245 74 C 318 85, 368 122, 435 108 C 505 94, 545 56, 615 54';

export function GuiaRouteBanner({ showMap, onToggleMap }: GuiaRouteBannerProps) {
  const [replayKey, setReplayKey] = useState(0);
  const hasMaps = Boolean(GOOGLE_MAPS_API_KEY);

  return (
    <div className="mb-4 sm:mb-6 rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-3.5 sm:px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-500/12 text-[#2563EB] flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              Ruta Universitaria por Algeciras · De clase al tardeo
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Trazado directo entre campus, zonas de estudio, tapas y bares recomendados.
            </p>
          </div>
        </div>

        <div className={`${hasMaps ? 'grid grid-cols-2' : 'flex'} sm:flex items-center gap-2 shrink-0 w-full sm:w-auto`}>
          <button
            type="button"
            onClick={() => setReplayKey((k) => k + 1)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Trazar de nuevo</span>
          </button>
          {hasMaps && (
            <button
              type="button"
              onClick={onToggleMap}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                showMap
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-white text-[#2563EB] border-blue-200 hover:bg-blue-50'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{showMap ? 'Ocultar mapa' : 'Ver mapa'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative bg-slate-50/75 px-2 sm:px-5 py-2.5 sm:py-3">
        <svg
          key={replayKey}
          viewBox="0 0 690 165"
          role="img"
          aria-label="Animación de mapa trazando la ruta universitaria por Algeciras"
          className="w-full h-36 sm:h-44 select-none"
        >
          <defs>
            <linearGradient id="unilifeRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="52%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
            <pattern id="unilifeMapGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.08"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          {/* Subtle Cartographic Street Grid */}
          <rect width="690" height="165" rx="14" fill="url(#unilifeMapGrid)" className="text-slate-400" />
          <path
            d="M 20 42 L 670 36 M 30 98 L 665 112 M 130 12 L 155 154 M 335 12 L 320 154 M 520 12 L 548 154"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.1"
            strokeWidth="2"
            strokeLinecap="round"
            className="text-slate-400"
          />

          {/* Ghost Road Track */}
          <path
            d={ROUTE_PATH}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray="6 8"
            className="text-slate-400"
          />

          {/* Animated Drawn Path */}
          <path
            d={ROUTE_PATH}
            fill="none"
            stroke="url(#unilifeRouteGrad)"
            strokeWidth="4.5"
            strokeLinecap="round"
            className="animate-map-route-draw"
            style={{ '--route-len': 720 } as CSSProperties}
          />

          {/* Travelling Waypoint Marker */}
          <g className="text-[#2563EB]">
            <circle r="6" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2.5">
              <animateMotion dur="2.4s" repeatCount="1" fill="freeze" path={ROUTE_PATH} />
            </circle>
          </g>

          {/* Waypoint Pins & Labels */}
          {WAYPOINTS.map((wp) => (
            <g
              key={wp.id}
              className="animate-map-pin-pop"
              style={{ '--pin-delay': wp.delay } as CSSProperties}
            >
              <circle cx={wp.x} cy={wp.y} r="10" fill={wp.color} fillOpacity="0.18" />
              <circle cx={wp.x} cy={wp.y} r="5.5" fill={wp.color} stroke="#FFFFFF" strokeWidth="2" />
              <rect
                x={wp.x - 56}
                y={wp.y > 90 ? wp.y + 14 : wp.y - 31}
                width="112"
                height="20"
                rx="6"
                fill="var(--bg-card)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={wp.x}
                y={wp.y > 90 ? wp.y + 27 : wp.y - 18}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill="var(--text-primary)"
              >
                {wp.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
