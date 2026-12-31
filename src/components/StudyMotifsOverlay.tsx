import type { CSSProperties } from 'react';
import type { CanonicalFaculty } from '../lib/faculty';

export type StudyFacultyThemeKey = 'etsia' | 'enfermeria' | 'derecho';

export function getStudyFacultyThemeKey(faculty?: string | null): StudyFacultyThemeKey {
  const lower = (faculty || '').toLowerCase();
  if (lower.includes('enferm') || lower.includes('getares')) return 'enfermeria';
  if (
    lower.includes('derecho') ||
    lower.includes('rrll') ||
    lower.includes('ade') ||
    lower.includes('relaciones')
  ) {
    return 'derecho';
  }
  return 'etsia';
}

export function getStudyFacultyLabel(key: StudyFacultyThemeKey): CanonicalFaculty {
  if (key === 'enfermeria') return 'Enfermería (Getares)';
  if (key === 'derecho') return 'Derecho / ADE';
  return 'ETSIA (Ingeniería)';
}

function GearSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function SetSquareSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 20V4L20 20H4Z" strokeLinejoin="round" />
      <path d="M8 16V11L13 16H8Z" strokeLinejoin="round" />
    </svg>
  );
}

function SyringeSvg() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 2 4 4" />
      <path d="m17 7 3-3" />
      <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5" />
      <path d="m9 11 4 4" />
      <path d="m5 19-3 3" />
      <path d="m14 4 6 6" />
    </svg>
  );
}

function PulseSvg() {
  return (
    <svg width="18" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12h4l2.5-6 4 12 3-7 2 1h4.5" />
    </svg>
  );
}

function MedicalCrossSvg() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
    </svg>
  );
}

function PillSvg() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
      <path d="m8.5 8.5 7 7" />
    </svg>
  );
}

