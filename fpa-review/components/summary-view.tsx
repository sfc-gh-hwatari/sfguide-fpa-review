'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { PageHead, Panel, Segmented } from '@/components/app-shell';
import { FavBadge, Var } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { useForecast, usePl, useSubmissions, useTrend } from '@/components/use-fpa';
import { favorable, goodSign, leafLandings, lineLandings, man, monthLabel, monthLong, variancePct } from '@/lib/finance';
import type { Account, Meta } from '@/lib/types';

type View = 'MONTH' | 'YTD' | 'FY';
const KPIS = [
  { code: '4000', label: '売上高' },
  { code: '6000', label: '売上総利益' },
  { code: '7000', label: '販管費' },
  { code: '8000', label: '営業利益' },
];

interface Tile {
  code: string;
  label: string;
  type: Account['type'];
  actual: number;
  budget: number;
  py: number;
  range?: [number, number];
}

function KpiTile({ t, view }: { t: Tile; view: View }) {
  const good = favorable(t.type, t.actual, t.budget);
  const goodPy = favorable(t.type, t.actual, t.py);
  return (
    <div className="rounded-md border bg-card p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-bold">{t.label}</span>
        <FavBadge good={good} />
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-[28px] font-semibold leading-none">{man(t.actual)}</span>
        <span className="text-[11px] text-muted-foreground">百万円{view === 'FY' ? '（着地）' : ''}</span>
      </div>
      {t.range ? (
        <p className="num mt-1 text-[11px] text-muted-foreground">
          予測の幅 {man(t.range[0])} 〜 {man(t.range[1])}
        </p>
      ) : null}
      <dl className="mt-3 grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 gap-y-1 border-t pt-2 text-[12px]">
        <dt className="text-muted-foreground">予算</dt>
        <dd className="num text-right">{man(t.budget)}</dd>
        <dd className="text-right">
          <Var value={t.actual - t.budget} good={good} pctOf={variancePct(t.actual, t.budget)} />
        </dd>
        <dt className="text-muted-foreground">前年</dt>
        <dd className="num text-right">{man(t.py)}</dd>
        <dd className="text-right">
          <Var value={t.actual - t.py} good={goodPy} pctOf={variancePct(t.actual, t.py)} />
        </dd>
      </dl>
    </div>
  );
}

