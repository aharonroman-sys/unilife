import React, { useEffect, useRef, useState } from 'react';
import { Check, Shuffle } from 'lucide-react';
import { Modal } from './Modal';

export interface MiiConfig {
  head: 'oval' | 'round' | 'square' | 'chubby';
  skin: string;
  hair:
    | 'short'
    | 'side'
    | 'spiky'
    | 'long'
    | 'bob'
    | 'ponytail'
    | 'bun'
    | 'curly'
    | 'buzz'
    | 'parted'
    | 'pigtails'
    | 'bald';
  hairColor: string;
  eyes: 'classic' | 'happy' | 'almond' | 'chill' | 'sparkle' | 'cool';
  eyeColor: string;
  brows: 'normal' | 'arched' | 'thick' | 'relaxed';
  nose: 'button' | 'triangle' | 'round' | 'hook';
  mouth: 'smile' | 'grin' | 'smirk' | 'neutral' | 'surprised';
  facial: 'none' | 'blush' | 'freckles' | 'goatee' | 'stubble';
  glasses: 'none' | 'round' | 'square' | 'sun';
  shirt: string;
  bg: string;
}

export const DEFAULT_MII: MiiConfig = {
  head: 'oval',
  skin: '#FAD3B4',
  hair: 'short',
  hairColor: '#3B281E',
  eyes: 'classic',
  eyeColor: '#1E293B',
  brows: 'normal',
  nose: 'button',
  mouth: 'smile',
  facial: 'none',
  glasses: 'none',
  shirt: '#2563EB',
  bg: '#DBEAFE',
};

export function parseMiiConfig(raw?: string): MiiConfig {
  if (!raw) return DEFAULT_MII;
  try {
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_MII, ...parsed };
  } catch {
    return DEFAULT_MII;
  }
}

