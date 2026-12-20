import React from 'react';
import { ArrowLeft, CalendarDays, Compass, Home, SearchX } from 'lucide-react';
import type { NavTab } from '../types/unilife';

interface NotFoundPageProps {
  pathname: string;
  isBusinessUser?: boolean;
  onNavigate: (tab: NavTab) => void;
}

export function NotFoundPage({
  pathname,
  isBusinessUser = false,
  onNavigate,
}: NotFoundPageProps) {
  return (
    <section
      aria-label="Página no encontrada"
      className="max-w-xl mx-auto my-8 sm:my-14 theme-card rounded-3xl border border-slate-200 p-6 sm:p-10 text-center space-y-5 shadow-xs"
    >
      <div className="w-16 h-16 rounded-2xl bg-blue-500/10 text-[#2563EB] flex items-center justify-center mx-auto">
        <SearchX className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#2563EB]">
          Error 404
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Esta página no existe
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          No hemos encontrado la dirección{' '}
          <code className="font-mono text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md break-all">
            {pathname}
          </code>{' '}
          en UniLife Algeciras. Puede que el enlace haya cambiado o se haya escrito mal.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => onNavigate(isBusinessUser ? 'pisos' : 'inicio')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>{isBusinessUser ? 'Ir a Pisos' : 'Volver a Inicio'}</span>
        </button>

        {!isBusinessUser && (
          <>
            <button
              type="button"
              onClick={() => onNavigate('pisos')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Pisos</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quedadas')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CalendarDays className="w-4 h-4" />
              <span>Quedadas</span>
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          if (window.history.length > 1) {
            window.history.back();
          } else {
            onNavigate(isBusinessUser ? 'pisos' : 'inicio');
          }
        }}
        className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer pt-1"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Volver a la página anterior</span>
      </button>
    </section>
  );
}