function TrendChart({ meta }: { meta: Meta }) {
  const { data, error, isLoading } = useTrend();
  const [line, setLine] = useState<'8000' | '4000'>('8000');
  const rows = useMemo(
    () =>
      (data ?? [])
        .filter((r) => r.account === line)
        .map((r) => ({
          name: monthLabel(r.month),
          予算: Math.round(r.budget / 100) / 10,
          実績: r.actual === null ? null : Math.round(r.actual / 100) / 10,
          前年: Math.round(r.priorYear / 100) / 10,
        })),
    [data, line],
  );
  return (
    <Panel
      title="月次の推移（FY2026）"
      aside={
        <Segmented
          label="科目"
          value={line}
          onChange={setLine}
          options={[
            { value: '8000', label: '営業利益' },
            { value: '4000', label: '売上高' },
          ]}
        />
      }
    >
      {error ? (
        <ErrorBlock error={error} />
      ) : isLoading ? (
        <LoadingBlock rows={6} />
      ) : (
        <div className="h-[260px]" aria-label={`${line === '8000' ? '営業利益' : '売上高'}の月次推移。予算・実績・前年`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => v.toLocaleString('ja-JP')} />
              <Tooltip
                formatter={(v) => (typeof v === 'number' ? `${v.toLocaleString('ja-JP', { minimumFractionDigits: 1 })} 百万円` : '—')}
                contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {[
                <Bar key="b" dataKey="予算" fill="var(--chart-budget)" barSize={14} />,
                <Bar key="a" dataKey="実績" fill="var(--chart-actual)" barSize={14} />,
                <Line key="p" dataKey="前年" stroke="var(--chart-py)" strokeWidth={2} dot={{ r: 2.5 }} type="monotone" />,
              ]}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground">
        {meta.remaining.length ? `${monthLabel(meta.remaining[0])}以降は未決算のため、予算と前年だけを表示しています。` : ''}
      </p>
    </Panel>
  );
}

export function SummaryView() {
  const { meta, month, metaError } = useFiscal();
  const [view, setView] = useState<View>('YTD');
  const pl = usePl(month, view === 'MONTH' ? 'MONTH' : 'YTD');
  const fc = useForecast();
  const subs = useSubmissions();

  const accounts = useMemo(() => meta?.accounts ?? [], [meta]);
  const leaves = useMemo(
    () => (fc.data && subs.data ? leafLandings(fc.data.lines, fc.data.components, subs.data, 'approved') : null),
    [fc.data, subs.data],
  );

  if (metaError) return <ErrorBlock error={metaError} />;
  if (!meta || !month) return <LoadingBlock rows={8} />;

  const accType = (code: string) => accounts.find((a) => a.code === code)?.type ?? 'COST';
  const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
  const deptName = (code: string) => meta.depts.find((d) => d.code === code)?.name ?? code;

  let tiles: Tile[] | null = null;
  let top: { account: string; dept: string; variance: number; good: number }[] = [];
  if (view === 'FY') {
    if (leaves) {
      const lines = lineLandings(leaves, accounts);
      tiles = KPIS.map((k) => {
        const l = lines.get(k.code);
        return { ...k, type: accType(k.code), actual: l?.landing ?? 0, budget: l?.fyBudget ?? 0, py: l?.fyPriorYear ?? 0, range: l ? [l.low, l.high] : undefined };
      });
      top = leaves
        .map((l) => ({ account: l.account, dept: l.dept, variance: l.landing - l.fyBudget, good: (l.landing - l.fyBudget) * goodSign(accType(l.account)) }))
        .sort((a, b) => Math.abs(b.good) - Math.abs(a.good))
        .slice(0, 5);
    }
  } else if (pl.data) {
    const all = pl.data.rows.filter((r) => r.dept === 'ALL');
    tiles = KPIS.map((k) => {
      const r = all.find((x) => x.account === k.code);
      return { ...k, type: accType(k.code), actual: r?.actual ?? 0, budget: r?.budget ?? 0, py: r?.priorYear ?? 0 };
    });
    top = pl.data.rows
      .filter((r) => r.dept !== 'ALL' && ['REVENUE', 'COST'].includes(accType(r.account)))
      .map((r) => ({ account: r.account, dept: r.dept, variance: r.actual - r.budget, good: favorable(accType(r.account), r.actual, r.budget) }))
      .sort((a, b) => Math.abs(b.good) - Math.abs(a.good))
      .slice(0, 5);
  }
  const loading = view === 'FY' ? fc.isLoading || subs.isLoading : pl.isLoading;
  const error = view === 'FY' ? fc.error || subs.error : pl.error;
  const periodText = view === 'MONTH' ? `${monthLong(month)}単月` : view === 'YTD' ? `2026年4月〜${monthLabel(month)}の累計` : `通期（4月〜3月）の着地見込み。${monthLabel(meta.lastClosed)}までの実績に、残りの月は承認済みの部門見込み、なければ ML の予測`;

  return (
    <div>
      <PageHead title="サマリ" sub={periodText} chips={view === 'FY' ? <SfChip>ML Functions の FORECAST</SfChip> : <SfChip>ビュー V_PL_PERIODS（予算・実績・前年）</SfChip>}>
        <Segmented
          label="期間"
          value={view}
          onChange={setView}
          options={[
            { value: 'MONTH', label: '当月' },
            { value: 'YTD', label: '累計' },
            { value: 'FY', label: '通期着地' },
          ]}
        />
      </PageHead>

      {error ? (
        <ErrorBlock error={error} />
      ) : loading || !tiles ? (
        <LoadingBlock rows={6} />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((t) => (
            <KpiTile key={t.code} t={t} view={view} />
          ))}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <TrendChart meta={meta} />
        <Panel title={`差異の大きい科目×部門（上位 5）`} aside={<span>営業利益への影響の大きい順</span>}>
          {loading ? (
            <LoadingBlock rows={5} />
          ) : (
            <ol className="divide-y">
              {top.map((t, i) => (
                <li key={`${t.account}-${t.dept}`}>
                  <Link href={`/accounts/${t.account}/`} className="flex items-center gap-3 py-2.5 hover:bg-gold-soft/40">
                    <span className="num w-5 text-center text-[13px] text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold">{accName(t.account)}</span>
                      <span className="block truncate text-[12px] text-muted-foreground">{deptName(t.dept)}</span>
                    </span>
                    <span className="text-right">
                      <Var value={t.variance} good={t.good} className="block text-[15px] font-semibold" />
                      <span className="block text-[11px] text-muted-foreground">{t.good > 0 ? '利益に有利' : '利益に不利'}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-[11px] text-muted-foreground">差異 = 実績{view === 'FY' ? '（着地）' : ''} − 予算（百万円）。費用は実績が予算を下回ると有利です。</p>
        </Panel>
      </div>
    </div>
  );
}
