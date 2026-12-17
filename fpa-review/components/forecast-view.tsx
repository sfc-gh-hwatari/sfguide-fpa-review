'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { PageHead, Panel, Segmented } from '@/components/app-shell';
import { FavBadge, Var } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { useForecast, useSubmissions, useTrend } from '@/components/use-fpa';
import {
  LANDING_MODES,
  LINE_ORDER,
  goodSign,
  leafLandings,
  lineLandings,
  man,
  monthLabel,
  monthlyLanding,
  pct,
  submissionEffect,
  variancePct,
  type LandingMode,
} from '@/lib/finance';
import { cn } from '@/lib/utils';

export function ForecastView() {
  const { meta } = useFiscal();
  const fc = useForecast();
  const subs = useSubmissions();
  const trend = useTrend();
  const [mode, setMode] = useState<LandingMode>('approved');
  const [dept, setDept] = useState<string>('ALL');

  const calc = useMemo(() => {
    if (!meta || !fc.data || !subs.data) return null;
    const leaves = leafLandings(fc.data.lines, fc.data.components, subs.data, mode);
    const lines = lineLandings(leaves, meta.accounts, dept === 'ALL' ? undefined : dept);
    const ml = lineLandings(leafLandings(fc.data.lines, fc.data.components, subs.data, 'ml'), meta.accounts, dept === 'ALL' ? undefined : dept);
    const monthly = monthlyLanding(
      fc.data.components.filter((c) => dept === 'ALL' || c.dept === dept),
      subs.data,
      meta.accounts,
      mode,
    );
    return { leaves, lines, ml, monthly };
  }, [meta, fc.data, subs.data, mode, dept]);

  const chart = useMemo(() => {
    if (!calc || !trend.data || !meta || dept !== 'ALL') return [];
    const op = trend.data.filter((r) => r.account === '8000');
    return op.map((r) => {
      const f = calc.monthly.find((m) => m.month === r.month);
      const k = (v: number) => Math.round(v / 100) / 10;
      return {
        name: monthLabel(r.month),
        予算: k(r.budget),
        実績: r.actual === null ? null : k(r.actual),
        見込み: f ? k(f.value) : r.month === meta.lastClosed && r.actual !== null ? k(r.actual) : null,
        幅: f ? [k(f.low), k(f.high)] : null,
      };
    });
  }, [calc, trend.data, meta, dept]);

  if (!meta) return <LoadingBlock rows={8} />;
  const error = fc.error || subs.error;
  const accType = (c: string) => meta.accounts.find((a) => a.code === c)?.type ?? 'COST';
  const accName = (c: string) => meta.accounts.find((a) => a.code === c)?.name ?? c;
  const deptName = (c: string) => meta.depts.find((d) => d.code === c)?.name ?? c;

  const op = calc?.lines.get('8000');
  const opMl = calc?.ml.get('8000');
  const pending = (subs.data ?? []).filter((s) => s.status === '提出済み' || s.status === '下書き' || s.status === '差し戻し');
  const movers = calc
    ? calc.leaves
        .filter((l) => dept === 'ALL' || l.dept === dept)
        .map((l) => ({ ...l, good: (l.landing - l.fyBudget) * goodSign(accType(l.account)) }))
        .sort((a, b) => Math.abs(b.good) - Math.abs(a.good))
        .slice(0, 6)
    : [];

  return (
    <div>
      <PageHead
        title="着地見込み"
        sub={`通期（2026年4月〜2027年3月）。${monthLabel(meta.lastClosed)}までの実績に、残りの ${meta.remaining.length} か月を足します（百万円）`}
        chips={
          <>
            <SfChip>ML Functions の FORECAST（科目×部門 29 系列）</SfChip>
            <SfChip>部門の見込み（承認済み）</SfChip>
          </>
        }
      >
        <Segmented label="残りの月の置き方" value={mode} onChange={setMode} options={LANDING_MODES.map((m) => ({ value: m.mode, label: m.label }))} />
      </PageHead>

      <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 text-[12px]">
        <span className="text-muted-foreground">{LANDING_MODES.find((m) => m.mode === mode)?.note}</span>
        <label className="ml-auto flex items-center gap-1.5">
          <span className="text-muted-foreground">部門</span>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-8 rounded-sm border bg-card px-2 text-[13px]">
            <option value="ALL">全社</option>
            {meta.depts.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <ErrorBlock error={error} />
      ) : !calc || !op || !opMl ? (
        <LoadingBlock rows={10} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-md border border-gold/60 bg-card p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] font-bold">通期の営業利益（着地）</span>
                <FavBadge good={op.landing - op.fyBudget} />
              </div>
              <div className="num mt-2 text-[30px] font-semibold leading-none">{man(op.landing)}</div>
              <p className="num mt-1 text-[11px] text-muted-foreground">
                予測の幅 {man(op.low)} 〜 {man(op.high)}（月ごとの 80% 区間を足した目安）
              </p>
            </div>
            <div className="rounded-md border bg-card p-4">
              <div className="text-[13px] font-bold">予算との差</div>
              <div className="mt-2 text-[26px] font-semibold leading-none">
                <Var value={op.landing - op.fyBudget} good={op.landing - op.fyBudget} />
              </div>
              <p className="num mt-1 text-[12px] text-muted-foreground">
                予算 {man(op.fyBudget)} · {pct(variancePct(op.landing, op.fyBudget))} · 前年 {man(op.fyPriorYear)}
              </p>
            </div>
            <div className="rounded-md border bg-card p-4">
              <div className="text-[13px] font-bold">ML の予測だけの場合との差</div>
              <div className="mt-2 text-[26px] font-semibold leading-none">
                <Var value={op.landing - opMl.landing} good={op.landing - opMl.landing} />
              </div>
              <p className="num mt-1 text-[12px] text-muted-foreground">ML の予測だけ {man(opMl.landing)}（部門の見込みを使わない）</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <Panel title={dept === 'ALL' ? '営業利益の月次（実績と見込み）' : `${deptName(dept)}の科目別の着地`}>
              {dept === 'ALL' ? (
                trend.isLoading ? (
                  <LoadingBlock rows={6} />
                ) : (
                  <div className="h-[270px]" aria-label="営業利益の月次。4月から11月は実績、12月から3月は見込みと予測の幅">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} width={50} />
                        <Tooltip
                          formatter={(v) =>
                            Array.isArray(v) ? `${v[0]} 〜 ${v[1]} 百万円` : typeof v === 'number' ? `${v.toLocaleString('ja-JP', { minimumFractionDigits: 1 })} 百万円` : '—'
                          }
                          contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', fontSize: 12 }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        {[
                          <Area key="r" dataKey="幅" fill="var(--gold)" fillOpacity={0.18} stroke="none" name="予測の幅（80%）" />,
                          <Line key="b" dataKey="予算" stroke="var(--chart-budget)" strokeWidth={2} strokeDasharray="4 3" dot={false} />,
                          <Line key="a" dataKey="実績" stroke="var(--chart-actual)" strokeWidth={2.5} dot={{ r: 2.5 }} />,
                          <Line key="f" dataKey="見込み" stroke="var(--gold)" strokeWidth={2.5} dot={{ r: 3 }} />,
                        ]}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )
              ) : (
                <p className="text-[13px] text-muted-foreground">部門を選んでいるときは、下の表で科目別の着地を見てください。</p>
              )}
            </Panel>
            <Panel title="着地を大きく動かしている科目×部門" aside={<span>着地 − 通期予算（色は利益への有利・不利）</span>}>
              <ol className="divide-y">
                {movers.map((m) => (
                  <li key={`${m.account}-${m.dept}`} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1">
                      <Link href={`/accounts/${m.account}/`} className="block text-[14px] font-bold hover:underline">
                        {accName(m.account)}
                      </Link>
                      <span className="block truncate text-[12px] text-muted-foreground">
                        {deptName(m.dept)} · 残り {Object.values(m.source).filter((s) => s === 'submission').length ? '部門の見込み' : 'ML の予測'}
                      </span>
                    </span>
                    <Var value={m.landing - m.fyBudget} good={m.good} className="text-[14px] font-semibold" />
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Panel title={`損益の着地（${dept === 'ALL' ? '全社' : deptName(dept)}）`}>
              <div className="overflow-x-auto">
                <table className="fin-table min-w-[600px] [&_td]:!px-2 [&_th]:!px-2">
                  <thead>
                    <tr>
                      <th>科目</th>
                      <th>通期予算</th>
                      <th>累計実績</th>
                      <th>残り（見込み）</th>
                      <th>着地</th>
                      <th>予算との差</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LINE_ORDER.filter((c) => calc.lines.has(c)).map((c) => {
                      const l = calc.lines.get(c)!;
                      const t = accType(c);
                      return (
                        <tr key={c} className={cn(c === '8000' ? 'total' : ['5000', '6000', '7000'].includes(c) ? 'subtotal' : undefined)}>
                          <td className={cn(!['4000', '5000', '6000', '7000', '8000'].includes(c) && 'pl-5')}>{accName(c)}</td>
                          <td>{man(l.fyBudget)}</td>
                          <td>{man(l.ytdActual)}</td>
                          <td>{man(l.landing - l.ytdActual)}</td>
                          <td className="font-semibold">{man(l.landing)}</td>
                          <td>
                            <Var value={l.landing - l.fyBudget} good={(l.landing - l.fyBudget) * goodSign(t)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel title="承認待ちの見込みを反映すると" aside={<Link href="/submissions/" className="underline underline-offset-2">部門の見込みへ</Link>}>
              {pending.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">承認待ちの見込みはありません。</p>
              ) : (
                <ul className="divide-y">
                  {pending.map((s) => {
                    const eff = submissionEffect(s, fc.data!.components, meta.accounts);
                    return (
                      <li key={s.id} className="flex items-center gap-3 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-bold">
                            {deptName(s.dept)} · {accName(s.account)}
                          </span>
                          <span className="block text-[12px] text-muted-foreground">{s.status} · 12〜3月 計 {man(s.amounts.reduce((a, b) => a + b.amount, 0))}</span>
                        </span>
                        <span className="text-right">
                          <Var value={eff} good={eff} className="block text-[14px] font-semibold" />
                          <span className="block text-[11px] text-muted-foreground">ML の予測との差</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">
                営業利益への影響。承認すると「承認済みを反映」の着地に入ります。ML の予測の平均誤差（MAPE、交差検証）：
                {(() => {
                  const ms = fc.data!.lines.map((l) => l.mape).filter((v): v is number => v !== null);
                  return ms.length ? ` ${(ms.reduce((a, b) => a + b, 0) / ms.length * 100).toFixed(1)}%（${ms.length} 系列の平均）` : ' —';
                })()}
              </p>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
