import {
  BookOpen,
  Car,
  GraduationCap,
  Home,
  LayoutGrid,
  MapPin,
  PartyPopper,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import type { NavTab } from '../types/unilife';

interface MobileNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  isModerator: boolean;
  isBusinessUser: boolean;
}

export function MobileNav({ activeTab, onNavigate, isModerator, isBusinessUser }: MobileNavProps) {
  const items: { id: NavTab; label: string; icon: typeof Home }[] = isBusinessUser
    ? [
        { id: 'pisos', label: 'Pisos', icon: Home },
        { id: 'guia', label: 'Guía', icon: MapPin },
        { id: 'fiestas', label: 'Fiestas', icon: PartyPopper },
        { id: 'perfil', label: 'Cuenta', icon: User },
      ]
    : [
        { id: 'inicio', label: 'Inicio', icon: LayoutGrid },
        { id: 'pisos', label: 'Pisos', icon: Home },
        { id: 'academia', label: 'Academia', icon: BookOpen },
        { id: 'trayectos', label: 'Trayectos', icon: Car },
        { id: 'quedadas', label: 'Quedadas', icon: Users },
        { id: 'guia', label: 'Guía', icon: MapPin },
        { id: 'clases', label: 'Clases', icon: GraduationCap },
        { id: 'perfil', label: 'Perfil', icon: User },
      ];

  if (isModerator) {
    items.push({ id: 'moderacion', label: 'Moderar', icon: ShieldCheck });
  }

  return (
    <nav
      aria-label="Navegación móvil"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 theme-header backdrop-blur-md border-t safe-bottom"
    >
      <div className="flex items-center overflow-x-auto no-scrollbar h-[58px] px-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-w-[64px] flex-1 min-h-[46px] px-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'text-[#2563EB]' : 'text-slate-500 hover:text-slate-800'
              }`}
              style={active ? { color: 'var(--accent)' } : undefined}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
