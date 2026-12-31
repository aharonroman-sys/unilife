import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Log technical diagnostics only in developer console — never render raw traces on screen
    console.error('[UniLife ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[var(--bg-page)] text-[var(--text-primary)] flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-[var(--bg-card)] rounded-[16px] border border-[var(--border-subtle)] p-6 sm:p-8 shadow-[var(--shadow-elevated)] text-center space-y-4">
            <div className="w-14 h-14 rounded-[999px] bg-[var(--color-error-soft)] text-[var(--color-error)] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display font-extrabold text-2xl text-[var(--text-primary)]">
                Algo no cargó como esperábamos
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Hemos detectado un problema temporal al mostrar esta pantalla. Recarga la página o
                vuelve al inicio para continuar con normalidad.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-5 py-2.5 rounded-[12px] ds-btn-primary text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Recargar página</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/';
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>Ir a Inicio</span>
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
