import React from 'react';
import { DEFAULT_AVATAR_CONFIG, getGestureCatalogItem, normalizeAvatarConfig } from '../../data/avatarCatalog';
import type { AvatarConfig, AvatarGestureId } from '../../types/unilife';

interface AvatarPortraitSvgProps {
  config?: Partial<AvatarConfig> | null;
  gestureId?: AvatarGestureId;
  showGestureBadge?: boolean;
  className?: string;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return '#334155';
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function AvatarPortraitSvg({
  config,
  gestureId,
  showGestureBadge = true,
  className = 'w-full h-full',
}: AvatarPortraitSvgProps) {
  const c = normalizeAvatarConfig(config || DEFAULT_AVATAR_CONFIG);
  const gradId = React.useId().replace(/:/g, '');
  const hairGradId = `hg_${gradId}`;
  const bgGradId = `bg_${gradId}`;
  const skinShadow = shadeHex(c.pielColor, 0.86);
  const hairDark = shadeHex(c.peloColor, 0.78);
  const shirtDark = shadeHex(c.ropaColor, 0.78);
  const gestureMeta = getGestureCatalogItem(gestureId || c.gestoEquipadoId);

  const bgColors =
    c.fondoEscena === 'vip_gold'
      ? ['#2A1B08', '#0F172A']
      : c.fondoEscena === 'campus_sunset'
      ? ['#1E3A8A', '#0F172A']
      : ['#4C1D95', '#0F172A'];

  const headPath =
    c.cabezaTipo === 'round'
      ? 'M 54 92 C 54 50, 146 50, 146 92 C 146 134, 128 152, 100 152 C 72 152, 54 134, 54 92 Z'
      : c.cabezaTipo === 'square'
      ? 'M 56 88 C 56 50, 144 50, 144 88 L 142 128 C 141 144, 122 152, 100 152 C 78 152, 59 144, 58 128 Z'
      : c.cabezaTipo === 'chubby'
      ? 'M 52 94 C 52 50, 148 50, 148 94 C 150 132, 134 154, 100 154 C 66 154, 50 132, 52 94 Z'
      : 'M 56 88 C 56 48, 144 48, 144 88 C 144 128, 124 153, 100 153 C 76 153, 56 128, 56 88 Z';

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 200 200"
        className="w-full h-full select-none"
      >
        <defs>
          <radialGradient id={bgGradId} cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor={bgColors[0]} />
            <stop offset="100%" stopColor={bgColors[1]} />
          </radialGradient>
          <linearGradient id={hairGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={c.peloColor} />
            <stop offset="60%" stopColor={c.peloColor} />
            <stop offset="100%" stopColor={c.peloDegradadoColor || c.peloColor} />
          </linearGradient>
        </defs>

        <rect width="200" height="200" fill={`url(#${bgGradId})`} />

        {/* Back hair */}
        {(c.peloId === 'long' || c.peloId === 'wolfcut') && (
          <path
            d="M 48 86 C 46 42, 154 42, 152 86 L 158 164 C 158 170, 140 172, 134 166 L 134 140 L 66 140 L 66 166 C 60 172, 42 170, 42 164 Z"
            fill={`url(#${hairGradId})`}
          />
        )}
        {c.peloId === 'bob' && (
          <path
            d="M 48 88 C 48 42, 152 42, 152 88 L 154 134 C 152 142, 138 144, 134 136 L 66 136 C 62 144, 48 142, 46 134 Z"
            fill={`url(#${hairGradId})`}
          />
        )}
        {c.peloId === 'ponytail' && (
          <path
            d="M 136 74 C 166 72, 174 114, 160 144 C 154 134, 152 114, 142 98 Z"
            fill={`url(#${hairGradId})`}
          />
        )}
        {c.peloId === 'bun' && <circle cx="100" cy="36" r="20" fill={`url(#${hairGradId})`} />}
        {c.peloId === 'curly' && (
          <g fill={`url(#${hairGradId})`}>
            <circle cx="60" cy="64" r="18" />
            <circle cx="80" cy="48" r="20" />
            <circle cx="104" cy="45" r="21" />
            <circle cx="126" cy="52" r="19" />
            <circle cx="142" cy="68" r="17" />
          </g>
        )}

        {/* Outfit */}
        <path
          d="M 38 202 C 40 166, 68 156, 100 156 C 132 156, 160 166, 162 202 Z"
          fill={c.ropaColor}
        />
        {c.ropaId === 'varsity_uca' && (
          <>
            <path d="M 38 202 C 40 176, 54 164, 70 160 L 66 202 Z" fill="#F8FAFC" />
            <path d="M 162 202 C 160 176, 146 164, 130 160 L 134 202 Z" fill="#F8FAFC" />
            <line x1="100" y1="164" x2="100" y2="200" stroke="#F8FAFC" strokeWidth="3" />
          </>
        )}
        <path d="M 78 156 Q 100 174 122 156 L 116 164 Q 100 180 84 164 Z" fill={shirtDark} />

        {/* Neck & Ears */}
        <rect x="86" y="138" width="28" height="24" rx="12" fill={skinShadow} />
        <ellipse cx="53" cy="100" rx="8" ry="12" fill={c.pielColor} stroke={skinShadow} strokeWidth="1.5" />
        <ellipse cx="147" cy="100" rx="8" ry="12" fill={c.pielColor} stroke={skinShadow} strokeWidth="1.5" />

        {/* Earrings */}
        {c.accesoriosIds.includes('pendientes_aro') && (
          <g fill="none" stroke="#E2E8F0" strokeWidth="2.4">
            <circle cx="51" cy="113" r="5" />
            <circle cx="149" cy="113" r="5" />
          </g>
        )}
        {c.accesoriosIds.includes('pendientes_estrella') && (
          <circle cx="51" cy="113" r="3.5" fill="#FBBF24" />
        )}

        {/* Head */}
        <path d={headPath} fill={c.pielColor} stroke={skinShadow} strokeWidth="1.5" />

        {/* Facial Hair */}
        {c.barbaTipo === 'stubble' && (
          <path
            d="M 62 114 C 64 138, 80 151, 100 151 C 120 151, 136 138, 138 114 C 134 124, 120 132, 100 132 C 80 132, 66 124, 62 114 Z"
            fill={c.peloColor}
            opacity="0.3"
          />
        )}
        {c.barbaTipo === 'goatee' && (
          <path
            d="M 86 134 C 86 146, 94 152, 100 152 C 106 152, 114 146, 114 134 C 108 139, 92 139, 86 134 Z"
            fill={c.peloColor}
          />
        )}
        {c.barbaTipo === 'full' && (
          <path
            d="M 59 110 C 60 140, 78 153, 100 153 C 122 153, 140 140, 141 110 C 134 123, 118 130, 100 130 C 82 130, 66 123, 59 110 Z"
            fill={c.peloColor}
            opacity="0.88"
          />
        )}

        {/* Nose & Mouth */}
        <path d="M 96 108 Q 100 113 104 108" fill="none" stroke={skinShadow} strokeWidth="2.8" strokeLinecap="round" />
        {c.bocaTipo === 'grin' ? (
          <path d="M 83 121 Q 100 139 117 121 Z" fill="#FFFFFF" stroke="#47281E" strokeWidth="2" />
        ) : c.bocaTipo === 'neutral' ? (
          <line x1="88" y1="125" x2="112" y2="125" stroke="#47281E" strokeWidth="2.8" strokeLinecap="round" />
        ) : (
          <path d="M 85 123 Q 100 134 115 123" fill="none" stroke="#47281E" strokeWidth="3" strokeLinecap="round" />
        )}

        {/* Eyes */}
        <g>
          {c.ojosTipo === 'happy' ? (
            <>
              <path d="M 70 95 Q 78 86 86 95" fill="none" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <path d="M 114 95 Q 122 86 130 95" fill="none" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse
                cx="78"
                cy="94"
                rx={c.ojosTipo === 'almond' ? 7.5 : c.ojosTipo === 'sparkle' ? 6.8 : 6}
                ry={c.ojosTipo === 'sparkle' ? 8.8 : c.ojosTipo === 'chill' || c.ojosTipo === 'cool' ? 5.2 : c.ojosTipo === 'almond' ? 5.6 : 7.5}
                transform={c.ojosTipo === 'almond' ? 'rotate(-10 78 94)' : undefined}
                fill="#FFFFFF"
              />
              <ellipse
                cx="122"
                cy="94"
                rx={c.ojosTipo === 'almond' ? 7.5 : c.ojosTipo === 'sparkle' ? 6.8 : 6}
                ry={c.ojosTipo === 'sparkle' ? 8.8 : c.ojosTipo === 'chill' || c.ojosTipo === 'cool' ? 5.2 : c.ojosTipo === 'almond' ? 5.6 : 7.5}
                transform={c.ojosTipo === 'almond' ? 'rotate(10 122 94)' : undefined}
                fill="#FFFFFF"
              />
              <circle cx="78" cy="94" r={c.ojosTipo === 'sparkle' ? 4.8 : 4.1} fill={c.ojosColor} />
              <circle cx="122" cy="94" r={c.ojosTipo === 'sparkle' ? 4.8 : 4.1} fill={c.ojosColor} />
              <circle cx="79.5" cy="92" r="1.6" fill="#FFFFFF" />
              <circle cx="123.5" cy="92" r="1.6" fill="#FFFFFF" />
              {(c.ojosTipo === 'chill' || c.ojosTipo === 'cool') && (
                <>
                  <path d="M 70 91 L 86 92" stroke={c.pielColor} strokeWidth="4.5" strokeLinecap="round" />
                  <path d="M 114 92 L 130 91" stroke={c.pielColor} strokeWidth="4.5" strokeLinecap="round" />
                </>
              )}
            </>
          )}
        </g>

        {/* Brows */}
        <g fill="none" stroke={hairDark} strokeWidth={c.cejasTipo === 'thick' ? '4.5' : '3'} strokeLinecap="round">
          <path d="M 68 80 Q 78 75 87 80" />
          <path d="M 113 80 Q 122 75 132 80" />
        </g>

        {/* Glasses */}
        {c.accesoriosIds.includes('gafas_redondas') && (
          <g fill="none" stroke="#CBD5E1" strokeWidth="2.4">
            <circle cx="78" cy="94" r="13" fill="#FFFFFF" fillOpacity="0.16" />
            <circle cx="122" cy="94" r="13" fill="#FFFFFF" fillOpacity="0.16" />
            <line x1="91" y1="94" x2="109" y2="94" />
          </g>
        )}
        {c.accesoriosIds.includes('gafas_sol') && (
          <g stroke="#0F172A" strokeWidth="2.4">
            <rect x="63" y="83" width="30" height="21" rx="7" fill="#0F172A" fillOpacity="0.9" />
            <rect x="107" y="83" width="30" height="21" rx="7" fill="#0F172A" fillOpacity="0.9" />
            <line x1="93" y1="90" x2="107" y2="90" />
          </g>
        )}

        {/* Front Hair */}
        {c.peloId !== 'bald' && c.peloId !== 'curly' && (
          <path
            d={
              c.peloId === 'spiky'
                ? 'M 53 88 C 52 56, 64 46, 72 48 L 78 30 L 94 46 L 106 26 L 116 46 L 132 34 L 134 52 C 144 56, 148 70, 147 88 C 140 68, 122 62, 100 62 C 78 62, 60 68, 53 88 Z'
                : 'M 52 90 C 50 42, 150 42, 148 90 C 138 72, 120 62, 100 60 C 80 62, 62 72, 52 90 Z'
            }
            fill={`url(#${hairGradId})`}
            opacity={c.peloId === 'buzz' ? 0.8 : 1}
          />
        )}

        {/* Cap */}
        {c.accesoriosIds.includes('gorra_uca') && (
          <g>
            <path d="M 52 72 C 54 36, 146 36, 148 72 Z" fill="#1D4ED8" />
            <path d="M 48 70 Q 100 84 152 70 Q 100 64 48 70 Z" fill="#1E40AF" />
          </g>
        )}
        {c.accesoriosIds.includes('gorro_pescador') && (
          <g>
            <rect x="60" y="34" width="80" height="30" rx="8" fill="#0F172A" />
            <path d="M 42 66 Q 100 80 158 66 L 146 58 L 54 58 Z" fill="#1E293B" />
          </g>
        )}
      </svg>

      {showGestureBadge && (
        <span
          className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-slate-950/90 border border-slate-700 text-[11px] leading-none shadow"
          title={gestureMeta.nombre}
        >
          {gestureMeta.emoji}
        </span>
      )}
    </div>
  );
}
