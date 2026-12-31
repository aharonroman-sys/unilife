import type { DeepLinkFocusTarget, NavTab } from '../types/unilife';

export type LegalRoutePath = '/privacidad' | '/seguridad-infantil' | '/eliminar-cuenta';

export type ParsedRoute =
  | { kind: 'legal'; legalRoute: LegalRoutePath }
  | {
      kind: 'tab';
      tab: NavTab;
      focusTarget?: Omit<DeepLinkFocusTarget, 'nonce'>;
    }
  | { kind: 'not-found'; pathname: string };

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const TAB_TO_PATH: Record<NavTab, string> = {
  inicio: '/',
  pisos: '/pisos',
  academia: '/academia',
  hermandades: '/hermandades',
  trayectos: '/trayectos',
  clases: '/clases',
  quedadas: '/quedadas',
  guia: '/guia',
  fiestas: '/fiestas',
  perfil: '/perfil',
  moderacion: '/moderar',
};

const PATH_SEGMENT_TO_TAB: Record<string, NavTab> = {
  pisos: 'pisos',
  academia: 'academia',
  hermandades: 'hermandades',
  trayectos: 'trayectos',
  clases: 'clases',
  quedadas: 'quedadas',
  guia: 'guia',
  fiestas: 'fiestas',
  perfil: 'perfil',
  moderar: 'moderacion',
  moderacion: 'moderacion',
};

const FOCUSABLE_TABS: Partial<Record<NavTab, DeepLinkFocusTarget['kind']>> = {
  pisos: 'housing',
  quedadas: 'meetup',
  trayectos: 'carpool',
  guia: 'spot',
  academia: 'subject',
  fiestas: 'fiesta',
  hermandades: 'hermandad',
};

export function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  const withoutQuery = pathname.split('?')[0].split('#')[0];
  const collapsed = withoutQuery.replace(/\/{2,}/g, '/');
  const trimmed = collapsed.replace(/\/+$/, '');
  return trimmed || '/';
}

export function parseAppRoute(pathname: string): ParsedRoute {
  const clean = normalizePathname(pathname);

  if (clean === '/') {
    return { kind: 'tab', tab: 'inicio' };
  }
  if (clean === '/privacidad') {
    return { kind: 'legal', legalRoute: '/privacidad' };
  }
  if (clean === '/seguridad-infantil') {
    return { kind: 'legal', legalRoute: '/seguridad-infantil' };
  }
  if (clean === '/eliminar-cuenta') {
    return { kind: 'legal', legalRoute: '/eliminar-cuenta' };
  }

  const segments = clean.slice(1).split('/');
  if (segments.length === 1) {
    const tab = PATH_SEGMENT_TO_TAB[segments[0].toLowerCase()];
    if (tab) {
      return { kind: 'tab', tab };
    }
    return { kind: 'not-found', pathname: clean };
  }

  if (segments.length === 2) {
    const tab = PATH_SEGMENT_TO_TAB[segments[0].toLowerCase()];
    const rawId = decodeURIComponent(segments[1]);
    if (tab && FOCUSABLE_TABS[tab] && SAFE_ID_RE.test(rawId)) {
      return {
        kind: 'tab',
        tab,
        focusTarget: {
          tab,
          kind: FOCUSABLE_TABS[tab]!,
          id: rawId,
        },
      };
    }
    return { kind: 'not-found', pathname: clean };
  }

  if (segments.length === 3) {
    const first = segments[0].toLowerCase();
    const second = segments[1].toLowerCase();
    const rawToken = decodeURIComponent(segments[2]);
    if (
      first === 'hermandades' &&
      (second === 'invitacion' || second === 'invite') &&
      SAFE_ID_RE.test(rawToken) &&
      rawToken.length >= 16 &&
      rawToken.length <= 64
    ) {
      return {
        kind: 'tab',
        tab: 'hermandades',
        focusTarget: {
          tab: 'hermandades',
          kind: 'hermandad-invite',
          id: rawToken,
        },
      };
    }
    return { kind: 'not-found', pathname: clean };
  }

  return { kind: 'not-found', pathname: clean };
}

export function buildHermandadInvitePath(token: string): string {
  return `/hermandades/invitacion/${encodeURIComponent(token)}`;
}

export function buildHermandadInviteUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${buildHermandadInvitePath(token)}`;
}

export function buildTabPath(tab: NavTab): string {
  return TAB_TO_PATH[tab] || '/';
}

export function buildItemSharePath(
  tab: 'pisos' | 'quedadas' | 'trayectos' | 'guia' | 'academia' | 'fiestas' | 'hermandades',
  id: string
): string {
  const base = TAB_TO_PATH[tab] || '/';
  return `${base}/${encodeURIComponent(id)}`;
}

export function buildAbsoluteItemUrl(
  tab: 'pisos' | 'quedadas' | 'trayectos' | 'guia' | 'academia' | 'fiestas' | 'hermandades',
  id: string
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${buildItemSharePath(tab, id)}`;
}
