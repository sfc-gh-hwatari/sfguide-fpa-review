'use client';

import { Copy, RefreshCw, Sparkles } from 'lucide-react';
import { useState } from 'react';

import { SfChip } from '@/components/states';
import { postJson, useRefresh } from '@/components/use-fpa';
import { copyText } from '@/lib/clipboard';
import { dateTimeShort, manSigned, pct } from '@/lib/finance';
import type { Commentary } from '@/lib/types';
import { cn } from '@/lib/utils';

const PREFIX = '【サンプル】';

// The model writes amounts without digit grouping (「20129.8百万円」). Group the integer part of amounts
// before a money or unit word only, so years (2026年) and codes are left as written.
const AMOUNT = /(\d{4,})(\.\d+)?(?=\s?(?:百万円|千円|万円|円|千個|千台|万個|個|件|ドル))/g;
/** Digit grouping for amounts in AI text (and in what is copied from it). */
export const groupAmounts = (text: string) => text.replace(AMOUNT, (_, int: string, dec = '') => Number(int).toLocaleString('ja-JP') + dec);
const grouped = groupAmounts;

/** AI text. The sample prefixes it with 【サンプル】 (lib/sample/api.ts); show that mark in gold. */
export function AiText({ text, className }: { text: string; className?: string }) {
  if (text.startsWith(PREFIX)) {
    return (
      <span className={className}>
        <span className="sample-prefix">{PREFIX}</span>
        {grouped(text.slice(PREFIX.length))}
      </span>
    );
  }
  return <span className={className}>{grouped(text)}</span>;
}

/** A variance in 百万円 colored by whether it is good for operating profit. */
export function Var({ value, good, className, pctOf }: { value: number; good: number; className?: string; pctOf?: number | null }) {
  const tone = Math.abs(good) < 50 ? '' : good > 0 ? 'fav' : 'unfav';
  return (
    <span className={cn('num', tone, className)}>
      {manSigned(value)}
      {pctOf !== undefined ? <span className="ml-1 text-[0.85em] opacity-80">{pct(pctOf)}</span> : null}
    </span>
  );
}

export function FavBadge({ good }: { good: number }) {
  if (Math.abs(good) < 50) return <span className="text-[11px] text-muted-foreground">予算どおり</span>;
  return (
    <span className={cn('rounded-sm px-1.5 py-0.5 text-[11px] font-bold', good > 0 ? 'bg-fav-soft text-fav' : 'bg-unfav-soft text-unfav')}>
      {good > 0 ? '有利' : '不利'}
    </span>
  );
}

/** AI comment for an account or a department, with 「作り直す」 (AI_COMPLETE again in Live). */
export function CommentPanel({ comment, kind, code, title, refreshKey }: { comment: Commentary | null; kind: 'ACCOUNT' | 'DEPT'; code: string; title: string; refreshKey: string }) {
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function regenerate() {
    setBusy(true);
    setError(null);
    try {
      await postJson('/api/ai/regenerate', { kind, key: code });
      await refresh(refreshKey);
    } catch (e) {
      setError(e instanceof Error ? e.message : '作り直せませんでした。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-md border border-gold/50 bg-card p-4" aria-busy={busy}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-gold" aria-hidden />
        <h2 className="text-[15px] font-bold">{title}</h2>
        <SfChip>AI_COMPLETE（claude-sonnet-4-5）</SfChip>
        <div className="ml-auto flex items-center gap-1.5">
          {comment ? (
            <button
              type="button"
              onClick={async () => setCopied(await copyText(groupAmounts(`${comment.headline}\n\n${comment.comment}\n\n${comment.points.map((p) => `- ${p}`).join('\n')}`)))}
              className="inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-xs"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
              {copied ? 'コピーしました' : 'コピー'}
            </button>
          ) : null}
          <button type="button" onClick={regenerate} disabled={busy} className="inline-flex h-7 items-center gap-1 rounded-sm border border-gold/70 px-2 text-xs font-bold disabled:opacity-60">
            <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} aria-hidden />
            {busy ? '作成中…' : '作り直す'}
          </button>
        </div>
      </div>
      {busy ? (
        <p className="py-6 text-center text-sm text-muted-foreground">数字と部門の見込みの理由を AI_COMPLETE に渡して、コメントを作っています…</p>
      ) : comment ? (
        <div className="space-y-3 text-[14px] leading-7">
          <p className="text-[15px] font-bold">
            <AiText text={comment.headline} />
          </p>
          <p>
            <AiText text={comment.comment} />
          </p>
          {comment.points.length ? (
            <div>
              <div className="caps mb-1">根拠</div>
              <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
                {comment.points.map((p) => (
                  <li key={p}>
                    <AiText text={p} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {comment.questions.length ? (
            <div>
              <div className="caps mb-1">部門に確認したいこと</div>
              <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
                {comment.questions.map((p) => (
                  <li key={p}>
                    <AiText text={p} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-[11px] text-muted-foreground">
            {comment.key.startsWith('D') ? '部門' : '科目'}の 4 月からの累計（最新の締め月まで）の数字だけを渡して作成 · {dateTimeShort(comment.generatedAt)}
          </p>
        </div>
      ) : (
        <p className="py-4 text-sm text-muted-foreground">まだコメントがありません。「作り直す」で作れます。</p>
      )}
      {error ? <p className="mt-2 text-sm text-unfav">{error}</p> : null}
    </section>
  );
}
