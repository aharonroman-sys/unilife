import React, { useEffect } from 'react';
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
      className={`fixed inset-0 z-50 ${
        dark ? 'bg-[#090717]/80' : 'bg-slate-900/55'
      } backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in`}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`${
          dark
            ? 'bg-[#130F26] border-[#31285C] text-white'
            : 'bg-white border-slate-200 text-slate-900'
        } w-full ${maxWidthClass} rounded-t-3xl sm:rounded-2xl border shadow-2xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden safe-bottom`}
      >
        <div
          className={`px-4 py-3 sm:px-5 sm:py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            dark ? 'border-white/10 bg-[#181233]' : 'border-slate-100'
          }`}
        >
          <div
            className={`font-display font-bold text-base sm:text-lg leading-snug min-w-0 truncate ${
              dark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {title}
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[44px] min-w-[44px] -mr-1.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                dark
                  ? 'hover:bg-white/10 text-slate-300'
                  : 'hover:bg-slate-100 text-slate-500'
              }`}
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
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
