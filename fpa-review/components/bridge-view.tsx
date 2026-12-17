'use client';

import { Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { PageHead, Panel, Segmented } from '@/components/app-shell';
import { Var } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { EmptyBlock, ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { useBridge } from '@/components/use-fpa';
import { DRIVER_HELP } from '@/lib/constants';
import { man, manSigned, monthLabel, monthLong, pct, roundBridge, roundToTotal } from '@/lib/finance';
import type { BridgeItem, Driver, PeriodType } from '@/lib/types';
import { cn } from '@/lib/utils';

const SEGMENT_NAME: Record<string, string> = { HOME: '家庭用品', PRO: '業務用品', INTL: '海外' };

export function BridgeView() {
  const { meta, month } = useFiscal();
  const [period, setPeriod] = useState<PeriodType>('YTD');
  const [picked, setPicked] = useState<Driver | null>(null);
  const { data, error, isLoading } = useBridge(month, period);

  const shown = useMemo(() => {
    if (!data) return null;
    const rounded = roundBridge(
      data.drivers.map((d) => d.amount),
      data.opBudget,
      data.opActual,
    );
    return data.drivers.map((d, i) => ({ ...d, shown: rounded[i] }));
  }, [data]);

  const chart = useMemo(() => {
    if (!data || !shown) return [];
    const b = Math.round(data.opBudget / 100) / 10;
    let run = b;
    const out: { name: string; base: number; value: number; label: string; kind: 'total' | 'up' | 'down'; driver?: Driver }[] = [
      { name: '予算', base: 0, value: b, label: man(data.opBudget), kind: 'total' },
    ];
    for (const d of shown) {
      const v = d.shown / 1000;
      const next = Math.round((run + v) * 10) / 10;
      out.push({ name: d.name, base: Math.min(run, next), value: Math.abs(v), label: manSigned(d.shown), kind: v >= 0 ? 'up' : 'down', driver: d.driver });
      run = next;
    }
    out.push({ name: '実績', base: 0, value: Math.round(data.opActual / 100) / 10, label: man(data.opActual), kind: 'total' });
    return out;
  }, [data, shown]);

  const yMin = useMemo(() => {
    if (!chart.length) return 0;
    const lows = chart.filter((c) => c.kind !== 'total').map((c) => c.base);
    const lo = Math.min(...lows, ...chart.filter((c) => c.kind === 'total').map((c) => c.value));
    return Math.max(0, Math.floor((lo * 0.9) / 100) * 100);
  }, [chart]);

  if (!meta || !month) return <LoadingBlock rows={8} />;
  const pickedDriver = shown?.find((d) => d.driver === picked) ?? null;
  const items: BridgeItem[] = picked && data ? data.items.filter((i) => i.driver === picked) : [];
  const itemShown = pickedDriver ? roundToTotal(items.map((i) => i.amount), 100, Math.round(pickedDriver.shown / 100)) : [];

  return (
    <div>
      <PageHead
        title="差異ブリッジ"
        sub={`営業利益を予算から実績まで、要因ごとに積み上げます（${period === 'MONTH' ? `${monthLong(month)}単月` : `4月〜${monthLabel(month)}の累計`}、百万円）`}
        chips={<SfChip>SQL ビュー V_BRIDGE（要因の合計 = 差異の合計）</SfChip>}
      >
        <Segmented
          label="期間"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'MONTH', label: '当月' },
            { value: 'YTD', label: '累計' },
          ]}
        />
      </PageHead>

      {error ? (
        <ErrorBlock error={error} />
      ) : isLoading || !data || !shown ? (
        <LoadingBlock rows={8} />
      ) : (
        <>
          <Panel
            title={
              <span>
                営業利益 {man(data.opBudget)} → {man(data.opActual)}
                <span className={cn('num ml-2 text-[14px]', data.opActual - data.opBudget >= 0 ? 'fav' : 'unfav')}>{manSigned(data.opActual - data.opBudget)}</span>
              </span>
            }
            aside={<span>棒を押すと内訳が出ます</span>}
          >
            <div className="h-[330px]" aria-label="営業利益の差異ブリッジ。予算から要因ごとに積み上げて実績へ">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 24, right: 8, left: 0, bottom: 4 }} onClick={(s) => {
                  const idx = typeof s?.activeTooltipIndex === 'number' ? s.activeTooltipIndex : Number(s?.activeTooltipIndex);
                  const d = Number.isFinite(idx) ? chart[idx]?.driver : undefined;
                  if (d) setPicked(d);
                }}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="name" interval={0} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                  <YAxis domain={[yMin, 'auto']} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => v.toLocaleString('ja-JP')} allowDataOverflow />
                  <Tooltip
                    cursor={{ fill: 'var(--gold-soft)', opacity: 0.5 }}
                    content={({ active, payload }) => {
                      const p = active && payload?.[0] ? (payload[0].payload as (typeof chart)[number]) : null;
                      if (!p) return null;
                      return (
                        <div className="rounded-sm border bg-popover px-2.5 py-1.5 text-xs shadow-sm">
                          <div className="font-bold">{p.name}</div>
                          <div className="num">{p.label} 百万円</div>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine y={yMin} stroke="var(--chart-grid)" />
                  {[
                    <Bar key="base" dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />,
                    <Bar key="value" dataKey="value" stackId="w" isAnimationActive={false} cursor="pointer">
                      {chart.map((c) => (
                        <Cell
                          key={c.name}
                          fill={c.kind === 'total' ? 'var(--chart-actual)' : c.kind === 'up' ? 'var(--fav)' : 'var(--unfav)'}
                          stroke={c.driver && c.driver === picked ? 'var(--gold)' : 'none'}
                          strokeWidth={2}
                        />
                      ))}
                      <LabelList dataKey="label" position="top" style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--foreground)' }} />
                    </Bar>,
                  ]}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">縦軸は {yMin.toLocaleString('ja-JP')} 百万円から。緑は利益を押し上げた要因、朱は押し下げた要因です。</p>
          </Panel>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Panel title="要因の一覧" aside={<span>各要因の計算式は ⓘ に</span>}>
              <div className="overflow-x-auto">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>要因</th>
                      <th>営業利益への影響</th>
                      <th>差異に占める割合</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-bold">予算の営業利益</td>
                      <td>{man(data.opBudget)}</td>
                      <td />
                    </tr>
                    {shown.map((d) => (
                      <tr key={d.driver} className={cn('cursor-pointer', picked === d.driver && 'bg-gold-soft/60')} onClick={() => setPicked(d.driver)}>
                        <td>
                          <span className="inline-flex items-center gap-1.5">
                            <button type="button" className="font-bold underline-offset-2 hover:underline" onClick={() => setPicked(d.driver)}>
                              {d.name}
                            </button>
                            <span title={DRIVER_HELP[d.driver]} aria-label={`${d.name}の計算式：${DRIVER_HELP[d.driver]}`} className="text-muted-foreground">
                              <Info className="h-3.5 w-3.5" aria-hidden />
                            </span>
                          </span>
                        </td>
                        <td>
                          <Var value={d.shown} good={d.shown} />
                        </td>
                        <td className="text-muted-foreground">
                          {data.opActual - data.opBudget !== 0 ? pct(d.amount / Math.abs(data.opActual - data.opBudget), 0) : '—'}
                        </td>
                      </tr>
                    ))}
                    <tr className="total">
                      <td>実績の営業利益</td>
                      <td>{man(data.opActual)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">割合は差異の合計（{manSigned(data.opActual - data.opBudget)}）の絶対値に対する比で、正は有利、負は不利です。</p>
            </Panel>

            <Panel title={pickedDriver ? `${pickedDriver.name}の内訳` : '要因の内訳'} aside={pickedDriver ? <Var value={pickedDriver.shown} good={pickedDriver.shown} className="text-[13px] font-semibold" /> : null}>
              {!pickedDriver ? (
                <EmptyBlock>左の表かグラフの棒で、要因を選んでください。</EmptyBlock>
              ) : (
                <>
                  <p className="mb-2 rounded-sm bg-muted px-3 py-2 text-[12px] leading-6 text-muted-foreground">{DRIVER_HELP[pickedDriver.driver]}</p>
                  {items.length === 0 ? (
                    <EmptyBlock>この期間の内訳はありません。</EmptyBlock>
                  ) : (
                    <table className="fin-table">
                      <thead>
                        <tr>
                          <th>{pickedDriver.driver === 'LOGISTICS' ? '委託先' : pickedDriver.driver === 'ADVERTISING' ? '媒体' : pickedDriver.driver === 'PERSONNEL' ? '部門' : ['COST_RATE', 'OTHER'].includes(pickedDriver.driver) ? '科目' : '製品カテゴリ'}</th>
                          <th>営業利益への影響</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((it, i) => (
                          <tr key={it.item}>
                            <td>
                              {it.name}
                              {it.segment ? <span className="ml-1.5 text-[11px] text-muted-foreground">{SEGMENT_NAME[it.segment] ?? it.segment}</span> : null}
                            </td>
                            <td>
                              <Var value={itemShown[i]} good={itemShown[i]} />
                            </td>
                          </tr>
                        ))}
                        <tr className="total">
                          <td>計</td>
                          <td>{manSigned(pickedDriver.shown)}</td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
