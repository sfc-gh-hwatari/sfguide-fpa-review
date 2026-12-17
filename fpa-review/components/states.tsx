'use client';

import { AlertTriangle, Inbox } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';

export function LoadingBlock({ rows = 4, label = '読み込んでいます' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-5 w-full" style={{ width: `${92 - i * 9}%` }} />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error && /[ぁ-んァ-ン一-龥]/.test(error.message) ? error.message : 'データを読み込めませんでした。';
  return (
    <div className="flex items-start gap-3 rounded-md border border-unfav/40 bg-unfav-soft/60 px-4 py-3 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-unfav" aria-hidden />
      <div className="flex-1">
        <p className="font-bold">表示できませんでした</p>
        <p className="mt-0.5 text-muted-foreground">{message}</p>
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="text-xs font-bold underline underline-offset-2">
          もう一度
        </button>
      ) : null}
    </div>
  );
}

export function EmptyBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-dashed px-4 py-6 text-sm text-muted-foreground">
      <Inbox className="h-4 w-4" aria-hidden />
      {children}
    </div>
  );
}

/** A small label naming the Snowflake feature behind a part of the screen. */
export function SfChip({ children }: { children: React.ReactNode }) {
  return <span className="sf-chip">{children}</span>;
}
