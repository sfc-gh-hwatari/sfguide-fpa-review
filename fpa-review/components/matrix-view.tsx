'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

import { PageHead, Panel, Segmented } from '@/components/app-shell';
import { CommentPanel, Var } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { useDept, usePl } from '@/components/use-fpa';
import { favorable, man, manSigned, monthLabel, monthLong } from '@/lib/finance';
import type { Meta, PeriodType } from '@/lib/types';
import { cn } from '@/lib/utils';

function cellStyle(good: number, max: number): React.CSSProperties {
  if (Math.abs(good) < 50) return {};
  const a = Math.min(1, Math.abs(good) / max);
  const alpha = Math.round((0.12 + a * 0.6) * 100);
  const color = good > 0 ? 'var(--fav)' : 'var(--unfav)';
  return { background: `color-mix(in srgb, ${color} ${alpha}%, transparent)`, color: a > 0.55 ? '#fff' : undefined };
}

function DeptPanel({ meta, dept, month }: { meta: Meta; dept: string; month: string }) {
  const { data, error, isLoading } = useDept(dept, month);
  const d = meta.depts.find((x) => x.code === dept);
  const accName = (c: string) => meta.accounts.find((a) => a.code === c)?.name ?? c;
  const accType = (c: string) => meta.accounts.find((a) => a.code === c)?.type ?? 'COST';
  return (
    <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <Panel title={`${d?.name ?? dept}（${d?.manager ?? ''}）`} aside={<span>4月〜{monthLabel(month)}の累計</span>}>
        {error ? (
          <ErrorBlock error={error} />
        ) : isLoading || !data ? (
          <LoadingBlock rows={5} />
        ) : (
          <>
            <table className="fin-table">
              <thead>
                <tr>
                  <th>科目</th>
                  <th>予算</th>
                  <th>実績</th>
                  <th>差異</th>
                </tr>
              </thead>
              <tbody>
                {data.rows
                  .filter((r) => ['REVENUE', 'COST'].includes(accType(r.account)))
                  .map((r) => (
                    <tr key={r.account}>
                      <td>
                        <Link href={`/accounts/${r.account}/`} className="underline-offset-2 hover:underline">
                          {accName(r.account)}
                        </Link>
                      </td>
                      <td>{man(r.budget)}</td>
                      <td>{man(r.actual)}</td>
                      <td>
                        <Var value={r.actual - r.budget} good={favorable(accType(r.account), r.actual, r.budget)} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {data.headcount ? (
              <p className="mt-2 text-[12px] text-muted-foreground">
                {monthLabel(month)}末の人員：予算 {data.headcount.budget} 名、実績 {data.headcount.actual} 名
              </p>
            ) : null}
          </>
        )}
      </Panel>
      {data ? <CommentPanel comment={data.comment} kind="DEPT" code={dept} title="部門のコメント（下書き）" refreshKey="dept" /> : <LoadingBlock rows={6} />}
    </div>
  );
}

export function MatrixView() {
  const { meta, month } = useFiscal();
  const [period, setPeriod] = useState<PeriodType>('YTD');
  const [dept, setDept] = useState<string | null>('D50');
  const { data, error, isLoading } = usePl(month, period);

  const grid = useMemo(() => {
    if (!meta || !data) return null;
    const leaves = meta.accounts.filter((a) => a.type === 'REVENUE' || a.type === 'COST');
    const val = (acc: string, d: string) => data.rows.find((r) => r.account === acc && r.dept === d);
    const rows = [...leaves, meta.accounts.find((a) => a.code === '8000')!].map((a) => ({
      account: a,
      cells: [...meta.depts.map((d) => d.code), 'ALL'].map((d) => {
        const r = val(a.code, d);
        return r ? { dept: d, good: favorable(a.type, r.actual, r.budget), variance: r.actual - r.budget } : null;
      }),
    }));
    const max = Math.max(1, ...rows.flatMap((r) => r.cells.filter((c) => c && c.dept !== 'ALL' && r.account.code !== '8000').map((c) => Math.abs(c!.good))));
    return { rows, max };
  }, [meta, data]);

  if (!meta || !month) return <LoadingBlock rows={8} />;

  return (
    <div>
      <PageHead
        title="科目×部門"
        sub={`営業利益への影響（＋は有利、△は不利、百万円）。${period === 'MONTH' ? `${monthLong(month)}単月` : `4月〜${monthLabel(month)}の累計`}`}
        chips={<SfChip>V_PL_PERIODS の部門別の行</SfChip>}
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
      ) : isLoading || !grid ? (
        <LoadingBlock rows={10} />
      ) : (
        <Panel title="差異の分布" aside={<span>セルを押すと科目の詳細、部門名を押すと部門のコメント</span>}>
          <div className="overflow-x-auto">
            <table className="fin-table min-w-[860px]">
              <thead>
                <tr>
                  <th>科目</th>
                  {meta.depts.map((d) => (
                    <th key={d.code} className="!text-center">
                      <button
                        type="button"
                        onClick={() => setDept(d.code)}
                        className={cn('rounded-sm px-1.5 py-0.5 leading-tight hover:bg-gold-soft', dept === d.code && 'bg-gold text-white dark:text-[#0d1528]')}
                        aria-pressed={dept === d.code}
                      >
                        {d.name.replace('営業本部（', '営業（')}
                      </button>
                    </th>
                  ))}
                  <th>合計</th>
                </tr>
              </thead>
              <tbody>
                {grid.rows.map((r) => (
                  <tr key={r.account.code} className={r.account.code === '8000' ? 'total' : undefined}>
                    <td className="font-bold">{r.account.name}</td>
                    {r.cells.map((c, i) =>
                      c === null ? (
                        <td key={i} className="text-muted-foreground/40">
                          ·
                        </td>
                      ) : (
                        <td key={i} className="!p-0">
                          {r.account.code === '8000' ? (
                            <span className={cn('block px-2.5 py-1.5', Math.abs(c.good) >= 50 && (c.good > 0 ? 'fav' : 'unfav'))}>{manSigned(c.good)}</span>
                          ) : (
                            <Link
                              href={`/accounts/${r.account.code}/`}
                              className="block px-2.5 py-1.5 hover:outline hover:outline-2 hover:outline-gold"
                              style={c.dept === 'ALL' ? undefined : cellStyle(c.good, grid.max)}
                              title={`${r.account.name}：実績 − 予算 ${manSigned(c.variance)}`}
                            >
                              {manSigned(c.good)}
                            </Link>
                          )}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">費用の科目は「予算 − 実績」、売上高は「実績 − 予算」を表示しています。「·」はその部門に計上のない科目です。</p>
        </Panel>
      )}
      {dept ? <DeptPanel meta={meta} dept={dept} month={month} /> : null}
    </div>
  );
}
