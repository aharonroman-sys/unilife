import { useEffect, useState } from 'react';

export const UNILIFE_LOGO_LIGHT = '/logo-unilife-blanco.jpg';
export const UNILIFE_LOGO_DARK = '/logo-unilife-negro.jpg';

interface UniLifeLogoProps {
  /** Optional explicit dark-mode flag matching themeTokens.isDark; if omitted, syncs automatically with <html data-theme>. */
  isDark?: boolean;
  className?: string;
  alt?: string;
  decorative?: boolean;
}

function readDomIsDark(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return root.getAttribute('data-theme') === 'dark' || root.classList.contains('dark');
}

export function UniLifeLogo({
  isDark,
  className = 'w-10 h-10',
  alt = 'Logo UniLife Algeciras',
  decorative = false,
}: UniLifeLogoProps) {
  const [domIsDark, setDomIsDark] = useState<boolean>(readDomIsDark);

  useEffect(() => {
    if (typeof isDark === 'boolean') return;
    const root = document.documentElement;
    const sync = () => setDomIsDark(readDomIsDark());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => observer.disconnect();
  }, [isDark]);

  // Logo choice depends strictly on the real Day/Night theme (never on Study/Party focus mode).
  const effectiveIsDark = typeof isDark === 'boolean' ? isDark : domIsDark;
  const src = effectiveIsDark ? UNILIFE_LOGO_DARK : UNILIFE_LOGO_LIGHT;

  // Seamless integration without borders or contrast rectangles:
  // - Day mode (white logo): mix-blend-multiply dissolves pure #FFFFFF cleanly on light/cream headers and cards.
  // - Night mode (black logo): mix-blend-lighten dissolves pure #000000 cleanly on dark slate headers and cards.
  const blendClass = effectiveIsDark ? 'mix-blend-lighten' : 'mix-blend-multiply';

  return (
    <img
      src={src}
      alt={decorative ? '' : alt}
      aria-hidden={decorative ? true : undefined}
      draggable={false}
      className={`aspect-square object-contain select-none shrink-0 ${blendClass} ${className}`}
    />
  );
}
