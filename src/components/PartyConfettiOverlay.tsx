import type { CSSProperties } from 'react';

const HERO_CONFETTI_BURST = [
  { left: '8%', top: '18%', color: '#F59E0B', w: 9, h: 5, txMid: '-26px', tyMid: '-34px', txEnd: '-42px', tyEnd: '130px', dur: '1.75s', delay: '0s', shape: 'rect' },
  { left: '14%', top: '24%', color: '#EC4899', w: 7, h: 7, txMid: '18px', tyMid: '-42px', txEnd: '28px', tyEnd: '145px', dur: '1.9s', delay: '0.06s', shape: 'circle' },
  { left: '22%', top: '16%', color: '#8B5CF6', w: 10, h: 4, txMid: '-14px', tyMid: '-38px', txEnd: '-22px', tyEnd: '138px', dur: '2.05s', delay: '0.04s', shape: 'rect' },
  { left: '29%', top: '22%', color: '#10B981', w: 8, h: 5, txMid: '24px', tyMid: '-30px', txEnd: '36px', tyEnd: '125px', dur: '1.8s', delay: '0.1s', shape: 'rect' },
  { left: '36%', top: '14%', color: '#3B82F6', w: 7, h: 7, txMid: '-18px', tyMid: '-44px', txEnd: '-28px', tyEnd: '150px', dur: '2.1s', delay: '0.02s', shape: 'diamond' },
  { left: '43%', top: '20%', color: '#F43F5E', w: 10, h: 4, txMid: '16px', tyMid: '-35px', txEnd: '22px', tyEnd: '135px', dur: '1.85s', delay: '0.12s', shape: 'rect' },
  { left: '51%', top: '15%', color: '#FBBF24', w: 8, h: 8, txMid: '-20px', tyMid: '-40px', txEnd: '-12px', tyEnd: '140px', dur: '1.95s', delay: '0.05s', shape: 'circle' },
  { left: '58%', top: '22%', color: '#EC4899', w: 9, h: 4, txMid: '22px', tyMid: '-36px', txEnd: '38px', tyEnd: '128px', dur: '1.75s', delay: '0.09s', shape: 'rect' },
  { left: '66%', top: '17%', color: '#06B6D4', w: 7, h: 7, txMid: '-15px', tyMid: '-45px', txEnd: '-24px', tyEnd: '148px', dur: '2.15s', delay: '0.03s', shape: 'diamond' },
  { left: '74%', top: '21%', color: '#8B5CF6', w: 10, h: 4, txMid: '26px', tyMid: '-32px', txEnd: '40px', tyEnd: '132px', dur: '1.9s', delay: '0.14s', shape: 'rect' },
  { left: '82%', top: '16%', color: '#10B981', w: 7, h: 7, txMid: '-22px', tyMid: '-38px', txEnd: '-32px', tyEnd: '142px', dur: '2.0s', delay: '0.07s', shape: 'circle' },
  { left: '90%', top: '23%', color: '#F59E0B', w: 9, h: 5, txMid: '14px', tyMid: '-34px', txEnd: '24px', tyEnd: '126px', dur: '1.8s', delay: '0.11s', shape: 'rect' },
] as const;

const HERO_CONFETTI_AMBIENT = [
  { left: '6%', color: '#F59E0B', w: 7, h: 4, driftX: '14px', dur: '4.2s', delay: '0.2s' },
  { left: '19%', color: '#EC4899', w: 6, h: 6, driftX: '-16px', dur: '4.8s', delay: '1.1s' },
  { left: '33%', color: '#8B5CF6', w: 8, h: 4, driftX: '18px', dur: '4.5s', delay: '0.6s' },
  { left: '48%', color: '#10B981', w: 6, h: 6, driftX: '-12px', dur: '5.1s', delay: '1.8s' },
  { left: '63%', color: '#3B82F6', w: 7, h: 4, driftX: '15px', dur: '4.4s', delay: '0.9s' },
  { left: '77%', color: '#F43F5E', w: 6, h: 6, driftX: '-18px', dur: '4.9s', delay: '1.4s' },
  { left: '91%', color: '#FBBF24', w: 8, h: 4, driftX: '-10px', dur: '4.3s', delay: '0.4s' },
] as const;

