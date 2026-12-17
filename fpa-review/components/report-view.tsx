'use client';

import { Copy, RefreshCw, Sparkles } from 'lucide-react';
import { useState } from 'react';

import { PageHead, Panel } from '@/components/app-shell';
import { AiText, groupAmounts } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { EmptyBlock, ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { postJson, useRefresh, useReport } from '@/components/use-fpa';
import { copyText } from '@/lib/clipboard';
import { dateTimeShort, monthLong } from '@/lib/finance';
import type { ReportContent } from '@/lib/types';
import { cn } from '@/lib/utils';

type Obj = Record<string, unknown>;
const n1 = (v: unknown) => (typeof v === 'number' ? (v < 0 ? `△${Math.abs(v).toLocaleString('ja-JP', { minimumFractionDigits: 1 })}` : v.toLocaleString('ja-JP', { minimumFractionDigits: 1 })) : v === null || v === undefined ? '—' : String(v));
const signed = (v: unknown) => (typeof v === 'number' ? (v > 0 ? `+${n1(v)}` : v === 0 ? '±0.0' : n1(v)) : '—');
const pctS = (v: unknown) => (typeof v === 'number' ? (v > 0 ? `+${v.toFixed(1)}%` : v < 0 ? `△${Math.abs(v).toFixed(1)}%` : '0.0%') : '—');

function toMarkdown(c: ReportContent, month: string): string {
  const g = groupAmounts;
  return [`# ${g(c.title)}`, '', `## 概況`, g(c.overview), '', `## 主な差異`, g(c.variances), '', `## 着地見込み`, g(c.landing), '', `## 確認したいこと`, ...c.questions.map((q) => `- ${g(q)}`), '', `（${monthLong(month)}の数字から AI_COMPLETE で作成した下書き。単位は百万円）`].join('\n');
}

function LinesTable({ title, rows }: { title: string; rows: Obj[] }) {
  return (
    <div>
      <div className="caps mb-1">{title}</div>
      <table className="fin-table">
        <thead>
          <tr>
            <th>科目</th>
            <th>予算</th>
            <th>実績</th>
            <th>差異</th>
            <th>差異率</th>
            <th>前年</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.line)}>
              <td>{String(r.line)}</td>
              <td>{n1(r.budget)}</td>
              <td>{n1(r.actual)}</td>
              <td>{signed(r.variance)}</td>
              <td>{pctS(r.variance_pct)}</td>
              <td className="text-muted-foreground">{n1(r.prior_year)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportView() {
  const { month } = useFiscal();
  const { data, error, isLoading } = useReport(month);
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!month) return <LoadingBlock rows={8} />;
  const c = data?.content ?? null;
  const facts = (data?.facts ?? null) as Obj | null;

  async function regenerate() {
    setBusy(true);
    setErr(null);
    try {
      await postJson('/api/ai/regenerate', { kind: 'REPORT', key: month });
      await refresh('report');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '作り直せませんでした。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHead title="月次レポート" sub={`${month ? monthLong(month) : ''}の経営会議に出すコメントの下書きと、その元にした数字`} chips={<SfChip>AI_COMPLETE（構造化出力）</SfChip>}>
        {c ? (
          <button type="button" onClick={async () => setCopied(await copyText(toMarkdown(c, month)))} className="inline-flex h-8 items-center gap-1.5 rounded-sm border px-3 text-[13px]">
            <Copy className="h-3.5 w-3.5" aria-hidden />
            {copied ? 'コピーしました' : 'Markdown でコピー'}
          </button>
        ) : null}
        <button type="button" onClick={regenerate} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-gold px-3 text-[13px] font-bold disabled:opacity-60">
          <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} aria-hidden />
          {busy ? '作成中…' : '作り直す'}
        </button>
      </PageHead>
      {err ? <p className="mb-3 text-[13px] text-unfav">{err}</p> : null}

      {error ? (
        <ErrorBlock error={error} />
      ) : isLoading || !data ? (
        <LoadingBlock rows={10} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <article className="rounded-md border bg-card p-6 shadow-[0_1px_0_var(--rule)]" aria-busy={busy}>
            {busy ? (
              <p className="py-16 text-center text-sm text-muted-foreground">右の数字を AI_COMPLETE に渡して、レポートの下書きを作っています…</p>
            ) : !c ? (
              <EmptyBlock>この月のレポートはまだありません。「作り直す」で作れます。</EmptyBlock>
            ) : (
              <>
                <div className="flex items-start gap-2 border-b-2 border-foreground pb-3">
                  <Sparkles className="mt-1 h-4 w-4 shrink-0 text-gold" aria-hidden />
                  <h2 className="text-[18px] font-bold leading-snug">
                    <AiText text={c.title} />
                  </h2>
                </div>
                {[
                  { h: '概況', t: c.overview },
                  { h: '主な差異', t: c.variances },
                  { h: '着地見込み', t: c.landing },
                ].map((s) => (
                  <section key={s.h} className="mt-4">
                    <h3 className="mb-1 border-l-[3px] border-gold pl-2 text-[14px] font-bold">{s.h}</h3>
                    <p className="text-[14px] leading-7">
                      <AiText text={s.t} />
                    </p>
                  </section>
                ))}
                <section className="mt-4">
                  <h3 className="mb-1 border-l-[3px] border-gold pl-2 text-[14px] font-bold">確認したいこと</h3>
                  <ul className="list-disc space-y-1 pl-5 text-[14px] leading-7">
                    {c.questions.map((q) => (
                      <li key={q}>
                        <AiText text={q} />
                      </li>
                    ))}
                  </ul>
                </section>
                <p className="mt-5 border-t pt-2 text-[11px] text-muted-foreground">
                  右の数字だけを渡して作った下書きです（{data.model} · {dateTimeShort(data.generatedAt)}）。会議に出す前に、数字と表現を確かめてください。
                </p>
              </>
            )}
          </article>

          <Panel title="元にした数字（百万円）" aside={<span>V_AI_FACTS_REPORT</span>}>
            {!facts ? (
              <EmptyBlock>数字がありません。</EmptyBlock>
            ) : (
              <div className="space-y-4 overflow-x-auto">
                {Array.isArray(facts.this_month) ? <LinesTable title="当月" rows={facts.this_month as Obj[]} /> : null}
                {Array.isArray(facts.year_to_date) ? <LinesTable title="累計" rows={facts.year_to_date as Obj[]} /> : null}
                {Array.isArray(facts.bridge_year_to_date) ? (
                  <div>
                    <div className="caps mb-1">差異ブリッジ（累計、営業利益への影響）</div>
                    <table className="fin-table">
                      <tbody>
                        {(facts.bridge_year_to_date as Obj[]).map((r) => (
                          <tr key={String(r.driver)}>
                            <td>{String(r.driver)}</td>
                            <td className={typeof r.effect_on_operating_profit === 'number' ? (r.effect_on_operating_profit >= 0 ? 'fav' : 'unfav') : ''}>{signed(r.effect_on_operating_profit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {Array.isArray(facts.full_year) ? (
                  <div>
                    <div className="caps mb-1">通期</div>
                    <table className="fin-table">
                      <thead>
                        <tr>
                          <th>科目</th>
                          <th>通期予算</th>
                          <th>着地</th>
                          <th>予算との差</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(facts.full_year as Obj[]).map((r) => (
                          <tr key={String(r.line)}>
                            <td>{String(r.line)}</td>
                            <td>{n1(r.fy_budget)}</td>
                            <td>{n1(r.landing)}</td>
                            <td>{signed(r.landing_vs_budget)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {typeof facts.landing_method === 'string' ? <p className="mt-1 text-[11px] text-muted-foreground">{facts.landing_method}</p> : null}
                  </div>
                ) : null}
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
