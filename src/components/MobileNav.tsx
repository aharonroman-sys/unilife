import { useState } from 'react';
import {
  BookOpen,
  Car,
  Compass,
  GraduationCap,
  Home,
  LayoutGrid,
  MapPin,
  Moon,
  PartyPopper,
  Shield,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import type { NavTab } from '../types/unilife';

interface MobileNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  isModerator: boolean;
  isBusinessUser: boolean;
  isDark?: boolean;
  onToggleTheme?: () => void;
  pendingReportsCount?: number;
}

const EXPLORE_TABS: NavTab[] = ['guia', 'academia', 'hermandades', 'trayectos', 'clases', 'moderacion'];

export function MobileNav({
  activeTab,
  onNavigate,
  isModerator,
  isBusinessUser,
  isDark = false,
  onToggleTheme,
  pendingReportsCount = 0,
}: MobileNavProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleSelectTab = (tab: NavTab) => {
    setDrawerOpen(false);
    onNavigate(tab);
  };

  if (isBusinessUser) {
    const bizItems: { id: NavTab; label: string; icon: typeof Home }[] = [
      { id: 'pisos', label: 'Pisos', icon: Home },
      { id: 'guia', label: 'Guía', icon: MapPin },
      { id: 'fiestas', label: 'Fiestas', icon: PartyPopper },
      { id: 'perfil', label: 'Cuenta', icon: User },
    ];

    return (
      <nav
        aria-label="Navegación principal móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 theme-header backdrop-blur-md border-t border-[var(--border-subtle)] safe-bottom"
      >
        <div className="grid grid-cols-4 h-16 px-2">
          {bizItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-[12px] text-xs font-bold transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-[999px] transition-colors duration-150 ${
                    active ? 'bg-[var(--accent-soft)]' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  const isExploreActive = EXPLORE_TABS.includes(activeTab);

  const primaryItems: Array<{
    id: NavTab | 'explorar';
    label: string;
    icon: typeof Home;
    active: boolean;
    onClick: () => void;
    badge?: number;
  }> = [
    {
      id: 'inicio',
      label: 'Inicio',
      icon: LayoutGrid,
      active: activeTab === 'inicio',
      onClick: () => handleSelectTab('inicio'),
    },
    {
      id: 'quedadas',
      label: 'Quedadas',
      icon: Users,
      active: activeTab === 'quedadas',
      onClick: () => handleSelectTab('quedadas'),
    },
    {
      id: 'pisos',
      label: 'Pisos',
      icon: Home,
      active: activeTab === 'pisos',
      onClick: () => handleSelectTab('pisos'),
    },
    {
      id: 'explorar',
      label: 'Campus',
      icon: Compass,
      active: isExploreActive || drawerOpen,
      onClick: () => setDrawerOpen((prev) => !prev),
      badge: isModerator && pendingReportsCount > 0 ? pendingReportsCount : undefined,
    },
    {
      id: 'perfil',
      label: 'Perfil',
      icon: User,
      active: activeTab === 'perfil',
      onClick: () => handleSelectTab('perfil'),
    },
  ];

  const exploreDestinations: Array<{
    id: NavTab;
    label: string;
    description: string;
    icon: typeof MapPin;
    badge?: number;
  }> = [
    {
      id: 'guia',
      label: 'Guía y bares',
      description: 'Tapas, cafeterías con enchufes y ocio local',
      icon: MapPin,
    },
    {
      id: 'academia',
      label: 'Academia y apuntes',
      description: 'Asignaturas, apuntes y opiniones por carrera',
      icon: BookOpen,
    },
    {
      id: 'hermandades',
      label: 'Hermandades',
      description: 'Grupos mixtos, chat privado, muro y ranking',
      icon: Shield,
    },
    {
      id: 'trayectos',
      label: 'Trayectos',
      description: 'Coche compartido diario desde la comarca',
      icon: Car,
    },
    {
      id: 'clases',
      label: 'Clases particulares',
      description: 'Estudiantes verificados con nota > 6,5',
      icon: GraduationCap,
    },
  ];

  if (isModerator) {
    exploreDestinations.push({
      id: 'moderacion',
      label: 'Moderar',
      description: 'Reportes, tarifas, usuarios y gráficas',
      icon: ShieldCheck,
      badge: pendingReportsCount > 0 ? pendingReportsCount : undefined,
    });
  }

  return (
    <>
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Más secciones del campus"
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-full bg-[var(--bg-card)] border-t border-[var(--border-subtle)] rounded-t-[16px] shadow-[var(--shadow-elevated)] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-3 animate-modal-enter">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--border-subtle)]">
              <h2 className="font-display font-extrabold text-lg text-[var(--text-primary)]">
                Explorar el campus
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar menú del campus"
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-[999px] flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {exploreDestinations.map((dest) => {
                const Icon = dest.icon;
                const active = activeTab === dest.id;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleSelectTab(dest.id)}
                    className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-[12px] border text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${
                          active
                            ? 'ds-btn-primary text-white'
                            : 'bg-[var(--bg-subtle)] text-[var(--accent)]'
                        }`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {dest.label}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {dest.description}
                        </p>
                      </div>
                    </div>

                    {dest.badge ? (
                      <span className="px-2 py-0.5 rounded-[999px] bg-[#BE123C] text-white text-xs font-bold tabular-nums shrink-0">
                        {dest.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {onToggleTheme && (
              <div className="pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--text-primary)] flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {isDark ? (
                      <Sun className="w-5 h-5 text-amber-400" aria-hidden="true" />
                    ) : (
                      <Moon className="w-5 h-5 text-[var(--text-secondary)]" aria-hidden="true" />
                    )}
                    <span>{isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fixed 5-destination Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación principal móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 theme-header backdrop-blur-md border-t border-[var(--border-subtle)] safe-bottom"
      >
        <div className="grid grid-cols-5 h-16 px-1.5">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={item.active && item.id !== 'explorar' ? 'page' : undefined}
                aria-expanded={item.id === 'explorar' ? drawerOpen : undefined}
                onClick={item.onClick}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-[12px] text-[12px] font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  item.active
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className={`relative px-3 py-1 rounded-[999px] transition-colors duration-150 ${
                    item.active ? 'bg-[var(--accent-soft)]' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {item.badge ? (
                    <span
                      aria-label={`${item.badge} pendientes`}
                      className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-[999px] bg-[#BE123C] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums"
                    >
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="leading-none truncate max-w-full px-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