const SKIN_TONES = ['#FFE0C8', '#FAD3B4', '#E8B48B', '#C98C5B', '#9B643D', '#664026'];
const HAIR_COLORS = ['#1C1917', '#3B281E', '#6E472B', '#C28432', '#B93822', '#2563EB', '#DB2777', '#E2E8F0'];
const EYE_COLORS = ['#1E293B', '#4B3222', '#1D4ED8', '#15803D', '#64748B'];
const SHIRT_COLORS = ['#2563EB', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#1E293B'];
const BG_COLORS = ['#DBEAFE', '#D1FAE5', '#FFEDD5', '#EDE9FE', '#FCE7F3', '#FEF3C7', '#E2E8F0'];

const HEAD_OPTIONS: { id: MiiConfig['head']; label: string }[] = [
  { id: 'oval', label: 'Ovalada' },
  { id: 'round', label: 'Redonda' },
  { id: 'square', label: 'Cuadrada' },
  { id: 'chubby', label: 'Suave' },
];

const HAIR_OPTIONS: { id: MiiConfig['hair']; label: string }[] = [
  { id: 'short', label: 'Corto Mii' },
  { id: 'side', label: 'Flequillo' },
  { id: 'spiky', label: 'Tupé' },
  { id: 'parted', label: 'Raya medio' },
  { id: 'bob', label: 'Media melena' },
  { id: 'long', label: 'Largo liso' },
  { id: 'ponytail', label: 'Coleta' },
  { id: 'bun', label: 'Moño' },
  { id: 'pigtails', label: '2 Coletas' },
  { id: 'curly', label: 'Rizado' },
  { id: 'buzz', label: 'Rapado' },
  { id: 'bald', label: 'Sin pelo' },
];

const EYE_OPTIONS: { id: MiiConfig['eyes']; label: string }[] = [
  { id: 'classic', label: 'Clásicos' },
  { id: 'sparkle', label: 'Brillo' },
  { id: 'happy', label: 'Alegres' },
  { id: 'almond', label: 'Almendrados' },
  { id: 'chill', label: 'Relajados' },
  { id: 'cool', label: 'Determinados' },
];

const BROW_OPTIONS: { id: MiiConfig['brows']; label: string }[] = [
  { id: 'normal', label: 'Normales' },
  { id: 'arched', label: 'Arqueadas' },
  { id: 'thick', label: 'Gruesas' },
  { id: 'relaxed', label: 'Suaves' },
];

const NOSE_OPTIONS: { id: MiiConfig['nose']; label: string }[] = [
  { id: 'button', label: 'Botón Mii' },
  { id: 'triangle', label: 'Clásica' },
  { id: 'round', label: 'Redonda' },
  { id: 'hook', label: 'Perfilada' },
];

const MOUTH_OPTIONS: { id: MiiConfig['mouth']; label: string }[] = [
  { id: 'smile', label: 'Sonrisa Mii' },
  { id: 'grin', label: 'Abierta' },
  { id: 'smirk', label: 'Pícara' },
  { id: 'neutral', label: 'Seria' },
  { id: 'surprised', label: 'Sorpresa' },
];

const FACIAL_OPTIONS: { id: MiiConfig['facial']; label: string }[] = [
  { id: 'none', label: 'Ninguno' },
  { id: 'blush', label: 'Rubor Mii' },
  { id: 'freckles', label: 'Pecas' },
  { id: 'stubble', label: 'Barba corta' },
  { id: 'goatee', label: 'Perilla' },
];

const GLASSES_OPTIONS: { id: MiiConfig['glasses']; label: string }[] = [
  { id: 'none', label: 'Sin gafas' },
  { id: 'round', label: 'Redondas' },
  { id: 'square', label: 'Pasta' },
  { id: 'sun', label: 'De sol' },
];

function darkenHex(hex: string, amount = 0.2): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return '#334155';
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function MiiSvg({
  config,
  svgRef,
}: {
  config: MiiConfig;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}) {
  const skinShadow = darkenHex(config.skin, 0.14);
  const hairDark = darkenHex(config.hairColor, 0.22);
  const shirtDark = darkenHex(config.shirt, 0.2);

  const headPath =
    config.head === 'round'
      ? 'M 54 92 C 54 50, 146 50, 146 92 C 146 134, 128 152, 100 152 C 72 152, 54 134, 54 92 Z'
      : config.head === 'square'
      ? 'M 56 88 C 56 50, 144 50, 144 88 L 142 128 C 141 144, 122 152, 100 152 C 78 152, 59 144, 58 128 Z'
      : config.head === 'chubby'
      ? 'M 52 94 C 52 50, 148 50, 148 94 C 150 132, 134 154, 100 154 C 66 154, 50 132, 52 94 Z'
      : 'M 56 88 C 56 48, 144 48, 144 88 C 144 128, 124 153, 100 153 C 76 153, 56 128, 56 88 Z';

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className="w-full h-full select-none"
    >
      <defs>
        <radialGradient id="miiBgGrad" cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
          <stop offset="100%" stopColor={config.bg} stopOpacity="1" />
        </radialGradient>
      </defs>

      {/* Wii Plaza Background */}
      <rect width="200" height="200" fill={config.bg} />
      <rect width="200" height="200" fill="url(#miiBgGrad)" />

      {/* Back Hair Layer */}
      {config.hair === 'long' && (
        <path
          d="M 48 86 C 46 42, 154 42, 152 86 L 158 164 C 158 170, 140 172, 134 166 L 134 140 L 66 140 L 66 166 C 60 172, 42 170, 42 164 Z"
          fill={config.hairColor}
        />
      )}
      {config.hair === 'bob' && (
        <path
          d="M 48 88 C 48 42, 152 42, 152 88 L 154 134 C 152 142, 138 144, 134 136 L 66 136 C 62 144, 48 142, 46 134 Z"
          fill={config.hairColor}
        />
      )}
      {config.hair === 'ponytail' && (
        <path
          d="M 136 74 C 166 72, 174 114, 160 144 C 154 134, 152 114, 142 98 Z"
          fill={hairDark}
        />
      )}
      {config.hair === 'bun' && (
        <circle cx="100" cy="36" r="20" fill={hairDark} />
      )}
      {config.hair === 'pigtails' && (
        <g fill={hairDark}>
          <path d="M 52 84 C 28 84, 24 126, 38 148 C 46 138, 46 116, 54 102 Z" />
          <path d="M 148 84 C 172 84, 176 126, 162 148 C 154 138, 154 116, 146 102 Z" />
        </g>
      )}
      {config.hair === 'curly' && (
        <g fill={config.hairColor}>
          <circle cx="60" cy="64" r="18" />
          <circle cx="80" cy="48" r="20" />
          <circle cx="104" cy="45" r="21" />
          <circle cx="126" cy="52" r="19" />
          <circle cx="142" cy="68" r="17" />
          <circle cx="52" cy="86" r="15" />
          <circle cx="148" cy="86" r="15" />
        </g>
      )}

      {/* Shoulders & Wii Shirt */}
      <path
        d="M 38 202 C 40 166, 68 156, 100 156 C 132 156, 160 166, 162 202 Z"
        fill={config.shirt}
      />
      <path
        d="M 78 156 Q 100 174 122 156 L 116 164 Q 100 180 84 164 Z"
        fill={shirtDark}
      />

      {/* Neck */}
      <rect x="86" y="138" width="28" height="24" rx="12" fill={skinShadow} />

      {/* Ears */}
      <ellipse cx="53" cy="100" rx="8" ry="12" fill={config.skin} stroke={skinShadow} strokeWidth="1.5" />
      <ellipse cx="147" cy="100" rx="8" ry="12" fill={config.skin} stroke={skinShadow} strokeWidth="1.5" />

      {/* Head */}
      <path d={headPath} fill={config.skin} stroke={skinShadow} strokeWidth="1.5" />

      {/* Facial Extras: Blush, Freckles, Stubble, Goatee */}
      {config.facial === 'blush' && (
        <g fill="#F43F5E" opacity="0.26">
          <ellipse cx="70" cy="108" rx="9" ry="5" />
          <ellipse cx="130" cy="108" rx="9" ry="5" />
        </g>
      )}
      {config.facial === 'freckles' && (
        <g fill="#9A5B3A" opacity="0.55">
          <circle cx="67" cy="106" r="1.4" />
          <circle cx="72" cy="109" r="1.4" />
          <circle cx="76" cy="105" r="1.4" />
          <circle cx="124" cy="105" r="1.4" />
          <circle cx="128" cy="109" r="1.4" />
          <circle cx="133" cy="106" r="1.4" />
        </g>
      )}
      {config.facial === 'stubble' && (
        <path
          d="M 62 114 C 64 138, 80 151, 100 151 C 120 151, 136 138, 138 114 C 134 124, 120 132, 100 132 C 80 132, 66 124, 62 114 Z"
          fill={config.hairColor}
          opacity="0.28"
        />
      )}
      {config.facial === 'goatee' && (
        <path
          d="M 86 134 C 86 146, 94 152, 100 152 C 106 152, 114 146, 114 134 C 108 139, 92 139, 86 134 Z"
          fill={config.hairColor}
        />
      )}

      {/* Nose */}
      {config.nose === 'button' && (
        <path d="M 96 108 Q 100 113 104 108" fill="none" stroke={skinShadow} strokeWidth="2.8" strokeLinecap="round" />
      )}
      {config.nose === 'triangle' && (
        <path d="M 100 94 L 95 110 L 103 110" fill="none" stroke={skinShadow} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {config.nose === 'round' && (
        <ellipse cx="100" cy="107" rx="5.5" ry="4" fill={skinShadow} opacity="0.65" />
      )}
      {config.nose === 'hook' && (
        <path d="M 100 92 Q 105 106 97 111" fill="none" stroke={skinShadow} strokeWidth="2.4" strokeLinecap="round" />
      )}

      {/* Mouth */}
      {config.mouth === 'smile' && (
        <path d="M 85 123 Q 100 134 115 123" fill="none" stroke="#47281E" strokeWidth="3" strokeLinecap="round" />
      )}
      {config.mouth === 'grin' && (
        <g>
          <path d="M 83 121 Q 100 139 117 121 Z" fill="#991B1B" stroke="#47281E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M 86 122 Q 100 126 114 122 L 112 126 Q 100 129 88 126 Z" fill="#FFFFFF" />
        </g>
      )}
      {config.mouth === 'smirk' && (
        <path d="M 87 125 Q 103 130 116 120" fill="none" stroke="#47281E" strokeWidth="2.8" strokeLinecap="round" />
      )}
      {config.mouth === 'neutral' && (
        <line x1="88" y1="125" x2="112" y2="125" stroke="#47281E" strokeWidth="2.8" strokeLinecap="round" />
      )}
      {config.mouth === 'surprised' && (
        <ellipse cx="100" cy="126" rx="6" ry="7.5" fill="#991B1B" stroke="#47281E" strokeWidth="2" />
      )}

      {/* Eyes */}
      {config.eyes === 'classic' && (
        <g>
          <ellipse cx="78" cy="94" rx="5.5" ry="7.5" fill={config.eyeColor} />
          <ellipse cx="122" cy="94" rx="5.5" ry="7.5" fill={config.eyeColor} />
          <circle cx="79.5" cy="91.5" r="2" fill="#FFFFFF" />
          <circle cx="123.5" cy="91.5" r="2" fill="#FFFFFF" />
        </g>
      )}
      {config.eyes === 'sparkle' && (
        <g>
          <ellipse cx="78" cy="94" rx="7" ry="8.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.6" />
          <ellipse cx="122" cy="94" rx="7" ry="8.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.6" />
          <circle cx="78" cy="94.5" r="4.8" fill={config.eyeColor} />
          <circle cx="122" cy="94.5" r="4.8" fill={config.eyeColor} />
          <circle cx="79.5" cy="92" r="2" fill="#FFFFFF" />
          <circle cx="123.5" cy="92" r="2" fill="#FFFFFF" />
        </g>
      )}
      {config.eyes === 'happy' && (
        <g fill="none" stroke="#1E293B" strokeWidth="3.2" strokeLinecap="round">
          <path d="M 70 96 Q 78 86 86 96" />
          <path d="M 114 96 Q 122 86 130 96" />
        </g>
      )}
      {config.eyes === 'almond' && (
        <g>
          <path d="M 69 94 Q 78 86 87 94 Q 78 101 69 94 Z" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
          <path d="M 113 94 Q 122 86 131 94 Q 122 101 113 94 Z" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
          <circle cx="78" cy="94" r="4" fill={config.eyeColor} />
          <circle cx="122" cy="94" r="4" fill={config.eyeColor} />
          <circle cx="79.5" cy="92.5" r="1.4" fill="#FFFFFF" />
          <circle cx="123.5" cy="92.5" r="1.4" fill="#FFFFFF" />
        </g>
      )}
      {config.eyes === 'chill' && (
        <g>
          <ellipse cx="78" cy="95" rx="6" ry="4.5" fill={config.eyeColor} />
          <ellipse cx="122" cy="95" rx="6" ry="4.5" fill={config.eyeColor} />
          <path d="M 70 91 L 86 92" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 114 92 L 130 91" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {config.eyes === 'cool' && (
        <g>
          <path d="M 69 91 L 87 94 L 85 98 Q 77 100 69 95 Z" fill={config.eyeColor} />
          <path d="M 131 91 L 113 94 L 115 98 Q 123 100 131 95 Z" fill={config.eyeColor} />
          <circle cx="78" cy="94" r="1.5" fill="#FFFFFF" />
          <circle cx="122" cy="94" r="1.5" fill="#FFFFFF" />
        </g>
      )}

      {/* Eyebrows */}
      {config.brows === 'normal' && (
        <g fill="none" stroke={hairDark} strokeWidth="3.2" strokeLinecap="round">
          <path d="M 68 80 Q 78 76 87 80" />
          <path d="M 113 80 Q 122 76 132 80" />
        </g>
      )}
      {config.brows === 'arched' && (
        <g fill="none" stroke={hairDark} strokeWidth="2.8" strokeLinecap="round">
          <path d="M 68 82 Q 77 72 87 79" />
          <path d="M 113 79 Q 123 72 132 82" />
        </g>
      )}
      {config.brows === 'thick' && (
        <g fill="none" stroke={hairDark} strokeWidth="4.8" strokeLinecap="round">
          <path d="M 67 80 L 88 79" />
          <path d="M 112 79 L 133 80" />
        </g>
      )}
      {config.brows === 'relaxed' && (
        <g fill="none" stroke={hairDark} strokeWidth="2.6" strokeLinecap="round">
          <path d="M 68 79 Q 78 82 87 78" />
          <path d="M 113 78 Q 122 82 132 79" />
        </g>
      )}

      {/* Glasses */}
      {config.glasses === 'round' && (
        <g fill="none" stroke="#1E293B" strokeWidth="2.4">
          <circle cx="78" cy="94" r="13" fill="#FFFFFF" fillOpacity="0.16" />
          <circle cx="122" cy="94" r="13" fill="#FFFFFF" fillOpacity="0.16" />
          <line x1="91" y1="94" x2="109" y2="94" />
          <line x1="56" y1="93" x2="65" y2="94" />
          <line x1="135" y1="94" x2="144" y2="93" />
        </g>
      )}
      {config.glasses === 'square' && (
        <g fill="none" stroke="#0F172A" strokeWidth="2.8">
          <rect x="64" y="83" width="28" height="21" rx="5" fill="#FFFFFF" fillOpacity="0.16" />
          <rect x="108" y="83" width="28" height="21" rx="5" fill="#FFFFFF" fillOpacity="0.16" />
          <line x1="92" y1="92" x2="108" y2="92" />
          <line x1="56" y1="91" x2="64" y2="91" />
          <line x1="136" y1="91" x2="144" y2="91" />
        </g>
      )}
      {config.glasses === 'sun' && (
        <g stroke="#0F172A" strokeWidth="2.4">
          <rect x="63" y="83" width="30" height="21" rx="7" fill="#0F172A" fillOpacity="0.88" />
          <rect x="107" y="83" width="30" height="21" rx="7" fill="#0F172A" fillOpacity="0.88" />
          <line x1="93" y1="90" x2="107" y2="90" />
          <line x1="68" y1="88" x2="77" y2="96" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2" />
          <line x1="112" y1="88" x2="121" y2="96" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2" />
        </g>
      )}

      {/* Front Hair Layer */}
      {config.hair === 'short' && (
        <path
          d="M 52 90 C 50 42, 150 42, 148 90 C 145 72, 134 66, 122 68 C 110 62, 86 62, 74 70 C 62 66, 55 74, 52 90 Z"
          fill={config.hairColor}
        />
      )}
      {config.hair === 'side' && (
        <path
          d="M 52 92 C 50 40, 150 40, 148 88 C 142 68, 126 62, 102 64 C 82 66, 66 80, 52 92 Z"
          fill={config.hairColor}
        />
      )}
      {config.hair === 'spiky' && (
        <path
          d="M 53 88 C 52 56, 64 46, 72 48 L 78 32 L 94 46 L 106 28 L 116 46 L 132 36 L 134 52 C 144 56, 148 70, 147 88 C 140 68, 122 62, 100 62 C 78 62, 60 68, 53 88 Z"
          fill={config.hairColor}
        />
      )}
      {config.hair === 'parted' && (
        <path
          d="M 52 92 C 50 42, 150 42, 148 92 C 136 74, 118 64, 100 58 C 82 64, 64 74, 52 92 Z"
          fill={config.hairColor}
        />
      )}
      {(config.hair === 'long' || config.hair === 'bob' || config.hair === 'pigtails') && (
        <path
          d="M 52 90 C 52 44, 148 44, 148 90 C 138 72, 120 62, 100 60 C 80 62, 62 72, 52 90 Z"
          fill={config.hairColor}
        />
      )}
      {(config.hair === 'ponytail' || config.hair === 'bun') && (
        <path
          d="M 53 86 C 53 44, 147 44, 147 86 C 136 66, 118 60, 100 60 C 82 60, 64 66, 53 86 Z"
          fill={config.hairColor}
        />
      )}
      {config.hair === 'curly' && (
        <g fill={config.hairColor}>
          <circle cx="64" cy="64" r="12" />
          <circle cx="84" cy="56" r="13" />
          <circle cx="104" cy="55" r="13" />
          <circle cx="124" cy="58" r="12" />
          <circle cx="138" cy="68" r="11" />
        </g>
      )}
      {config.hair === 'buzz' && (
        <path
          d="M 55 82 C 56 48, 144 48, 145 82 C 136 66, 118 60, 100 60 C 82 60, 64 66, 55 82 Z"
          fill={config.hairColor}
          opacity="0.82"
        />
      )}
    </svg>
  );
}

function svgToPngDataUrl(svgEl: SVGSVGElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 320;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas no disponible'));
        return;
      }
      ctx.drawImage(img, 0, 0, 320, 320);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo renderizar el avatar'));
    };
    img.src = url;
  });
}

