'use client';

import { CheckCircle2, CornerUpLeft, RotateCcw, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { PageHead, Panel, Segmented } from '@/components/app-shell';
import { Var } from '@/components/fin-bits';
import { useFiscal } from '@/components/fiscal-provider';
import { EmptyBlock, ErrorBlock, LoadingBlock, SfChip } from '@/components/states';
import { postJson, useForecast, useRefresh, useSubmissions } from '@/components/use-fpa';
import { dateTimeShort, leafLandings, lineLandings, man, monthLabel, submissionEffect } from '@/lib/finance';
import type { Meta, Status, Submission } from '@/lib/types';
import { cn } from '@/lib/utils';

const COLUMNS: { status: Status; label: string; tone: string }[] = [
  { status: '下書き', label: '下書き', tone: 'border-t-muted-foreground/40' },
  { status: '提出済み', label: '提出済み（承認待ち）', tone: 'border-t-gold' },
  { status: '差し戻し', label: '差し戻し', tone: 'border-t-unfav' },
  { status: '承認', label: '承認', tone: 'border-t-fav' },
];
type Role = 'fpa' | 'dept';
const FPA_NAME = '山本 彩';

function StatusTag({ status }: { status: Status }) {
  const cls =
    status === '承認' ? 'bg-fav-soft text-fav' : status === '差し戻し' ? 'bg-unfav-soft text-unfav' : status === '提出済み' ? 'bg-gold-soft text-foreground' : 'bg-muted text-muted-foreground';
  return <span className={cn('rounded-sm px-1.5 py-0.5 text-[11px] font-bold', cls)}>{status}</span>;
}

function Detail({ meta, sub, role, onDone }: { meta: Meta; sub: Submission; role: Role; onDone: () => void }) {
  const fc = useForecast();
  const refresh = useRefresh();
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    setComment('');
    setMsg(null);
  }, [sub.id]);
  const accName = meta.accounts.find((a) => a.code === sub.account)?.name ?? sub.account;
  const dept = meta.depts.find((d) => d.code === sub.dept);
  const comps = (fc.data?.components ?? []).filter((c) => c.account === sub.account && c.dept === sub.dept);
  const eff = fc.data ? submissionEffect(sub, fc.data.components, meta.accounts) : 0;

  async function review(action: '承認' | '差し戻し') {
    setBusy(action);
    setMsg(null);
    try {
      await postJson('/api/submissions/review', { id: sub.id, action, comment });
      await refresh('submissions', 'account', 'dept');
      setMsg({ ok: true, text: action === '承認' ? '承認しました。着地見込みに反映されます。' : '差し戻しました。部門で直して再提出できます。' });
      onDone();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : '操作できませんでした。' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Panel title={`${dept?.name ?? sub.dept} · ${accName}`} aside={<StatusTag status={sub.status} />}>
      <p className="text-[12px] text-muted-foreground">
        {sub.id} · 提出 {sub.submittedBy}（{dateTimeShort(sub.submittedAt)}）
      </p>
      <div className="mt-2 rounded-sm border-l-[3px] border-gold bg-muted/60 px-3 py-2 text-[13px] leading-6">
        <div className="caps mb-0.5">理由</div>
        {sub.reason}
      </div>
      {sub.reviewComment ? (
        <div className="mt-2 rounded-sm border-l-[3px] border-unfav/70 bg-muted/60 px-3 py-2 text-[13px] leading-6">
          <div className="caps mb-0.5">経営企画のコメント（{sub.reviewedBy}）</div>
          {sub.reviewComment}
        </div>
      ) : null}
      <div className="mt-3 overflow-x-auto">
        <table className="fin-table">
          <thead>
            <tr>
              <th>月</th>
              <th>予算</th>
              <th>ML の予測（80% の幅）</th>
              <th>部門の見込み</th>
            </tr>
          </thead>
          <tbody>
            {sub.amounts.map((a) => {
              const c = comps.find((x) => x.month === a.month);
              return (
                <tr key={a.month}>
                  <td>{monthLabel(a.month)}</td>
                  <td>{man(c?.budget)}</td>
                  <td className="text-muted-foreground">
                    {man(c?.forecast)}
                    <span className="ml-1 text-[11px]">
                      （{man(c?.lower)}〜{man(c?.upper)}）
                    </span>
                  </td>
                  <td className="font-semibold">{man(a.amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[13px]">
        承認すると、通期の営業利益は ML の予測に比べて <Var value={eff} good={eff} className="font-bold" /> 百万円 動きます。
      </p>

      {role === 'fpa' && sub.status === '提出済み' ? (
        <div className="mt-3 space-y-2 rounded-sm border p-3">
          <label className="block text-[12px] font-bold" htmlFor="review-comment">
            コメント（差し戻すときは必須）
          </label>
          <textarea
            id="review-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={400}
            className="w-full rounded-sm border bg-background px-2 py-1.5 text-[13px]"
            placeholder="例：小口配送の件数の前提を月別に示してください。"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => review('承認')} className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-fav px-3 text-[13px] font-bold text-white disabled:opacity-60">
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {busy === '承認' ? '承認しています…' : '承認する'}
            </button>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => (comment.trim() ? review('差し戻し') : setMsg({ ok: false, text: '差し戻すときは、コメントを入れてください。' }))}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-unfav px-3 text-[13px] font-bold text-unfav disabled:opacity-60"
            >
              <CornerUpLeft className="h-4 w-4" aria-hidden />
              {busy === '差し戻し' ? '差し戻しています…' : '差し戻す'}
            </button>
          </div>
        </div>
      ) : role === 'fpa' ? (
        <p className="mt-3 text-[12px] text-muted-foreground">承認・差し戻しができるのは「提出済み」の見込みだけです。</p>
      ) : null}
      {msg ? <p className={cn('mt-2 text-[13px] font-bold', msg.ok ? 'text-fav' : 'text-unfav')}>{msg.text}</p> : null}

      <div className="caps mb-1 mt-4">履歴</div>
      <ol className="space-y-1 text-[12px]">
        {sub.log.map((l, i) => (
          <li key={i} className="flex gap-2">
            <span className="num w-[120px] shrink-0 text-muted-foreground">{dateTimeShort(l.at)}</span>
            <span>
              <b>{l.action}</b>（{l.from ?? '新規'} → {l.to}）{l.actor}
              {l.comment ? `：${l.comment}` : ''}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function DeptForm({ meta, subs, onSaved }: { meta: Meta; subs: Submission[]; onSaved: (id: string) => void }) {
  const fc = useForecast();
  const refresh = useRefresh();
  const [dept, setDept] = useState('D60');
  const pairs = useMemo(() => (fc.data?.lines ?? []).filter((l) => l.dept === dept), [fc.data, dept]);
  const [account, setAccount] = useState('7400');
  const existing = subs.find((s) => s.dept === dept && s.account === account) ?? null;
  const [values, setValues] = useState<string[]>(['', '', '', '']);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (pairs.length && !pairs.some((p) => p.account === account)) setAccount(pairs[0].account);
  }, [pairs, account]);
  useEffect(() => {
    if (!fc.data) return;
    const comps = fc.data.components.filter((c) => c.account === account && c.dept === dept);
    setValues(
      meta.remaining.map((m) => {
        const e = existing?.amounts.find((a) => a.month === m)?.amount;
        const c = comps.find((x) => x.month === m);
        const v = e ?? c?.forecast ?? c?.budget ?? 0;
        return (Math.round(v / 100) / 10).toFixed(1);
      }),
    );
    setReason(existing?.reason ?? '');
    setMsg(null);
  }, [fc.data, account, dept, existing, meta.remaining]);

  const locked = existing?.status === '提出済み' || existing?.status === '承認';
  const amounts = values.map((v) => Math.round(Number(v) * 1000));
  const valid = amounts.every((a) => Number.isFinite(a) && a >= 0) && reason.trim().length > 0;
  const draft: Submission = {
    id: existing?.id ?? 'NEW',
    dept,
    account,
    status: '下書き',
    reason,
    submittedBy: '',
    submittedAt: '',
    reviewedBy: null,
    reviewedAt: null,
    reviewComment: null,
    amounts: meta.remaining.map((m, i) => ({ month: m, amount: Number.isFinite(amounts[i]) ? amounts[i] : 0 })),
    log: [],
  };
  const eff = fc.data ? submissionEffect(draft, fc.data.components, meta.accounts) : 0;
  const manager = meta.depts.find((d) => d.code === dept)?.manager ?? '';

  async function save(action: '下書き' | '提出') {
    setBusy(true);
    setMsg(null);
    try {
      const r = await postJson<{ id: string }>('/api/submissions', { id: existing?.id ?? null, dept, account, amounts, reason: reason.trim(), action });
      await refresh('submissions');
      setMsg({ ok: true, text: action === '提出' ? '提出しました。経営企画の承認を待ちます。' : '下書きを保存しました。' });
      onSaved(r.id);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : '保存できませんでした。' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="見込みを入力する（部門長）" aside={<SfChip>Snowflake Scripting の SAVE_SUBMISSION</SfChip>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-[12px]">
          <span className="mb-1 block font-bold">部門</span>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-9 w-full rounded-sm border bg-background px-2 text-[13px]">
            {meta.depts.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}（{d.manager}）
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[12px]">
          <span className="mb-1 block font-bold">科目</span>
          <select value={account} onChange={(e) => setAccount(e.target.value)} className="h-9 w-full rounded-sm border bg-background px-2 text-[13px]">
            {pairs.map((p) => (
              <option key={p.account} value={p.account}>
                {meta.accounts.find((a) => a.code === p.account)?.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-[12px] text-muted-foreground">
        {existing ? (
          <>
            既存の見込み {existing.id}（<StatusTag status={existing.status} />）。{locked ? '提出済み・承認済みのため直せません。' : '直して保存・再提出できます。'}
          </>
        ) : (
          '新しい見込みです。初めの値は ML の予測です。'
        )}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {meta.remaining.map((m, i) => (
          <label key={m} className="block text-[12px]">
            <span className="mb-1 block font-bold">{monthLabel(m)}（百万円）</span>
            <input
              inputMode="decimal"
              value={values[i] ?? ''}
              disabled={locked}
              onChange={(e) => setValues((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
              className="num h-9 w-full rounded-sm border bg-background px-2 text-right text-[14px] disabled:opacity-60"
            />
          </label>
        ))}
      </div>
      <label className="mt-3 block text-[12px]">
        <span className="mb-1 block font-bold">理由（必須）</span>
        <textarea value={reason} disabled={locked} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={400} className="w-full rounded-sm border bg-background px-2 py-1.5 text-[13px] disabled:opacity-60" />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={locked || busy || !valid} onClick={() => save('下書き')} className="h-8 rounded-sm border px-3 text-[13px] font-bold disabled:opacity-50">
          下書き保存
        </button>
        <button type="button" disabled={locked || busy || !valid} onClick={() => save('提出')} className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-foreground px-3 text-[13px] font-bold text-background disabled:opacity-50">
          <Send className="h-3.5 w-3.5" aria-hidden />
          {busy ? '送っています…' : `${manager} として提出`}
        </button>
        <span className="ml-auto text-[12px]">
          この見込みの通期の営業利益への影響（ML の予測との差）：<Var value={eff} good={eff} className="font-bold" />
        </span>
      </div>
      {msg ? <p className={cn('mt-2 text-[13px] font-bold', msg.ok ? 'text-fav' : 'text-unfav')}>{msg.text}</p> : null}
    </Panel>
  );
}

export function SubmissionsView() {
  const { meta } = useFiscal();
  const { data, error, isLoading } = useSubmissions();
  const fc = useForecast();
  const refresh = useRefresh();
  const [role, setRole] = useState<Role>('fpa');
  const [picked, setPicked] = useState<string | null>('S01');
  const [resetting, setResetting] = useState(false);

  const landing = useMemo(() => {
    if (!meta || !fc.data || !data) return null;
    return lineLandings(leafLandings(fc.data.lines, fc.data.components, data, 'approved'), meta.accounts).get('8000') ?? null;
  }, [meta, fc.data, data]);

  if (!meta) return <LoadingBlock rows={8} />;
  const accName = (c: string) => meta.accounts.find((a) => a.code === c)?.name ?? c;
  const deptName = (c: string) => meta.depts.find((d) => d.code === c)?.name ?? c;
  const sub = data?.find((s) => s.id === picked) ?? null;

  async function reset() {
    setResetting(true);
    try {
      await postJson('/api/submissions/reset', {});
      await refresh('submissions');
      setPicked('S01');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div>
      <PageHead
        title="部門の見込み"
        sub={`12月〜3月の見込みを部門が出し、経営企画が承認または差し戻します。承認した見込みが着地に入ります（百万円）`}
        chips={<SfChip>Snowflake Scripting（REVIEW_SUBMISSION）</SfChip>}
      >
        <Segmented
          label="立場"
          value={role}
          onChange={setRole}
          options={[
            { value: 'fpa', label: `経営企画（${FPA_NAME}）` },
            { value: 'dept', label: '部門長' },
          ]}
        />
      </PageHead>

      {landing ? (
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border bg-card px-4 py-2.5 text-[13px]">
          <span className="font-bold">いまの通期営業利益の着地（承認済みを反映）</span>
          <span className="num text-[18px] font-semibold">{man(landing.landing)}</span>
          <span className="text-muted-foreground">
            予算 {man(landing.fyBudget)} との差 <Var value={landing.landing - landing.fyBudget} good={landing.landing - landing.fyBudget} />
          </span>
          {role === 'fpa' ? (
            <button type="button" onClick={reset} disabled={resetting} className="ml-auto inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-[12px]">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              {resetting ? '戻しています…' : '初期状態に戻す'}
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <ErrorBlock error={error} />
      ) : isLoading || !data ? (
        <LoadingBlock rows={8} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {COLUMNS.map((col) => {
              const items = data.filter((s) => s.status === col.status);
              return (
                <div key={col.status} className={cn('rounded-md border border-t-[3px] bg-rail p-2', col.tone)}>
                  <div className="mb-2 flex items-baseline justify-between px-1">
                    <span className="text-[13px] font-bold">{col.label}</span>
                    <span className="num text-[12px] text-muted-foreground">{items.length} 件</span>
                  </div>
                  <div className="space-y-2">
                    {items.length === 0 ? <p className="px-1 py-3 text-[12px] text-muted-foreground">ありません</p> : null}
                    {items.map((s) => {
                      const eff = fc.data ? submissionEffect(s, fc.data.components, meta.accounts) : 0;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setPicked(s.id)}
                          className={cn('block w-full rounded-sm border bg-card px-3 py-2 text-left hover:border-gold/70', picked === s.id && 'border-gold ring-1 ring-gold')}
                          aria-pressed={picked === s.id}
                        >
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[13px] font-bold">{accName(s.account)}</span>
                            <span className="num text-[11px] text-muted-foreground">{s.id}</span>
                          </span>
                          <span className="block truncate text-[12px] text-muted-foreground">{deptName(s.dept)}</span>
                          <span className="mt-1 flex items-baseline justify-between text-[12px]">
                            <span className="num">計 {man(s.amounts.reduce((a, b) => a + b.amount, 0))}</span>
                            <span>
                              利益 <Var value={eff} good={eff} />
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            {sub ? <Detail meta={meta} sub={sub} role={role} onDone={() => {}} /> : <EmptyBlock>見込みのカードを選んでください。</EmptyBlock>}
            {role === 'dept' ? (
              <DeptForm meta={meta} subs={data} onSaved={(id) => setPicked(id)} />
            ) : (
              <Panel title="経営企画の確認ポイント">
                <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-6">
                  <li>「提出済み」のカードを開き、理由と ML の予測との差を見て、承認か差し戻しを決めます。</li>
                  <li>承認した見込みは「着地見込み」の「承認済みを反映」にすぐ入ります。</li>
                  <li>差し戻しにはコメントが必須です。部門は直して再提出できます。</li>
                  <li>部門長として入力するときは、右上の「部門長」に切り替えます。</li>
                </ul>
                <p className="mt-3 text-[12px] text-muted-foreground">
                  承認待ち {data.filter((s) => s.status === '提出済み').length} 件 · 差し戻し {data.filter((s) => s.status === '差し戻し').length} 件 · 下書き {data.filter((s) => s.status === '下書き').length} 件
                </p>
              </Panel>
            )}
          </div>
        </>
      )}
    </div>
  );
}
