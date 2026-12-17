/**
 * サンプル版の API。Live 版（Snowflake のビュー・ML Functions・AI_COMPLETE・Snowflake Scripting）の
 * 応答を一度記録した snapshot.json から、同じ形の JSON を返す（scripts/record-snapshot.mjs が作る）。
 * 部門の見込みの提出・承認・差し戻しはブラウザのメモリ上の状態だけを変え、再読み込みで初期状態に戻る。
 * 着地の計算は Live 版と同じ lib/finance.ts が画面側で行う（ここは部品を返すだけ）。
 */
import type { AccountDetail, Commentary, DeptDetail, ForecastResponse, Meta, Report, Status, Submission, TrendRow } from '@/lib/types';

import snapshotJson from './snapshot.json';

interface Snapshot {
  recordedAt: string;
  meta: Meta;
  trend: TrendRow[];
  forecast: ForecastResponse;
  submissions: Submission[];
  pl: Record<string, unknown>;
  bridge: Record<string, unknown>;
  accounts: Record<string, AccountDetail>;
  depts: Record<string, DeptDetail>;
  reports: Record<string, Report>;
  regenerated: Record<string, Commentary | Report>;
}

const S = snapshotJson as unknown as Snapshot;
export const ACCOUNT_CODES: string[] = S.meta.accounts.filter((a) => a.type === 'REVENUE' || a.type === 'COST').map((a) => a.code);

export const SAMPLE_PREFIX = '【サンプル】';
const sample = (text: string) => (!text || text.startsWith(SAMPLE_PREFIX) ? text : `${SAMPLE_PREFIX}${text}`);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function markComment(c: Commentary | null): Commentary | null {
  return c ? { ...c, headline: sample(c.headline), comment: sample(c.comment) } : null;
}
function markReport(r: Report): Report {
  if (!r.content) return r;
  const c = r.content;
  return { ...r, content: { ...c, title: sample(c.title), overview: sample(c.overview), variances: sample(c.variances), landing: sample(c.landing) } };
}

// ---------------------------------------------------------------------------
// ブラウザ内の状態（再読み込みで初期化）
// ---------------------------------------------------------------------------
let submissions: Submission[] = clone(S.submissions);
const regenerated = new Set<string>(); // 'ACCOUNT|5100' など、「作り直す」を押したもの

// Actions in the sample happen on the as-of date from 09:30, 3 minutes apart (not the real clock).
let actions = 0;
function stamp(): string {
  const minutes = 9 * 60 + 30 + 3 * actions++;
  const t = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return `${S.meta.asOf} ${t}`;
}

function comment(kind: 'ACCOUNT' | 'DEPT', key: string, recorded: Commentary | null): Commentary | null {
  const k = `${kind}|${key}`;
  const c = regenerated.has(k) ? ((S.regenerated[k] as Commentary | undefined) ?? recorded) : recorded;
  return markComment(c);
}

// ---------------------------------------------------------------------------
// ルート
// ---------------------------------------------------------------------------
type Res = { json: unknown; status?: number };
const bad = (error: string): Res => ({ json: { error }, status: 400 });
const notFound = (error = 'サンプル版には、この画面のデータがありません。'): Res => ({ json: { error }, status: 404 });

