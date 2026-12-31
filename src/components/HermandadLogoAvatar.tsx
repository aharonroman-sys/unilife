import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Shield, Trash2, UploadCloud } from 'lucide-react';
import { compressSquareLogoFile, isSafeImageSrc } from '../lib/hermandadUtils';

interface HermandadCrestProps {
  name: string;
  logo?: string;
  primaryColor?: string;
  secondaryColor?: string;
  sizeClass?: string;
  roundedClass?: string;
}

export function HermandadCrest({
  name,
  logo,
  primaryColor = '#1D4ED8',
  secondaryColor = '#0EA5E9',
  sizeClass = 'w-14 h-14',
  roundedClass = 'rounded-[12px]',
}: HermandadCrestProps) {
  const safeLogo = logo && isSafeImageSrc(logo) ? logo : '';
  const initials = (name || 'H')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  if (safeLogo) {
    return (
      <div
        className={`relative aspect-square shrink-0 overflow-hidden border-2 bg-[var(--bg-subtle)] ${sizeClass} ${roundedClass}`}
        style={{ borderColor: primaryColor }}
      >
        <img
          src={safeLogo}
          alt={`Logo de ${name}`}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`aspect-square shrink-0 flex items-center justify-center text-white font-display font-extrabold select-none shadow-[var(--shadow-card)] ${sizeClass} ${roundedClass}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
      }}
    >
      <span className="text-base sm:text-lg tracking-tight drop-shadow-xs">
        {initials || <Shield className="w-6 h-6" />}
      </span>
    </div>
  );
}

interface SquareLogoUploaderProps {
  value: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  onChange: (nextDataUrl: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function SquareLogoUploader({
  value,
  name,
  primaryColor,
  secondaryColor,
  onChange,
  onNotify,
}: SquareLogoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const squareJpeg = await compressSquareLogoFile(file);
      onChange(squareJpeg);
      onNotify?.('Logo recortado en formato cuadrado y listo', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'No se pudo procesar el logo.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs font-bold text-[var(--text-secondary)]">
        Logo de la hermandad (recorte cuadrado 1:1)
      </span>
      <div className="flex flex-wrap items-center gap-3.5 p-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
        <HermandadCrest
          name={name || 'HM'}
          logo={value}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
          sizeClass="w-16 h-16"
        />

        <div className="flex-1 min-w-[180px] space-y-2">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Sube una imagen JPG, PNG, WebP o AVIF (máx. 10 MB). Se recortará centrada a cuadrado automáticamente.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-page)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <ImageIcon className="w-4 h-4 animate-pulse" aria-hidden="true" />
              ) : (
                <UploadCloud className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              )}
              <span>{busy ? 'Procesando...' : value ? 'Cambiar logo' : 'Subir logo'}</span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] text-[var(--color-error)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Quitar</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
