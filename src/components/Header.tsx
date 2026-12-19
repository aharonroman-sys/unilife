import type { User } from 'firebase/auth';
import { BookOpen, Moon, PartyPopper, Sun } from 'lucide-react';
import { getActivityRankInfo } from '../lib/ranks';
import type { ManualThemeMode } from '../lib/theme';
import type { AppFocusMode, NavTab, UserProfile } from '../types/unilife';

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
  onOpenRegister,
}: HeaderProps) {
  const safeOnlineCount = Math.max(0, onlineCount);
  const breakdownSuffix =
    typeof registeredOnlineCount === 'number' && typeof guestOnlineCount === 'number'
      ? ` (${registeredOnlineCount} registrados · ${guestOnlineCount} invitados)`
      : '';
  const onlineShortLabel =
    safeOnlineCount === 1
      ? '1 persona conectada'
      : `${safeOnlineCount} personas conectadas`;
  const onlineFullLabel = onlineShortLabel + breakdownSuffix;
  const navItems: { id: NavTab; label: string }[] = isBusinessUser
    ? [
        { id: 'pisos', label: 'Pisos' },
        { id: 'guia', label: 'Guía Estudiantil' },
        { id: 'fiestas', label: 'Fiestas' },
        { id: 'perfil', label: 'Mi Cuenta' },
      ]
    : [
        { id: 'inicio', label: 'Inicio' },
        { id: 'pisos', label: 'Pisos' },
        { id: 'academia', label: 'Academia' },
        { id: 'trayectos', label: 'Trayectos' },
        { id: 'clases', label: 'Clases' },
        { id: 'quedadas', label: 'Quedadas' },
        { id: 'guia', label: 'Guía' },
        { id: 'perfil', label: 'Mi Perfil' },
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
    <header className="sticky top-0 z-40 theme-header backdrop-blur-md border-b safe-top">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3">
        {/* Adaptive high-contrast UniLife Algeciras logo */}
        <button
          type="button"
          onClick={() => onNavigate(isBusinessUser ? 'pisos' : 'inicio')}
          className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg cursor-pointer min-h-[40px]"
        >
          <span
            className="w-9 h-9 sm:w-12 sm:h-11 rounded-xl overflow-hidden border shadow-sm flex items-center justify-center p-0.5 shrink-0"
            style={{ backgroundColor: '#FFFFFF', borderColor: 'var(--border-subtle)' }}
          >
            <img
              src="/assets/aistudio/image_c12c0c8f.png"
              alt="Logo UniLife Algeciras"
              className="w-full h-full object-contain"
            />
          </span>
          <span className="text-left leading-none sm:leading-tight">
            <span
              className="block font-display font-extrabold text-[13px] sm:text-base tracking-tight whitespace-nowrap"
              style={{ color: 'var(--text-primary)' }}
            >
              UniLife{' '}
              <span
                className="block sm:inline text-[10px] sm:text-base font-bold sm:font-extrabold"
                style={{ color: 'var(--accent)' }}
              >
                Algeciras
              </span>
            </span>
            <span
              className="hidden sm:block text-[10px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isBusinessUser ? 'Empresas & Eventos' : 'Study · Party · Connect'}
            </span>
          </span>
        </button>

        {/* Desktop Nav */}
        <nav
          className="hidden xl:flex items-center gap-3"
          aria-label="Navegación principal"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded cursor-pointer ${
                  active ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
                }`}
                style={active ? { color: 'var(--accent)' } : undefined}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[1px] h-0.5"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Live Online Pill + Study/Party Toggle + Sun/Moon Theme + User */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          {/* Minimalist Real-Time Online Indicator (visible to all users and roles) */}
          <div
            role="status"
            aria-live="polite"
            aria-label={onlineFullLabel}
            title={onlineFullLabel}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] rounded-full border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap shrink-0 tabular-nums"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22c55e]" />
            </span>
            <span className="2xl:hidden">{safeOnlineCount} en línea</span>
            <span className="hidden 2xl:inline">{onlineShortLabel}</span>
          </div>

          {/* Dual Focus Toggle: Modo Study vs Modo Party (students/visitors only) */}
          {!isBusinessUser && (
            <div
              role="group"
              aria-label="Enfoque de portada"
              className="inline-flex p-0.5 rounded-xl border border-slate-200 bg-slate-50"
            >
              <button
                type="button"
                onClick={() => {
                  onChangeFocusMode('study');
                  if (activeTab !== 'inicio') onNavigate('inicio');
                }}
                className={`px-2 sm:px-3 py-1.5 min-h-[34px] sm:min-h-0 rounded-[10px] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  focusMode === 'study'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>
                  <span className="hidden sm:inline">Modo </span>Study
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeFocusMode('party');
                  if (activeTab !== 'inicio') onNavigate('inicio');
                }}
                className={`px-2 sm:px-3 py-1.5 min-h-[34px] sm:min-h-0 rounded-[10px] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  focusMode === 'party'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PartyPopper className="w-3.5 h-3.5 shrink-0" />
                <span>
                  <span className="hidden sm:inline">Modo </span>Party
                </span>
              </button>
            </div>
          )}

          {/* Discrete Manual Day/Night Button */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={`Tema: ${themeLabel}${themeMode !== 'auto' ? ' (fijado en esta sesión)' : ' (automático)'}`}
            aria-label="Cambiar tema día o noche manualmente"
            className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            style={{ color: isDark ? '#FBBF24' : 'var(--text-secondary)' }}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => onNavigate('perfil')}
              className="px-2 sm:px-2.5 py-1 min-h-[38px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-left whitespace-nowrap shrink-0 transition-colors max-w-[116px] sm:max-w-[195px] inline-flex items-center gap-1.5 sm:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
            >
              {userProfile?.photo && (
                <img
                  src={userProfile.photo}
                  alt={displayName}
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover shrink-0 border border-slate-200"
                />
              )}
              <div className="min-w-0">
                <span className="block text-[11px] sm:text-xs font-bold text-slate-900 truncate leading-tight">
                  {displayName}
                </span>
                {isBusinessUser ? (
                  <span className="hidden sm:block text-[10px] font-semibold truncate leading-tight text-amber-600">
                    Empresario
                  </span>
                ) : (
                  <span className={`hidden sm:block text-[10px] font-semibold truncate leading-tight ${activityRank.colorClass}`}>
                    {activityRank.title} · {activityRank.credits} pts
                  </span>
                )}
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={onOpenRegister || onOpenAuth}
                className="hidden sm:inline-flex items-center px-3.5 py-2 min-h-[38px] rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                Registrarse
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tablet secondary desktop nav strip (md..xl) */}
      <nav
        className="hidden md:flex xl:hidden items-center gap-4 px-4 sm:px-6 pb-2 overflow-x-auto no-scrollbar border-t border-slate-100"
        aria-label="Navegación de secciones"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
              }`}
              style={active ? { color: 'var(--accent)' } : undefined}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
      {/* Mobile subtle live online strip (< sm) */}
      <div className="flex sm:hidden items-center justify-center px-3 py-1 border-t border-slate-100">
        <div
          role="status"
          aria-live="polite"
          aria-label={onlineFullLabel}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 tabular-nums"
        >
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22c55e]" />
          </span>
          <span>{onlineFullLabel}</span>
        </div>
      </div>
    </header>
  );
}
