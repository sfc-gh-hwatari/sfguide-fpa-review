'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { PageHead, Panel } from '@/components/app-shell';
import { CommentPanel, FavBadge, Var } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { EmptyBlock, ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { useAccount } from '@/components/use-fpa';
import { favorable, int, man, manSigned, monthLabel, pct, roundToTotal, variancePct } from '@/lib/finance';
import { cn } from '@/lib/utils';

const DRIVER_NAME: Record<string, string> = { VOLUME: '売上数量', MIX: '構成', PRICE: '売上単価', FX: '為替', COST_RATE: '原価率', LOGISTICS: '物流費', ADVERTISING: '広告宣伝費', PERSONNEL: '人件費', OTHER: 'その他' };

export function AccountView({ code }: { code: string }) {
  const { meta, month } = useFiscal();
  const { data, error, isLoading } = useAccount(code, month);
  const acc = meta?.accounts.find((a) => a.code === code);

  const chart = useMemo(
    () =>
      (data?.monthly ?? []).map((r) => ({
        name: monthLabel(r.month),
        予算: Math.round(r.budget / 100) / 10,
        実績: r.actual === null ? null : Math.round(r.actual / 100) / 10,
        前年: Math.round(r.priorYear / 100) / 10,
      })),
    [data],
  );

  if (!meta || !month) return <LoadingBlock rows={8} />;
  if (!acc) return <ErrorBlock error={new Error('この科目は見つかりませんでした。')} />;
  const leaves = meta.accounts.filter((a) => a.type === 'REVENUE' || a.type === 'COST');
  const deptName = (c: string) => meta.depts.find((d) => d.code === c)?.name ?? c;

  const ytd = data
    ? data.monthly.filter((r) => r.month <= month).reduce((s, r) => ({ b: s.b + r.budget, a: s.a + (r.actual ?? 0), p: s.p + r.priorYear }), { b: 0, a: 0, p: 0 })
    : null;
  const good = ytd ? favorable(acc.type, ytd.a, ytd.b) : 0;
  const bridgeTotal = data?.bridge.reduce((s, b) => s + b.amount, 0) ?? 0;
  const bridgeShown = data ? roundToTotal(data.bridge.map((b) => b.amount)) : [];

  return (
    <div>
      <PageHead title={`科目の詳細：${acc.name}`} sub={`4月〜${monthLabel(month)}の累計と月次の推移（百万円）。${acc.type === 'REVENUE' ? '収益の科目' : '費用の科目'}です。`}>
        <span className="text-[12px] text-muted-foreground">科目</span>
      </PageHead>
      <div className="-mt-2 mb-4 flex flex-wrap gap-1.5" role="navigation" aria-label="科目を選ぶ">
        {leaves.map((a) => (
          <Link
            key={a.code}
            href={`/accounts/${a.code}/`}
            className={cn('rounded-sm border px-2.5 py-1 text-[13px]', a.code === code ? 'border-gold bg-gold font-bold text-white dark:text-[#0d1528]' : 'bg-card hover:border-gold/70')}
            aria-current={a.code === code ? 'page' : undefined}
          >
            {a.name}
          </Link>
        ))}
      </div>

      {error ? (
        <ErrorBlock error={error} />
      ) : isLoading || !data || !ytd ? (
        <LoadingBlock rows={10} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: '累計の実績', v: man(ytd.a) },
              { label: '累計の予算', v: man(ytd.b) },
              { label: '前年同期', v: man(ytd.p) },
            ].map((k) => (
              <div key={k.label} className="rounded-md border bg-card px-4 py-3">
                <div className="caps">{k.label}</div>
                <div className="num mt-1 text-[22px] font-semibold">{k.v}</div>
              </div>
            ))}
            <div className="rounded-md border bg-card px-4 py-3">
              <div className="caps flex items-center justify-between">
                予算との差 <FavBadge good={good} />
              </div>
              <div className="mt-1 text-[22px] font-semibold">
                <Var value={ytd.a - ytd.b} good={good} />
              </div>
              <div className="num text-[12px] text-muted-foreground">{pct(variancePct(ytd.a, ytd.b))}</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Panel title="月次の予算・実績・前年（FY2026）">
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => v.toLocaleString('ja-JP')} />
                    <Tooltip
                      formatter={(v) => (typeof v === 'number' ? `${v.toLocaleString('ja-JP', { minimumFractionDigits: 1 })} 百万円` : '—')}
                      contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {[
                      <Bar key="b" dataKey="予算" fill="var(--chart-budget)" barSize={13} />,
                      <Bar key="a" dataKey="実績" fill="var(--chart-actual)" barSize={13} />,
                      <Line key="p" dataKey="前年" stroke="var(--chart-py)" strokeWidth={2} dot={{ r: 2.5 }} type="monotone" />,
                    ]}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="部門別（累計）">
              {data.byDept.length === 0 ? (
                <EmptyBlock>部門別の行がありません。</EmptyBlock>
              ) : (
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>部門</th>
                      <th>予算</th>
                      <th>実績</th>
                      <th>差異</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byDept.map((r) => (
                      <tr key={r.dept}>
                        <td>{deptName(r.dept)}</td>
                        <td>{man(r.budget)}</td>
                        <td>{man(r.actual)}</td>
                        <td>
                          <Var value={r.actual - r.budget} good={favorable(acc.type, r.actual, r.budget)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {data.headcount ? (
                <>
                  <div className="caps mb-1 mt-4">{monthLabel(month)}末の人員（名）</div>
                  <table className="fin-table">
                    <thead>
                      <tr>
                        <th>部門</th>
                        <th>予算</th>
                        <th>実績</th>
                        <th>差</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.headcount.map((h) => (
                        <tr key={h.dept}>
                          <td>{deptName(h.dept)}</td>
                          <td>{int(h.budget)}</td>
                          <td>{int(h.actual)}</td>
                          <td className={h.actual < h.budget ? 'fav' : h.actual > h.budget ? 'unfav' : ''}>{h.actual - h.budget === 0 ? '±0' : h.actual - h.budget > 0 ? `+${h.actual - h.budget}` : `△${h.budget - h.actual}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : null}
            </Panel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              {data.drill ? (
                <Panel title={`内訳：${data.drill.title}（累計）`} aside={<SfChip>{code === '4000' ? 'SALES_DETAIL' : code.startsWith('5') ? 'ACTUALS のセグメント' : 'VENDOR_SPEND'}</SfChip>}>
                  <div className="overflow-x-auto">
                    <table className="fin-table">
                      <thead>
                        <tr>
                          <th>{code === '4000' ? '製品カテゴリ' : '項目'}</th>
                          <th>予算</th>
                          <th>実績</th>
                          <th>差異</th>
                          {code === '4000' ? <th>数量（千個）</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {data.drill.rows.map((r) => (
                          <tr key={r.item}>
                            <td>{r.item}</td>
                            <td>{man(r.budget)}</td>
                            <td>{man(r.actual)}</td>
                            <td>
                              <Var value={r.actual - r.budget} good={favorable(acc.type, r.actual, r.budget)} />
                            </td>
                            {code === '4000' ? (
                              <td className="text-muted-foreground">
                                {int(r.volumeBudget)} → {int(r.volumeActual)}
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              ) : null}
              {data.bridge.length ? (
                <Panel title="差異ブリッジでの要因（累計、営業利益への影響）" aside={<Link href="/bridge/" className="underline underline-offset-2">ブリッジ全体へ</Link>}>
                  <table className="fin-table">
                    <thead>
                      <tr>
                        <th>要因 · 内訳</th>
                        <th>影響</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.bridge.map((b, i) => (
                        <tr key={`${b.driver}-${b.item}`}>
                          <td>
                            <span className="mr-1.5 text-[11px] text-muted-foreground">{DRIVER_NAME[b.driver]}</span>
                            {b.name}
                          </td>
                          <td>
                            <Var value={bridgeShown[i]} good={bridgeShown[i]} />
                          </td>
                        </tr>
                      ))}
                      <tr className="total">
                        <td>計</td>
                        <td>{manSigned(bridgeTotal)}</td>
                      </tr>
                    </tbody>
                  </table>
                </Panel>
              ) : !data.drill ? (
                <Panel title="内訳">
                  <EmptyBlock>この科目には取引先・製品別の内訳データがありません。部門別の表と AI のコメントを見てください。</EmptyBlock>
                </Panel>
              ) : null}
            </div>
            <CommentPanel comment={data.comment} kind="ACCOUNT" code={code} title="差異のコメント（下書き）" refreshKey="account" />
          </div>
        </>
      )}
    </div>
  );
}