export function handleApi(method: string, path: string, body: unknown): Res {
  const url = new URL(path, 'http://sample.local');
  const p = url.pathname.replace(/\/$/, '');
  const q = url.searchParams;
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;

  if (method === 'GET') {
    if (p === '/api/meta') return { json: S.meta };
    if (p === '/api/trend') return { json: S.trend };
    if (p === '/api/forecast') return { json: S.forecast };
    if (p === '/api/submissions') return { json: submissions };
    if (p === '/api/pl' || p === '/api/bridge') {
      const v = (p === '/api/pl' ? S.pl : S.bridge)[`${q.get('month')}|${q.get('period')}`];
      return v ? { json: v } : notFound();
    }
    const acc = p.match(/^\/api\/accounts\/(\d{4})$/);
    if (acc) {
      const d = S.accounts[`${acc[1]}|${q.get('month')}`];
      return d ? { json: { ...d, comment: comment('ACCOUNT', acc[1], d.comment) } } : notFound('この科目は見つかりませんでした。');
    }
    const dep = p.match(/^\/api\/depts\/(D\d{2})$/);
    if (dep) {
      const d = S.depts[`${dep[1]}|${q.get('month')}`];
      return d ? { json: { ...d, comment: comment('DEPT', dep[1], d.comment) } } : notFound('この部門は見つかりませんでした。');
    }
    if (p === '/api/report') {
      const m = q.get('month') ?? '';
      const r = regenerated.has(`REPORT|${m}`) ? ((S.regenerated[`REPORT|${m}`] as Report | undefined) ?? S.reports[m]) : S.reports[m];
      return r ? { json: markReport(r) } : notFound();
    }
    return notFound();
  }

  if (method !== 'POST') return notFound();
  switch (p) {
    case '/api/ai/regenerate': {
      const k = `${String(b.kind)}|${String(b.key)}`;
      if (!S.regenerated[k]) return bad('サンプル版では、この対象の作り直した結果を用意していません。');
      regenerated.add(k);
      const v = S.regenerated[k];
      return { json: b.kind === 'REPORT' ? { report: markReport(v as Report) } : { comment: markComment(v as Commentary) } };
    }
    case '/api/submissions': {
      const dept = String(b.dept ?? '');
      const account = String(b.account ?? '');
      const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
      const amounts = Array.isArray(b.amounts) ? b.amounts.map(Number) : [];
      const action = b.action === '提出' ? '提出' : b.action === '下書き' ? '下書き' : null;
      const manager = S.meta.depts.find((d) => d.code === dept)?.manager;
      const known = S.forecast.lines.some((l) => l.dept === dept && l.account === account);
      if (!action || !manager || !known || !reason || amounts.length !== 4 || amounts.some((a: number) => !Number.isFinite(a) || a < 0)) {
        return bad('入力が正しくありません。4 か月分の金額と理由を入れてください。');
      }
      let sub = submissions.find((s) => (b.id ? s.id === b.id : s.dept === dept && s.account === account));
      if (sub && (sub.status === '提出済み' || sub.status === '承認')) return bad('提出済み・承認済みの見込みは直せません。差し戻されたものだけ直せます。');
      const to: Status = action === '提出' ? '提出済み' : '下書き';
      const at = stamp();
      if (!sub) {
        const next = Math.max(0, ...submissions.map((s) => Number(s.id.slice(1)) || 0)) + 1;
        sub = { id: `S${String(next).padStart(2, '0')}`, dept, account, status: to, reason, submittedBy: manager, submittedAt: at, reviewedBy: null, reviewedAt: null, reviewComment: null, amounts: [], log: [] };
        submissions = [...submissions, sub];
      }
      const from = sub.amounts.length ? sub.status : null;
      sub.amounts = S.meta.remaining.map((m, i) => ({ month: m, amount: Math.round(amounts[i]) }));
      sub.status = to;
      sub.reason = reason;
      sub.submittedBy = manager;
      sub.submittedAt = at;
      sub.reviewedBy = null;
      sub.reviewedAt = null;
      sub.reviewComment = null;
      sub.log = [{ action: action === '提出' ? '提出' : '下書き保存', from, to, actor: manager, comment: null, at }, ...sub.log];
      submissions = [...submissions];
      return { json: { ok: true, id: sub.id } };
    }
    case '/api/submissions/review': {
      const sub = submissions.find((s) => s.id === b.id);
      const action = b.action === '承認' ? '承認' : b.action === '差し戻し' ? '差し戻し' : null;
      const text = typeof b.comment === 'string' ? b.comment.trim() : '';
      if (!sub) return bad('この見込みは見つかりませんでした。');
      if (!action) return bad('操作の指定が正しくありません。');
      if (sub.status !== '提出済み') return bad('提出済みの見込みだけ、承認または差し戻しができます。');
      if (action === '差し戻し' && !text) return bad('差し戻すときは、コメントを入れてください。');
      const at = stamp();
      const from = sub.status;
      Object.assign(sub, { status: action, reviewedBy: '山本 彩', reviewedAt: at, reviewComment: text || null });
      sub.log = [{ action, from, to: action, actor: '山本 彩', comment: text || null, at }, ...sub.log];
      submissions = [...submissions];
      return { json: { ok: true } };
    }
    case '/api/submissions/reset':
      submissions = clone(S.submissions);
      return { json: { ok: true } };
  }
  return notFound();
}
