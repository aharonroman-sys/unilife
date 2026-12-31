import type { User } from 'firebase/auth';
import { BookOpen, Moon, PartyPopper, Sun } from 'lucide-react';
import { getActivityRankInfo } from '../lib/ranks';
import type { ManualThemeMode } from '../lib/theme';
import type { AppFocusMode, NavTab, UserProfile } from '../types/unilife';
import { UniLifeLogo } from './UniLifeLogo';

interface HeaderProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  focusMode: AppFocusMode;
  onChangeFocusMode: (mode: AppFocusMode) => void;
  themeMode: ManualThemeMode;
  isDark: boolean;
  themeLabel: string;
  onToggleTheme: () => void;
  user: User | null;
  userProfile: UserProfile | null;
  displayCredits: number;
  isModerator: boolean;
  isBusinessUser: boolean;
  pendingReportsCount: number;
  onlineCount: number;
  registeredOnlineCount?: number;
  guestOnlineCount?: number;
  onOpenAuth: () => void;
  onOpenRegister?: () => void;
}

export function Header({
  activeTab,
  onNavigate,
  focusMode,
  onChangeFocusMode,
  themeMode,
  isDark,
  themeLabel,
  onToggleTheme,
  user,
  userProfile,
  displayCredits,
  isModerator,
  isBusinessUser,
  pendingReportsCount,
  onlineCount,
  registeredOnlineCount,
  guestOnlineCount,
  onOpenAuth,
}: HeaderProps) {
  const safeOnlineCount = Math.max(0, onlineCount);
  const breakdownSuffix =
    typeof registeredOnlineCount === 'number' && typeof guestOnlineCount === 'number'
      ? ` (${registeredOnlineCount} registrados · ${guestOnlineCount} invitados)`
      : '';
  const onlineFullLabel =
    (safeOnlineCount === 1
      ? '1 persona conectada'
      : `${safeOnlineCount} personas conectadas`) + breakdownSuffix;

  const navItems: { id: NavTab; label: string }[] = isBusinessUser
    ? [
        { id: 'pisos', label: 'Pisos' },
        { id: 'guia', label: 'Guía' },
        { id: 'fiestas', label: 'Fiestas' },
        { id: 'perfil', label: 'Mi Cuenta' },
      ]
    : [
        { id: 'inicio', label: 'Inicio' },
        { id: 'quedadas', label: 'Quedadas' },
        { id: 'guia', label: 'Guía' },
        { id: 'pisos', label: 'Pisos' },
        { id: 'trayectos', label: 'Trayectos' },
        { id: 'academia', label: 'Academia' },
        { id: 'hermandades', label: 'Hermandades' },
        { id: 'clases', label: 'Clases' },
        { id: 'perfil', label: 'Perfil' },
      ];

  if (isModerator) {
    navItems.push({
      id: 'moderacion',
      label: pendingReportsCount > 0 ? `Moderar (${pendingReportsCount})` : 'Moderar',
    });
  }

  const displayName = isBusinessUser
    ? userProfile?.businessName || userProfile?.name || user?.displayName || 'Empresario'
    : userProfile?.name || user?.displayName || user?.email?.split('@')[0] || 'Estudiante';
  const activityRank = getActivityRankInfo(displayCredits);

  return (
    <header className="sticky top-0 z-40 theme-header backdrop-blur-md border-b border-[var(--border-subtle)] safe-top overflow-x-clip">
      {/* Strictly constant height across all screens: 56px mobile / 64px desktop */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4 min-w-0">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate(isBusinessUser ? 'pisos' : 'inicio')}
          aria-label="Ir a Inicio de UniLife Algeciras"
          className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-h-[44px] rounded-[12px] pr-0.5 sm:pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
        >
          <UniLifeLogo isDark={isDark} className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />
          <span className="text-left leading-none">
            <span className="block font-display font-extrabold text-[15px] sm:text-lg tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              UniLife{' '}
              <span className="hidden sm:inline" style={{ color: 'var(--accent)' }}>
                Algeciras
              </span>
            </span>
            <span
              className="block sm:hidden text-[10px] font-extrabold tracking-tight"
              style={{ color: 'var(--accent)' }}
            >
              Algeciras
            </span>
            <span className="hidden sm:block text-[11px] font-semibold text-[var(--text-secondary)]">
              {isBusinessUser ? 'Empresas y Eventos' : 'Campus UCA'}
            </span>
          </span>
        </button>

        {/* Desktop Primary Navigation (lg+) */}
        <nav
          className="hidden lg:flex items-center gap-1"
          aria-label="Navegación principal"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`relative min-h-[40px] px-2.5 xl:px-3 rounded-[999px] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Compact Mode Toggle + Theme (desktop) + Single Primary Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Desktop live online badge */}
          <div
            role="status"
            aria-live="polite"
            aria-label={onlineFullLabel}
            title={onlineFullLabel}
            className="hidden 2xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)] tabular-nums"
          >
            <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
            <span>{safeOnlineCount} en línea</span>
          </div>

          {/* Study / Party theme switcher (single layout, accent swap) */}
          {!isBusinessUser && (
            <div
              role="group"
              aria-label="Tema de la aplicación"
              className="inline-flex p-0.5 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
            >
              <button
                type="button"
                aria-pressed={focusMode === 'study'}
                onClick={() => {
                  onChangeFocusMode('study');
                  if (activeTab !== 'inicio') onNavigate('inicio');
                }}
                className={`min-h-[36px] px-2 sm:px-3 rounded-[999px] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer ${
                  focusMode === 'study'
                    ? 'bg-[var(--accent-study-fill)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Study</span>
              </button>
              <button
                type="button"
                aria-pressed={focusMode === 'party'}
                onClick={() => {
                  onChangeFocusMode('party');
                  if (activeTab !== 'inicio') onNavigate('inicio');
                }}
                className={`min-h-[36px] px-2 sm:px-3 rounded-[999px] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer ${
                  focusMode === 'party'
                    ? 'bg-[var(--accent-party-fill)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <PartyPopper className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Party</span>
              </button>
            </div>
          )}

          {/* Day / Night toggle (desktop; on mobile accessible from Más / Perfil) */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={`Tema: ${themeLabel}${themeMode !== 'auto' ? ' (fijado)' : ' (automático)'}`}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="hidden sm:flex w-10 h-10 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card)] items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer"
            style={{ color: isDark ? '#FBBF24' : 'var(--text-secondary)' }}
          >
            {isDark ? (
              <Sun className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {/* Single Primary Header Action */}
          {user ? (
            <button
              type="button"
              onClick={() => onNavigate('perfil')}
              aria-label={`Ir a tu perfil (${displayName})`}
              className="min-h-[44px] px-2 sm:px-2.5 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-2 max-w-[140px] sm:max-w-[190px] transition-colors duration-150 cursor-pointer"
            >
              {userProfile?.photo ? (
                <img
                  src={userProfile.photo}
                  alt=""
                  className="w-7 h-7 rounded-full object-cover shrink-0 border border-[var(--border-subtle)]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full ds-btn-primary text-white text-xs font-extrabold flex items-center justify-center shrink-0"
                >
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden sm:block min-w-0 text-left">
                <span className="block text-xs font-bold text-[var(--text-primary)] truncate leading-tight">
                  {displayName}
                </span>
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)] truncate leading-tight tabular-nums">
                  {isBusinessUser ? 'Empresario' : `${activityRank.credits} pts`}
                </span>
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-3 sm:px-4 rounded-[12px] ds-btn-primary text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              Entrar
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
