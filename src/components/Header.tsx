import type { User } from 'firebase/auth';
import type { NavTab, UserProfile } from '../types/unilife';
import { RankBadge } from './RankBadge';

interface HeaderProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  pendingReportsCount: number;
  onOpenAuth: () => void;
}

export function Header({
  activeTab,
  onNavigate,
  user,
  userProfile,
  isModerator,
  pendingReportsCount,
  onOpenAuth,
}: HeaderProps) {
  const navItems: { id: NavTab; label: string }[] = [
    { id: 'pisos', label: 'Pisos' },
    { id: 'academia', label: 'Academia' },
    { id: 'clases', label: 'Clases' },
    { id: 'quedadas', label: 'Quedadas' },
    { id: 'guia', label: 'Guía' },
    { id: 'perfil', label: 'Mi Perfil' },
  ];

  if (isModerator) {
    navItems.push({
      id: 'moderacion',
      label: pendingReportsCount > 0 ? `Moderación (${pendingReportsCount})` : 'Moderación',
    });
  }

  const displayName = userProfile?.name || user?.displayName || user?.email?.split('@')[0] || 'Estudiante';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('pisos')}
          className="font-display font-extrabold text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md"
        >
          UniLife <span className="text-[#2563EB]">Algeciras</span>
        </button>

        <nav className="hidden md:flex items-center gap-6" aria-label="Navegación principal">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded ${
                  active
                    ? 'text-[#2563EB]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[1px] h-0.5 bg-[#2563EB]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => onNavigate('perfil')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-colors max-w-[260px] inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              {userProfile?.photo && (
                <img
                  src={userProfile.photo}
                  alt={displayName}
                  className="w-5 h-5 rounded-full object-cover shrink-0 border border-slate-200"
                />
              )}
              <span className="truncate">{displayName}</span>
              {userProfile?.careerStartAcademicYear && (
                <span className="hidden lg:inline-flex shrink-0">
                  <RankBadge
                    careerStartAcademicYear={userProfile.careerStartAcademicYear}
                    size="sm"
                    showYear={false}
                  />
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              Entrar
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