interface MiiAvatarCreatorProps {
  isOpen: boolean;
  initialConfig?: MiiConfig;
  onClose: () => void;
  onSave: (pngDataUrl: string, serializedConfig: string) => void;
}

type EditorTab = 'face' | 'hair' | 'eyes' | 'mouth' | 'extras';

export function MiiAvatarCreator({
  isOpen,
  initialConfig,
  onClose,
  onSave,
}: MiiAvatarCreatorProps) {
  const [config, setConfig] = useState<MiiConfig>(initialConfig || DEFAULT_MII);
  const [tab, setTab] = useState<EditorTab>('face');
  const [exporting, setExporting] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (isOpen && initialConfig) {
      setConfig(initialConfig);
    }
  }, [isOpen, initialConfig]);

  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  const handleRandomize = () => {
    setConfig({
      head: pick(HEAD_OPTIONS).id,
      skin: pick(SKIN_TONES),
      hair: pick(HAIR_OPTIONS).id,
      hairColor: pick(HAIR_COLORS),
      eyes: pick(EYE_OPTIONS).id,
      eyeColor: pick(EYE_COLORS),
      brows: pick(BROW_OPTIONS).id,
      nose: pick(NOSE_OPTIONS).id,
      mouth: pick(MOUTH_OPTIONS).id,
      facial: pick(FACIAL_OPTIONS).id,
      glasses: pick(GLASSES_OPTIONS).id,
      shirt: pick(SHIRT_COLORS),
      bg: pick(BG_COLORS),
    });
  };

  const handleConfirm = async () => {
    if (!svgRef.current) return;
    setExporting(true);
    try {
      const pngDataUrl = await svgToPngDataUrl(svgRef.current);
      onSave(pngDataUrl, JSON.stringify(config));
      onClose();
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Creador de Avatar Mii" maxWidthClass="max-w-md">
      <div className="p-4 space-y-4">
        {/* Live Mii Stage */}
        <div className="flex items-center justify-center gap-4">
          <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border-2 border-slate-200 shadow-inner bg-slate-50 shrink-0">
            <MiiSvg config={config} svgRef={svgRef} />
          </div>
          <div className="space-y-2">
            <p className="text-xs text-slate-600 leading-relaxed">
              Personaliza tu Mii al estilo clásico de Wii para tu perfil universitario y anuncios.
            </p>
            <button
              type="button"
              onClick={handleRandomize}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Aleatorio</span>
            </button>
          </div>
        </div>

        {/* Feature Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'face', label: 'Cara' },
              { id: 'hair', label: 'Pelo' },
              { id: 'eyes', label: 'Ojos' },
              { id: 'mouth', label: 'Nariz y Boca' },
              { id: 'extras', label: 'Ropa y Gafas' },
            ] as { id: EditorTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Controls per tab */}
        <div className="space-y-3 min-h-[155px]">
          {tab === 'face' && (
            <>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Forma de cabeza</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {HEAD_OPTIONS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, head: h.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.head === h.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Tono de piel</p>
                <div className="flex flex-wrap gap-2">
                  {SKIN_TONES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, skin: s }))}
                      style={{ backgroundColor: s }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        config.skin === s ? 'border-[#2563EB] scale-110' : 'border-slate-300'
                      }`}
                      aria-label={`Piel ${s}`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Fondo Plaza Mii</p>
                <div className="flex flex-wrap gap-2">
                  {BG_COLORS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, bg }))}
                      style={{ backgroundColor: bg }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        config.bg === bg ? 'border-[#2563EB] scale-110' : 'border-slate-300'
                      }`}
                      aria-label={`Fondo ${bg}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'hair' && (
            <>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Peinado</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {HAIR_OPTIONS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hair: h.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border truncate cursor-pointer ${
                        config.hair === h.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Color de pelo</p>
                <div className="flex flex-wrap gap-2">
                  {HAIR_COLORS.map((hc) => (
                    <button
                      key={hc}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairColor: hc }))}
                      style={{ backgroundColor: hc }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        config.hairColor === hc ? 'border-[#2563EB] scale-110' : 'border-slate-300'
                      }`}
                      aria-label={`Pelo ${hc}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'eyes' && (
            <>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Estilo de ojos</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {EYE_OPTIONS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyes: o.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.eyes === o.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Color de ojos</p>
                <div className="flex flex-wrap gap-2">
                  {EYE_COLORS.map((ec) => (
                    <button
                      key={ec}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyeColor: ec }))}
                      style={{ backgroundColor: ec }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        config.eyeColor === ec ? 'border-[#2563EB] scale-110' : 'border-slate-300'
                      }`}
                      aria-label={`Ojos ${ec}`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Cejas</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {BROW_OPTIONS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, brows: b.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.brows === b.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'mouth' && (
            <>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Nariz</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {NOSE_OPTIONS.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, nose: n.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.nose === n.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {n.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Boca</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {MOUTH_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, mouth: m.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.mouth === m.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'extras' && (
            <>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Gafas</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {GLASSES_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, glasses: g.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.glasses === g.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Rasgos / Barba</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {FACIAL_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, facial: f.id }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.facial === f.id
                          ? 'bg-blue-50 text-[#2563EB] border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Color camiseta</p>
                <div className="flex flex-wrap gap-2">
                  {SHIRT_COLORS.map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, shirt: sc }))}
                      style={{ backgroundColor: sc }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        config.shirt === sc ? 'border-[#2563EB] scale-110' : 'border-slate-300'
                      }`}
                      aria-label={`Camiseta ${sc}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleConfirm}
          className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>{exporting ? 'Generando avatar...' : 'Usar este avatar Mii'}</span>
        </button>
      </div>
    </Modal>
  );
}
