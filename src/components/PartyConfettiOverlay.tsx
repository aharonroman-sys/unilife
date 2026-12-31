/**
 * Confetti strictly confined to a subtle decorative top-edge strip in Hero headers.
 * Never rendered behind readable text and never rendered inside content cards.
 */
const HEADER_CONFETTI_PIECES = [
  { left: '4%', top: '6px', color: '#C81E5A', w: 8, h: 4, rot: '-18deg' },
  { left: '14%', top: '4px', color: '#F59E0B', w: 6, h: 6, rot: '22deg', round: true },
  { left: '26%', top: '7px', color: '#7C3AED', w: 9, h: 4, rot: '12deg' },
  { left: '39%', top: '3px', color: '#EC4899', w: 6, h: 6, rot: '-10deg', round: true },
  { left: '53%', top: '6px', color: '#F59E0B', w: 8, h: 4, rot: '28deg' },
  { left: '67%', top: '4px', color: '#2563EB', w: 6, h: 6, rot: '-24deg', round: true },
  { left: '80%', top: '7px', color: '#C81E5A', w: 9, h: 4, rot: '16deg' },
  { left: '92%', top: '4px', color: '#10B981', w: 6, h: 6, rot: '-14deg', round: true },
] as const;

export function PartyConfettiOverlay({
  variant = 'hero',
  burstKey = 0,
}: {
  variant?: 'hero' | 'card';
  burstKey?: number;
  seed?: number;
}) {
  // Never place confetti inside content cards or behind body text
  if (variant !== 'hero') return null;

  return (
    <div
      key={`header-confetti-${burstKey}`}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 inset-x-0 h-4 overflow-hidden select-none z-0"
    >
      <div
        className="h-1 w-full"
        style={{
          background:
            'linear-gradient(90deg, #F59E0B 0%, #C81E5A 50%, #7C3AED 100%)',
        }}
      />
      {HEADER_CONFETTI_PIECES.map((piece, idx) => (
        <span
          key={idx}
          className="absolute animate-header-confetti"
          style={{
            left: piece.left,
            top: piece.top,
            width: `${piece.w}px`,
            height: `${piece.h}px`,
            backgroundColor: piece.color,
            borderRadius: 'round' in piece && piece.round ? '999px' : '2px',
            transform: `rotate(${piece.rot})`,
          }}
        />
      ))}
    </div>
  );
}
