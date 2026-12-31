import { ArrowLeft, CalendarDays, Compass, Home, SearchX } from 'lucide-react';
import type { NavTab } from '../types/unilife';
import { Button, Card } from './ui';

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
      className="max-w-xl mx-auto my-8 sm:my-14"
    >
      <Card padding="lg" className="text-center space-y-5">
        <div
          aria-hidden="true"
          className="w-16 h-16 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto"
        >
          <SearchX className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent)]">
            Error 404
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
            Esta página no existe
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            No hemos encontrado la dirección{' '}
            <code className="font-mono text-xs bg-[var(--bg-subtle)] text-[var(--text-primary)] px-2 py-0.5 rounded-[8px] break-all">
              {pathname}
            </code>{' '}
            en UniLife Algeciras. Puede que el enlace haya cambiado o esté mal escrito.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Button
            variant="primary"
            leftIcon={<Home className="w-5 h-5" aria-hidden="true" />}
            onClick={() => onNavigate(isBusinessUser ? 'pisos' : 'inicio')}
          >
            {isBusinessUser ? 'Ir a Pisos' : 'Volver a Inicio'}
          </Button>

          {!isBusinessUser && (
            <>
              <Button
                variant="secondary"
                leftIcon={<Compass className="w-5 h-5" aria-hidden="true" />}
                onClick={() => onNavigate('pisos')}
              >
                Pisos
              </Button>
              <Button
                variant="secondary"
                leftIcon={<CalendarDays className="w-5 h-5" aria-hidden="true" />}
                onClick={() => onNavigate('quedadas')}
              >
                Quedadas
              </Button>
            </>
          )}
        </div>

        <div className="pt-1">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
            onClick={() => {
              if (window.history.length > 1) {
                window.history.back();
              } else {
                onNavigate(isBusinessUser ? 'pisos' : 'inicio');
              }
            }}
          >
            Volver a la página anterior
          </Button>
        </div>
      </Card>
    </section>
  );
}
