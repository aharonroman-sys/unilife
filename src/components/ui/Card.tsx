import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  as?: 'div' | 'article' | 'section';
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
}

const PADDING_STYLES = {
  none: '',
  sm: 'p-3 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export function Card({
  as: Tag = 'div',
  interactive = false,
  padding = 'md',
  highlighted = false,
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      className={[
        'ds-card rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)]',
        PADDING_STYLES[padding],
        interactive
          ? 'transition-[transform,box-shadow,border-color] duration-150 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-elevated)] active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]'
          : '',
        highlighted ? 'ring-2 ring-[var(--accent)] border-[var(--accent)]' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  );
}