function OpenBookSvg() {
  return (
    <svg width="17" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z" />
      <path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function BooksStackSvg() {
  return (
    <svg width="17" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      <path d="M8 7h8" />
    </svg>
  );
}

function ScaleSvg() {
  return (
    <svg width="17" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="M7 21h10" />
      <path d="M12 3v18" />
      <path d="M3 7h18" />
    </svg>
  );
}

function renderMotifContent(facultyKey: StudyFacultyThemeKey, index: number) {
  if (facultyKey === 'etsia') {
    const items = [
      <span key="int" className="font-mono font-bold text-sm">∫ dx</span>,
      <GearSvg key="gear" />,
      <span key="sum" className="font-mono font-bold text-sm">∑</span>,
      <SetSquareSvg key="sq" />,
      <span key="pi" className="font-mono font-bold text-sm">π</span>,
      <span key="bin" className="font-mono font-bold text-xs">01</span>,
      <span key="delta" className="font-mono font-bold text-xs">Δx</span>,
      <span key="sqrt" className="font-mono font-bold text-sm">√x</span>,
      <span key="inf" className="font-mono font-bold text-sm">∞</span>,
      <span key="deriv" className="font-mono font-bold text-xs">f&apos;(x)</span>,
    ];
    return items[index % items.length];
  }

  if (facultyKey === 'enfermeria') {
    const items = [
      <SyringeSvg key="syr1" />,
      <PulseSvg key="ecg" />,
      <MedicalCrossSvg key="cross" />,
      <span key="spo2" className="font-mono font-bold text-xs">SpO₂</span>,
      <PillSvg key="pill" />,
      <SyringeSvg key="syr2" />,
      <span key="bpm" className="font-mono font-bold text-xs">BPM</span>,
      <MedicalCrossSvg key="cross2" />,
      <span key="rx" className="font-mono font-bold text-sm">Rx</span>,
      <PulseSvg key="ecg2" />,
    ];
    return items[index % items.length];
  }

  const items = [
    <OpenBookSvg key="ob1" />,
    <span key="sec" className="font-serif font-bold text-sm">§</span>,
    <BooksStackSvg key="bs1" />,
    <ScaleSvg key="sc1" />,
    <span key="art" className="font-mono font-bold text-xs">Art.</span>,
    <OpenBookSvg key="ob2" />,
    <span key="euro" className="font-mono font-bold text-sm">€</span>,
    <span key="pct" className="font-mono font-bold text-xs">%</span>,
    <BooksStackSvg key="bs2" />,
    <span key="pib" className="font-mono font-bold text-xs">PIB</span>,
  ];
  return items[index % items.length];
}

const HERO_SLOTS = [
  { left: '10%', top: '16%', txMid: '-18px', tyMid: '-20px', txEnd: '-26px', tyEnd: '90px', dur: '2.1s', delay: '0.02s', driftX: '12px', ambDur: '4.9s' },
  { left: '21%', top: '20%', txMid: '14px', tyMid: '-24px', txEnd: '20px', tyEnd: '95px', dur: '2.25s', delay: '0.08s', driftX: '-14px', ambDur: '5.5s' },
  { left: '34%', top: '14%', txMid: '-12px', tyMid: '-22px', txEnd: '-16px', tyEnd: '88px', dur: '2.05s', delay: '0.05s', driftX: '14px', ambDur: '5.1s' },
  { left: '47%', top: '18%', txMid: '18px', tyMid: '-18px', txEnd: '24px', tyEnd: '92px', dur: '2.3s', delay: '0.12s', driftX: '-10px', ambDur: '5.8s' },
  { left: '59%', top: '15%', txMid: '-16px', tyMid: '-24px', txEnd: '-22px', tyEnd: '96px', dur: '2.15s', delay: '0.04s', driftX: '12px', ambDur: '5.2s' },
  { left: '72%', top: '21%', txMid: '16px', tyMid: '-20px', txEnd: '22px', tyEnd: '90px', dur: '2.2s', delay: '0.1s', driftX: '-16px', ambDur: '5.4s' },
  { left: '84%', top: '16%', txMid: '-14px', tyMid: '-22px', txEnd: '-18px', tyEnd: '94px', dur: '2.1s', delay: '0.06s', driftX: '10px', ambDur: '4.8s' },
  { left: '92%', top: '26%', txMid: '10px', tyMid: '-18px', txEnd: '14px', tyEnd: '84px', dur: '2.25s', delay: '0.14s', driftX: '-12px', ambDur: '5.3s' },
] as const;

const CARD_SLOTS = [
  { left: '12%', top: '18%', txMid: '-12px', tyMid: '-14px', txEnd: '-16px', tyEnd: '72px', dur: '2.0s', delay: '0.04s', driftX: '10px', ambDur: '5.0s' },
  { left: '38%', top: '14%', txMid: '10px', tyMid: '-16px', txEnd: '14px', tyEnd: '78px', dur: '2.15s', delay: '0.09s', driftX: '-10px', ambDur: '5.6s' },
  { left: '66%', top: '16%', txMid: '-10px', tyMid: '-14px', txEnd: '-12px', tyEnd: '74px', dur: '2.1s', delay: '0.06s', driftX: '12px', ambDur: '5.2s' },
  { left: '88%', top: '20%', txMid: '12px', tyMid: '-15px', txEnd: '16px', tyEnd: '70px', dur: '2.2s', delay: '0.12s', driftX: '-8px', ambDur: '5.4s' },
] as const;

interface StudyMotifsOverlayProps {
  facultyKey: StudyFacultyThemeKey;
  studyKey: number;
  isHero?: boolean;
  seed?: number;
}

export function StudyMotifsOverlay({
  facultyKey,
  studyKey,
  isHero = false,
  seed = 0,
}: StudyMotifsOverlayProps) {
  const toneClass =
    facultyKey === 'enfermeria'
      ? 'text-emerald-600/75 dark:text-emerald-400/70'
      : facultyKey === 'derecho'
      ? 'text-amber-700/75 dark:text-amber-300/70'
      : 'text-[#2563EB]/75 dark:text-blue-400/70';

  const slots = isHero ? HERO_SLOTS : CARD_SLOTS;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none z-0 ${toneClass}`}
    >
      {slots.map((slot, idx) => {
        const motifIndex = idx + seed * 2;
        const burstStyle = {
          left: slot.left,
          top: slot.top,
          '--tx-mid': slot.txMid,
          '--ty-mid': slot.tyMid,
          '--tx-end': slot.txEnd,
          '--ty-end': slot.tyEnd,
          '--dur': slot.dur,
          '--delay': `${(Number.parseFloat(slot.delay) + seed * 0.04).toFixed(2)}s`,
        } as CSSProperties;

        const ambientStyle = {
          left: slot.left,
          top: '0px',
          '--drift-x': slot.driftX,
          '--dur': slot.ambDur,
          '--delay': `${(idx * 0.8 + seed * 0.3).toFixed(2)}s`,
        } as CSSProperties;

        return (
          <span key={`study-motif-${seed}-${idx}`}>
            <span
              key={`sb-${studyKey}-${seed}-${idx}`}
              className="absolute animate-study-burst opacity-0"
              style={burstStyle}
            >
              {renderMotifContent(facultyKey, motifIndex)}
            </span>
            <span
              className="absolute animate-study-ambient opacity-0"
              style={ambientStyle}
            >
              {renderMotifContent(facultyKey, motifIndex + 1)}
            </span>
          </span>
        );
      })}
    </div>
  );
}
