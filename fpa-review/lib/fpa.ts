/**
 * Data access for the Live app (server only). Runs the SQL in lib/sql.ts as the app's owner role
 * through @snowflake/sar-sdk. Every request value is passed as a bind variable.
 */
import { snowflake } from '@/lib/snowflake';
import { SQL } from '@/lib/sql';
import type {
  Account,
  AccountDetail,
  AccountType,
  BridgeResponse,
  Commentary,
  DeptDetail,
  Driver,
  ForecastResponse,
  Meta,
  PeriodType,
  PlRow,
  Report,
  ReportContent,
  Status,
  Submission,
  TrendRow,
} from '@/lib/types';

type Row = Record<string, unknown>;
type Bind = string | number | null;

async function rows(sql: string, binds?: Bind[]): Promise<Row[]> {
  const result = await snowflake.query(sql, binds ? { binds } : undefined);
  return result.rows as Row[];
}
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const optStr = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? null : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const optNum = (v: unknown) => (v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null);
function json<T>(v: unknown): T | null {
  if (v === null || v === undefined) return null;
  try {
    return (typeof v === 'string' ? JSON.parse(v) : v) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Input checks (route handlers call these before anything reaches SQL)
// ---------------------------------------------------------------------------
export const PATTERNS = {
  month: /^20\d{2}-(0[1-9]|1[0-2])$/,
  account: /^[4-8]\d{3}$/,
  dept: /^D\d{2}$/,
  submission: /^S\d{2,4}$/,
};
export function isPeriod(v: unknown): v is PeriodType {
  return v === 'MONTH' || v === 'YTD';
}

// ---------------------------------------------------------------------------
// Meta
// ---------------------------------------------------------------------------
let metaCache: { at: number; meta: Meta } | null = null;
export async function getMeta(): Promise<Meta> {
  if (metaCache && Date.now() - metaCache.at < 5 * 60_000) return metaCache.meta;
  const [cfg, acc, dep, seg, cat, mon] = await Promise.all([
    rows(SQL.config),
    rows(SQL.accounts),
    rows(SQL.depts),
    rows(SQL.segments),
    rows(SQL.categories),
    rows(SQL.months),
  ]);
  const c = cfg[0] ?? {};
  const meta: Meta = {
    company: str(c.COMPANY),
    asOf: str(c.AS_OF),
    fyStart: str(c.FY_START),
    lastClosed: str(c.LAST_CLOSED),
    budgetFx: num(c.BUDGET_FX),
    months: mon.filter((r) => r.CLOSED === true || r.CLOSED === 'true').map((r) => str(r.M)),
    remaining: mon.filter((r) => !(r.CLOSED === true || r.CLOSED === 'true')).map((r) => str(r.M)),
    accounts: acc.map((r) => ({
      code: str(r.ACCOUNT_CODE),
      name: str(r.ACCOUNT_NAME),
      parent: optStr(r.PARENT_CODE),
      type: str(r.ACCOUNT_TYPE) as AccountType,
      sort: num(r.SORT_ORDER),
    })),
    depts: dep.map((r) => ({
      code: str(r.DEPT_CODE),
      name: str(r.DEPT_NAME),
      group: str(r.DEPT_GROUP),
      segment: str(r.SEGMENT_CODE),
      manager: str(r.MANAGER),
    })),
    segments: seg.map((r) => ({ code: str(r.SEGMENT_CODE), name: str(r.SEGMENT_NAME) })),
    categories: cat.map((r) => ({ code: str(r.CATEGORY_CODE), segment: str(r.SEGMENT_CODE), name: str(r.CATEGORY_NAME) })),
  };
  metaCache = { at: Date.now(), meta };
  return meta;
}

// ---------------------------------------------------------------------------
// P&L, trend, bridge
// ---------------------------------------------------------------------------
const toPl = (r: Row): PlRow => ({
  account: str(r.ACCOUNT_CODE),
  dept: str(r.DEPT_CODE),
  budget: num(r.BUDGET),
  actual: num(r.ACTUAL),
  priorYear: num(r.PRIOR_YEAR),
});
const toTrend = (r: Row): TrendRow => ({
  month: str(r.MONTH),
  account: str(r.ACCOUNT_CODE),
  budget: num(r.BUDGET),
  actual: optNum(r.ACTUAL),
  priorYear: num(r.PRIOR_YEAR),
});

export async function getPl(month: string, period: PeriodType) {
  return { month, period, rows: (await rows(SQL.pl, [month, period])).map(toPl) };
}

export async function getTrend(): Promise<TrendRow[]> {
  return (await rows(SQL.trend)).map(toTrend);
}

export async function getBridge(month: string, period: PeriodType): Promise<BridgeResponse> {
  const [d, i] = await Promise.all([rows(SQL.bridge, [month, period]), rows(SQL.bridgeItems, [month, period])]);
  return {
    month,
    period,
    opBudget: num(d[0]?.OP_BUDGET),
    opActual: num(d[0]?.OP_ACTUAL),
    drivers: d.map((r) => ({ driver: str(r.DRIVER) as Driver, name: str(r.DRIVER_NAME), amount: num(r.AMOUNT) })),
    items: i.map((r) => ({
      driver: str(r.DRIVER) as Driver,
      item: str(r.ITEM),
      name: str(r.ITEM_NAME),
      segment: optStr(r.SEGMENT_CODE),
      amount: num(r.AMOUNT),
    })),
  };
}

// ---------------------------------------------------------------------------
// AI commentary
// ---------------------------------------------------------------------------
function toCommentary(r: Row | undefined): Commentary | null {
  if (!r) return null;
  const c = json<{ headline?: string; comment?: string; points?: string[]; questions?: string[] }>(r.CONTENT);
  if (!c) return null;
  return {
    kind: str(r.KIND) as Commentary['kind'],
    key: str(r.KEY_CODE),
    headline: str(c.headline),
    comment: str(c.comment),
    points: Array.isArray(c.points) ? c.points.map(String) : [],
    questions: Array.isArray(c.questions) ? c.questions.map(String) : [],
    model: str(r.MODEL),
    generatedAt: str(r.GENERATED_AT),
  };
}

export async function getCommentary(kind: 'ACCOUNT' | 'DEPT', key: string) {
  return toCommentary((await rows(SQL.commentary, [kind, key]))[0]);
}

/** Runs AI_COMPLETE again for one account, department or monthly report (PLAN.GENERATE_COMMENTARY). */
export async function regenerate(kind: 'ACCOUNT' | 'DEPT' | 'REPORT', key: string) {
  await rows(SQL.generate, [kind, key]);
  return kind === 'REPORT' ? { report: await getReport(key) } : { comment: await getCommentary(kind, key) };
}

// Which drill-down an account has, and which bridge drivers relate to it.
const DRIVERS_OF: Record<string, Driver[]> = {
  '4000': ['VOLUME', 'MIX', 'PRICE', 'FX'],
  '5100': ['COST_RATE'],
  '5200': ['COST_RATE'],
  '5300': ['COST_RATE'],
  '7100': ['PERSONNEL'],
  '7200': ['ADVERTISING'],
  '7400': ['LOGISTICS'],
};

export async function getAccountDetail(code: string, month: string): Promise<AccountDetail> {
  const drillSql =
    code === '4000'
      ? rows(SQL.drillCategories, [month]).then((r) => ({ title: '製品カテゴリ別の売上', rows: r }))
      : code === '7200' || code === '7400'
        ? rows(SQL.drillVendors, [code, month]).then((r) => ({ title: code === '7200' ? '媒体別' : '委託先別', rows: r }))
        : code.startsWith('5')
          ? rows(SQL.drillSegments, [code, code, month]).then((r) => ({ title: 'セグメント別', rows: r }))
          : Promise.resolve(null);
  const [monthly, pl, drill, bridge, comment, hc] = await Promise.all([
    rows(SQL.trendAccount, [code]),
    rows(SQL.pl, [month, 'YTD']),
    drillSql,
    DRIVERS_OF[code] ? getBridge(month, 'YTD') : Promise.resolve(null),
    getCommentary('ACCOUNT', code),
    code === '7100' ? rows(SQL.headcount, [month]) : Promise.resolve(null),
  ]);
  const drivers = DRIVERS_OF[code] ?? [];
  const costItem = code.startsWith('5') ? code : null;
  return {
    account: code,
    month,
    monthly: monthly.map(toTrend),
    byDept: pl.filter((r) => str(r.ACCOUNT_CODE) === code && str(r.DEPT_CODE) !== 'ALL').map(toPl),
    drill: drill
      ? {
          title: drill.title,
          rows: drill.rows.map((r) => ({
            item: str(r.ITEM),
            budget: num(r.BUDGET),
            actual: num(r.ACTUAL),
            volumeBudget: optNum(r.VOLUME_BUDGET),
            volumeActual: optNum(r.VOLUME_ACTUAL),
          })),
        }
      : null,
    headcount: hc
      ? hc.filter((r) => str(r.DEPT_CODE) !== 'D50').map((r) => ({ dept: str(r.DEPT_CODE), budget: num(r.BUDGET), actual: num(r.ACTUAL) }))
      : null,
    bridge: bridge ? bridge.items.filter((i) => drivers.includes(i.driver) && (!costItem || i.item === costItem)) : [],
    comment,
  };
}

export async function getDeptDetail(code: string, month: string): Promise<DeptDetail> {
  const [pl, comment, hc] = await Promise.all([rows(SQL.pl, [month, 'YTD']), getCommentary('DEPT', code), rows(SQL.headcount, [month])]);
  const h = hc.find((r) => str(r.DEPT_CODE) === code);
  return {
    dept: code,
    rows: pl.filter((r) => str(r.DEPT_CODE) === code).map(toPl),
    headcount: h ? { budget: num(h.BUDGET), actual: num(h.ACTUAL) } : null,
    comment,
  };
}

// ---------------------------------------------------------------------------
// Forecast and submissions
// ---------------------------------------------------------------------------
export async function getForecast(): Promise<ForecastResponse> {
  const [meta, lines, comps] = await Promise.all([getMeta(), rows(SQL.forecastLines), rows(SQL.forecastComponents)]);
  return {
    lastClosed: meta.lastClosed,
    lines: lines.map((r) => ({
      account: str(r.ACCOUNT_CODE),
      dept: str(r.DEPT_CODE),
      fyBudget: num(r.FY_BUDGET),
      ytdActual: num(r.YTD_ACTUAL),
      fyPriorYear: num(r.FY_PRIOR_YEAR),
      mape: optNum(r.MAPE),
    })),
    components: comps.map((r) => ({
      account: str(r.ACCOUNT_CODE),
      dept: str(r.DEPT_CODE),
      month: str(r.MONTH),
      budget: num(r.BUDGET),
      forecast: optNum(r.FORECAST),
      lower: optNum(r.LOWER_BOUND),
      upper: optNum(r.UPPER_BOUND),
    })),
  };
}

export async function getSubmissions(): Promise<Submission[]> {
  const [subs, log] = await Promise.all([rows(SQL.submissions), rows(SQL.submissionLog)]);
  const byId = new Map<string, Submission>();
  for (const r of subs) {
    const id = str(r.SUBMISSION_ID);
    let s = byId.get(id);
    if (!s) {
      s = {
        id,
        dept: str(r.DEPT_CODE),
        account: str(r.ACCOUNT_CODE),
        status: str(r.STATUS) as Status,
        reason: str(r.REASON),
        submittedBy: str(r.SUBMITTED_BY),
        submittedAt: str(r.SUBMITTED_AT),
        reviewedBy: optStr(r.REVIEWED_BY),
        reviewedAt: optStr(r.REVIEWED_AT),
        reviewComment: optStr(r.REVIEW_COMMENT),
        amounts: [],
        log: [],
      };
      byId.set(id, s);
    }
    s.amounts.push({ month: str(r.MONTH), amount: num(r.AMOUNT) });
  }
  for (const r of log) {
    byId.get(str(r.SUBMISSION_ID))?.log.push({
      action: str(r.ACTION),
      from: optStr(r.FROM_STATUS),
      to: str(r.TO_STATUS),
      actor: str(r.ACTOR),
      comment: optStr(r.COMMENT),
      at: str(r.AT),
    });
  }
  return [...byId.values()];
}

const callValue = (r: Row[]) => str(Object.values(r[0] ?? {})[0]);

export async function saveSubmission(p: {
  id: string | null;
  dept: string;
  account: string;
  amounts: number[];
  reason: string;
  actor: string;
  action: '下書き' | '提出';
}): Promise<string> {
  return callValue(
    await rows(SQL.saveSubmission, [p.id, p.dept, p.account, JSON.stringify(p.amounts), p.reason, p.actor, p.action]),
  );
}

export async function reviewSubmission(id: string, action: '承認' | '差し戻し', comment: string, actor: string): Promise<string> {
  return callValue(await rows(SQL.reviewSubmission, [id, action, comment, actor]));
}

export async function resetSubmissions(): Promise<string> {
  return callValue(await rows(SQL.resetSubmissions));
}

// ---------------------------------------------------------------------------
// Monthly report
// ---------------------------------------------------------------------------
export async function getReport(month: string): Promise<Report> {
  const r = (await rows(SQL.report, [month]))[0];
  return {
    month,
    content: r ? json<ReportContent>(r.CONTENT) : null,
    facts: r ? json<Record<string, unknown>>(r.FACTS) : null,
    model: r ? str(r.MODEL) : '',
    generatedAt: r ? str(r.GENERATED_AT) : '',
  };
}

export function validAccount(meta: Meta, code: string): Account | undefined {
  return meta.accounts.find((a) => a.code === code && (a.type === 'REVENUE' || a.type === 'COST'));
}
