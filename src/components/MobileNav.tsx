import { BookOpen, GraduationCap, Home, MapPin, ShieldCheck, User, Users } from 'lucide-react';
import type { NavTab } from '../types/unilife';

interface MobileNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  isModerator: boolean;
}

export function MobileNav({ activeTab, onNavigate, isModerator }: MobileNavProps) {
  const items: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'pisos', label: 'Pisos', icon: Home },
    { id: 'academia', label: 'Academia', icon: BookOpen },
    { id: 'clases', label: 'Clases', icon: GraduationCap },
    { id: 'quedadas', label: 'Quedadas', icon: Users },
    { id: 'guia', label: 'Guía', icon: MapPin },
    isModerator
      ? { id: 'moderacion', label: 'Moderar', icon: ShieldCheck }
      : { id: 'perfil', label: 'Perfil', icon: User },
  ];

  return (
    <nav
      aria-label="Navegación móvil"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 safe-bottom"
    >
      <div className="grid grid-cols-6 h-14">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                active ? 'text-[#2563EB]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
