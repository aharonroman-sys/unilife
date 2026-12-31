import React from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  compact?: boolean;
  className?: string;
  background?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  compact = false,
  className = '',
  background,
}: EmptyStateProps) {
  return (
    <div
      className={[
        'relative overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-center flex flex-col items-center justify-center',
        compact ? 'px-4 py-6 gap-2.5' : 'px-5 py-10 sm:py-12 gap-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {background}
      <div
        aria-hidden="true"
        className="relative z-10 w-12 h-12 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center"
      >
        {icon}
      </div>

      <div className="relative z-10 space-y-1 max-w-md">
        <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] leading-snug">
          {title}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {description}
        </p>
      </div>

      {(actionLabel || secondaryLabel) && (
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {actionLabel && onAction && (
            <Button variant="primary" size="md" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <Button variant="secondary" size="md" onClick={onSecondaryAction}>
              {secondaryLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
