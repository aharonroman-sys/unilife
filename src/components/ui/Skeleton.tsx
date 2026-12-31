import React from 'react';

export function SkeletonBox({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`ds-skeleton rounded-[8px] ${className}`}
    />
  );
}

export function CardSkeleton({ withImage = false }: { withImage?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden flex flex-col"
    >
      {withImage && <SkeletonBox className="w-full aspect-[4/3] rounded-none" />}
      <div className="p-4 space-y-3 flex-1">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBox className="h-5 w-24 rounded-[999px]" />
          <SkeletonBox className="h-5 w-14 rounded-[999px]" />
        </div>
        <SkeletonBox className="h-5 w-4/5" />
        <SkeletonBox className="h-4 w-3/5" />
        <SkeletonBox className="h-4 w-full" />
        <div className="pt-2 border-t border-[var(--border-subtle)]">
          <SkeletonBox className="h-11 w-full rounded-[12px]" />
        </div>
      </div>
    </div>
  );
}

export function PageBootSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando UniLife Algeciras"
      className="space-y-6 animate-fade-in"
    >
      <span className="sr-only">Cargando UniLife Algeciras...</span>
      {/* Hero skeleton */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4">
        <SkeletonBox className="h-5 w-36 rounded-[999px]" />
        <SkeletonBox className="h-8 w-3/4 max-w-md" />
        <SkeletonBox className="h-4 w-full max-w-xl" />
        <div className="flex flex-wrap gap-3 pt-1">
          <SkeletonBox className="h-11 w-40 rounded-[12px]" />
          <SkeletonBox className="h-11 w-36 rounded-[12px]" />
        </div>
      </div>

      {/* Horizontal / Grid cards skeleton */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <SkeletonBox className="h-6 w-48" />
          <SkeletonBox className="h-5 w-20" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <CardSkeleton withImage />
          <CardSkeleton withImage />
          <CardSkeleton withImage />
        </div>
      </div>
    </div>
  );
}