const CARD_CONFETTI_PIECES = [
  { left: '10%', top: '16%', color: '#F59E0B', w: 7, h: 4, txMid: '-16px', tyMid: '-20px', txEnd: '-22px', tyEnd: '95px', dur: '1.65s', delay: '0.05s', driftX: '10px', ambDur: '4.5s' },
  { left: '28%', top: '12%', color: '#EC4899', w: 6, h: 6, txMid: '12px', tyMid: '-24px', txEnd: '18px', tyEnd: '105px', dur: '1.8s', delay: '0.1s', driftX: '-12px', ambDur: '5.0s' },
  { left: '52%', top: '14%', color: '#8B5CF6', w: 7, h: 4, txMid: '-10px', tyMid: '-22px', txEnd: '-14px', tyEnd: '100px', dur: '1.75s', delay: '0.08s', driftX: '12px', ambDur: '4.7s' },
  { left: '74%', top: '18%', color: '#10B981', w: 6, h: 6, txMid: '15px', tyMid: '-18px', txEnd: '20px', tyEnd: '92px', dur: '1.7s', delay: '0.14s', driftX: '-10px', ambDur: '4.9s' },
  { left: '89%', top: '15%', color: '#3B82F6', w: 7, h: 4, txMid: '-14px', tyMid: '-22px', txEnd: '-18px', tyEnd: '98px', dur: '1.85s', delay: '0.12s', driftX: '8px', ambDur: '4.3s' },
] as const;

export function PartyConfettiOverlay({
  variant = 'card',
  burstKey = 0,
  seed = 0,
}: {
  variant?: 'hero' | 'card';
  burstKey?: number;
  seed?: number;
}) {
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
      >
        {HERO_CONFETTI_BURST.map((piece, idx) => {
          const style = {
            left: piece.left,
            top: piece.top,
            width: `${piece.w}px`,
            height: `${piece.h}px`,
            backgroundColor: piece.color,
            borderRadius:
              piece.shape === 'circle'
                ? '9999px'
                : piece.shape === 'diamond'
                ? '2px'
                : '1.5px',
            '--tx-mid': piece.txMid,
            '--ty-mid': piece.tyMid,
            '--tx-end': piece.txEnd,
            '--ty-end': piece.tyEnd,
            '--dur': piece.dur,
            '--delay': piece.delay,
          } as CSSProperties;

          return (
            <span
              key={`hero-burst-${burstKey}-${idx}`}
              className="absolute animate-confetti-burst opacity-0"
              style={style}
            />
          );
        })}

        {HERO_CONFETTI_AMBIENT.map((piece, idx) => {
          const style = {
            left: piece.left,
            top: '0px',
            width: `${piece.w}px`,
            height: `${piece.h}px`,
            backgroundColor: piece.color,
            borderRadius: piece.w === piece.h ? '9999px' : '2px',
            '--drift-x': piece.driftX,
            '--dur': piece.dur,
            '--delay': piece.delay,
          } as CSSProperties;

          return (
            <span
              key={`hero-ambient-${idx}`}
              className="absolute animate-confetti-ambient opacity-0"
              style={style}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    >
      {CARD_CONFETTI_PIECES.map((piece, idx) => {
        const burstStyle = {
          left: piece.left,
          top: piece.top,
          width: `${piece.w}px`,
          height: `${piece.h}px`,
          backgroundColor: piece.color,
          borderRadius: piece.w === piece.h ? '9999px' : '1.5px',
          '--tx-mid': piece.txMid,
          '--ty-mid': piece.tyMid,
          '--tx-end': piece.txEnd,
          '--ty-end': piece.tyEnd,
          '--dur': piece.dur,
          '--delay': `${(Number.parseFloat(piece.delay) + seed * 0.04).toFixed(2)}s`,
        } as CSSProperties;

        const ambientStyle = {
          left: piece.left,
          top: '0px',
          width: `${piece.w - 1}px`,
          height: `${piece.h}px`,
          backgroundColor: piece.color,
          borderRadius: piece.w === piece.h ? '9999px' : '1.5px',
          '--drift-x': piece.driftX,
          '--dur': piece.ambDur,
          '--delay': `${(idx * 0.55 + seed * 0.25).toFixed(2)}s`,
        } as CSSProperties;

        return (
          <span key={`card-confetti-${seed}-${idx}`}>
            <span
              key={`cb-${burstKey}-${seed}-${idx}`}
              className="absolute animate-confetti-burst opacity-0"
              style={burstStyle}
            />
            <span
              className="absolute animate-confetti-ambient opacity-0"
              style={ambientStyle}
            />
          </span>
        );
      })}
    </div>
  );
}
