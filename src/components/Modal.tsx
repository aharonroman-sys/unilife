import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  dismissible?: boolean;
  dark?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-md',
  dismissible = true,
  dark = false,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (dismissible && e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, dismissible]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`fixed inset-0 z-50 ${
        dark ? 'bg-slate-950/80' : 'bg-slate-950/55'
      } backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in`}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`${
          dark
            ? 'bg-[#111827] border-[#243044] text-white'
            : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)]'
        } w-full ${maxWidthClass} rounded-t-[16px] sm:rounded-[16px] border shadow-[var(--shadow-elevated)] max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden safe-bottom animate-modal-enter`}
      >
        <div
          className={`px-4 py-3 sm:px-5 sm:py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            dark ? 'border-white/10 bg-[#182135]' : 'border-[var(--border-subtle)]'
          }`}
        >
          <h2
            id={titleId}
            className={`font-display font-extrabold text-lg sm:text-xl leading-tight min-w-0 truncate ${
              dark ? 'text-white' : 'text-[var(--text-primary)]'
            }`}
          >
            {title}
          </h2>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[44px] min-w-[44px] -mr-2 rounded-[999px] flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                dark
                  ? 'hover:bg-white/10 text-slate-300'
                  : 'hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
              aria-label="Cerrar ventana"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="overflow-y-auto overflow-x-hidden overscroll-contain flex-1">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
