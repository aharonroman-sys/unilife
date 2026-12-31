import React from 'react';

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  icon?: React.ReactNode;
  size?: 'sm' | 'md';
}

export function Chip({
  active = false,
  icon,
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={[
        'inline-flex items-center justify-center gap-1.5 rounded-[999px] border font-semibold whitespace-nowrap shrink-0 select-none',
        'transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-page)]',
        size === 'sm' ? 'min-h-[36px] px-3 py-1.5 text-xs' : 'min-h-[40px] px-4 py-2 text-xs sm:text-sm',
        active
          ? 'ds-chip-active border-transparent text-white'
          : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
