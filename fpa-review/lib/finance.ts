/**
 * Arithmetic shared by every screen, in the Live app and in the sample alike: display formatting,
 * favorable signs, the rollup of leaf accounts into P&L lines, and the full-year landing.
 * The landing rule (also in sql/04_workflow.sql, PLAN.V_LANDING, for the AI report's facts):
 *   landing = actual (April .. last closed month)
 *           + for each remaining month: the approved department submission, else the ML forecast
 */
import type { Account, AccountType, ForecastComponent, ForecastLine, Status, Submission } from '@/lib/types';

// ---------------------------------------------------------------------------
// Formatting. Amounts are stored in 千円 and shown in 百万円 with one decimal.
// Negative numbers use the Japanese accounting mark △.
// ---------------------------------------------------------------------------
const nf1 = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 });

export function man(k: number | null | undefined): string {
  if (k === null || k === undefined || !Number.isFinite(k)) return '—';
  const v = Math.round(k / 100) / 10;
  return v < 0 ? `△${nf1.format(-v)}` : nf1.format(v === 0 ? 0 : v);
}
/** A variance with its sign: +12.3 / △12.3 */
export function manSigned(k: number | null | undefined): string {
  if (k === null || k === undefined || !Number.isFinite(k)) return '—';
  const v = Math.round(k / 100) / 10;
  if (v === 0) return '±0.0';
  return v > 0 ? `+${nf1.format(v)}` : `△${nf1.format(-v)}`;
}
export function pct(ratio: number | null | undefined, digits = 1): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  const v = ratio * 100;
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return `${(0).toFixed(digits)}%`;
  return v > 0 ? `+${s}%` : `△${s}%`;
}
export function int(n: number | null | undefined): string {
  return n === null || n === undefined || !Number.isFinite(n) ? '—' : nf0.format(n);
}
export function monthLabel(ym: string): string {
  return `${Number(ym.slice(5, 7))}月`;
}
export function monthLong(ym: string): string {
  return `${ym.slice(0, 4)}年${Number(ym.slice(5, 7))}月`;
}
const WD = ['日', '月', '火', '水', '木', '金', '土'];
/** 2026-12-08 -> 2026年12月8日（火） */
export function dateLong(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const wd = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}年${m}月${d}日（${wd}）`;
}
/** 2026-12-05 17:40 -> 12/5（土）17:40 */
export function dateTimeShort(s: string | null | undefined): string {
  if (!s) return '—';
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return s;
  const wd = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const t = s.length >= 16 ? ` ${s.slice(11, 16)}` : '';
  return `${m}/${d}（${wd}）${t}`;
}

// ---------------------------------------------------------------------------
// Sign rules
// ---------------------------------------------------------------------------
/** +1 when a higher actual is good for operating profit (revenue, profit lines), -1 for costs. */
export function goodSign(type: AccountType): 1 | -1 {
  return type === 'REVENUE' || type === 'PROFIT' ? 1 : -1;
}
export function favorable(type: AccountType, actual: number, budget: number): number {
  return (actual - budget) * goodSign(type);
}
export function variancePct(actual: number, budget: number): number | null {
  return budget === 0 ? null : (actual - budget) / Math.abs(budget);
}

/**
 * Rounds amounts (千円) to 0.1 百万円 so that the shown parts add up to the shown total
 * (largest remainder). Used for the bridge, whose drivers add up exactly to the total in 千円.
 */
export function roundToTotal(values: number[], unit = 100, targetUnits?: number): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  const target = targetUnits ?? Math.round(total / unit);
  const floors = values.map((v) => Math.floor(v / unit));
  let rest = target - floors.reduce((a, b) => a + b, 0);
  const order = values.map((v, i) => ({ i, frac: v / unit - Math.floor(v / unit) })).sort((a, b) => b.frac - a.frac);
  const out = [...floors];
  for (const { i } of order) {
    if (rest <= 0) break;
    out[i] += 1;
    rest -= 1;
  }
  for (const { i } of [...order].reverse()) {
    if (rest >= 0) break;
    out[i] -= 1;
    rest += 1;
  }
  return out.map((v) => v * unit);
}
/**
 * Bridge drivers rounded so that shown budget OP + shown drivers = shown actual OP. Each driver is
 * rounded on its own (so it matches the account's variance elsewhere); the last driver (その他)
 * takes the rounding, as it takes the residual in FIN.V_BRIDGE.
 */
export function roundBridge(drivers: number[], opBudget: number, opActual: number, unit = 100): number[] {
  const out = drivers.map((d) => Math.round(d / unit) * unit);
  if (!out.length) return out;
  const target = (Math.round(opActual / unit) - Math.round(opBudget / unit)) * unit;
  out[out.length - 1] += target - out.reduce((a, b) => a + b, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Rollup: a leaf account adds into itself, its subtotal (売上原価・販管費), 売上総利益 and 営業利益.
// Same as FIN.V_ACCOUNT_ROLLUP.
// ---------------------------------------------------------------------------
export const LINE_ORDER = ['4000', '5000', '5100', '5200', '5300', '6000', '7000', '7100', '7200', '7300', '7400', '7500', '7600', '7700', '7800', '8000'];
export function rollupTargets(acc: Account): { line: string; factor: 1 | -1 }[] {
  if (acc.type === 'REVENUE') return [{ line: acc.code, factor: 1 }, { line: '6000', factor: 1 }, { line: '8000', factor: 1 }];
  if (acc.type !== 'COST') return [];
  const out: { line: string; factor: 1 | -1 }[] = [{ line: acc.code, factor: 1 }];
  if (acc.parent) out.push({ line: acc.parent, factor: 1 });
  if (acc.parent === '5000') out.push({ line: '6000', factor: -1 });
  out.push({ line: '8000', factor: -1 });
  return out;
}

// ---------------------------------------------------------------------------
// Landing
// ---------------------------------------------------------------------------
export type LandingMode = 'approved' | 'ml' | 'submitted';
export const LANDING_MODES: { mode: LandingMode; label: string; note: string }[] = [
  { mode: 'approved', label: '承認済みを反映', note: '残りの月は承認済みの部門見込み、なければ ML の予測' },
  { mode: 'ml', label: 'ML の予測だけ', note: '残りの月はすべて ML Functions の予測' },
  { mode: 'submitted', label: '提出済みも反映', note: '承認待ちの見込みも承認したとみなす' },
];

export interface LeafLanding {
  account: string;
  dept: string;
  fyBudget: number;
  fyPriorYear: number;
  ytdActual: number;
  rest: number;
  restLow: number;
  restHigh: number;
  restBudget: number;
  landing: number;
  low: number;
  high: number;
  source: Record<string, 'submission' | 'ml' | 'budget'>; // per remaining month
  mape: number | null;
}

function usesSubmission(status: Status | undefined, mode: LandingMode): boolean {
  if (!status || mode === 'ml') return false;
  return status === '承認' || (mode === 'submitted' && status === '提出済み');
}

/** Landing per leaf account x department. */
export function leafLandings(
  lines: ForecastLine[],
  components: ForecastComponent[],
  submissions: Submission[],
  mode: LandingMode,
): LeafLanding[] {
  const subByKey = new Map<string, { status: Status; amount: number }>();
  for (const s of submissions) for (const a of s.amounts) subByKey.set(`${s.account}|${s.dept}|${a.month}`, { status: s.status, amount: a.amount });
  const compByLeaf = new Map<string, ForecastComponent[]>();
  for (const c of components) {
    const k = `${c.account}|${c.dept}`;
    const arr = compByLeaf.get(k) ?? [];
    arr.push(c);
    compByLeaf.set(k, arr);
  }
  return lines.map((l) => {
    let rest = 0;
    let restLow = 0;
    let restHigh = 0;
    let restBudget = 0;
    const source: LeafLanding['source'] = {};
    for (const c of compByLeaf.get(`${l.account}|${l.dept}`) ?? []) {
      restBudget += c.budget;
      const s = subByKey.get(`${c.account}|${c.dept}|${c.month}`);
      if (s && usesSubmission(s.status, mode)) {
        rest += s.amount;
        restLow += s.amount;
        restHigh += s.amount;
        source[c.month] = 'submission';
      } else if (c.forecast !== null) {
        rest += c.forecast;
        restLow += c.lower ?? c.forecast;
        restHigh += c.upper ?? c.forecast;
        source[c.month] = 'ml';
      } else {
        rest += c.budget;
        restLow += c.budget;
        restHigh += c.budget;
        source[c.month] = 'budget';
      }
    }
    return {
      account: l.account,
      dept: l.dept,
      fyBudget: l.fyBudget,
      fyPriorYear: l.fyPriorYear,
      ytdActual: l.ytdActual,
      rest,
      restLow,
      restHigh,
      restBudget,
      landing: l.ytdActual + rest,
      low: l.ytdActual + restLow,
      high: l.ytdActual + restHigh,
      source,
      mape: l.mape,
    };
  });
}

export interface LineLanding {
  line: string;
  fyBudget: number;
  fyPriorYear: number;
  ytdActual: number;
  landing: number;
  low: number;
  high: number;
}

/** Rolls leaf landings up to P&L lines. For a line that subtracts a cost, the cost's high end is the line's low end. */
export function lineLandings(leaves: LeafLanding[], accounts: Account[], dept?: string): Map<string, LineLanding> {
  const byCode = new Map(accounts.map((a) => [a.code, a]));
  const out = new Map<string, LineLanding>();
  for (const l of leaves) {
    if (dept && l.dept !== dept) continue;
    const acc = byCode.get(l.account);
    if (!acc) continue;
    for (const { line, factor } of rollupTargets(acc)) {
      const cur = out.get(line) ?? { line, fyBudget: 0, fyPriorYear: 0, ytdActual: 0, landing: 0, low: 0, high: 0 };
      cur.fyBudget += factor * l.fyBudget;
      cur.fyPriorYear += factor * l.fyPriorYear;
      cur.ytdActual += factor * l.ytdActual;
      cur.landing += factor * l.landing;
      cur.low += factor * (factor > 0 ? l.low : l.high);
      cur.high += factor * (factor > 0 ? l.high : l.low);
      out.set(line, cur);
    }
  }
  return out;
}

/** One line (default 営業利益) per remaining month: the value the landing uses, with the summed interval. */
export function monthlyLanding(
  components: ForecastComponent[],
  submissions: Submission[],
  accounts: Account[],
  mode: LandingMode,
  line = '8000',
): { month: string; value: number; low: number; high: number; budget: number }[] {
  const byCode = new Map(accounts.map((a) => [a.code, a]));
  const subByKey = new Map<string, { status: Status; amount: number }>();
  for (const s of submissions) for (const a of s.amounts) subByKey.set(`${s.account}|${s.dept}|${a.month}`, { status: s.status, amount: a.amount });
  const out = new Map<string, { month: string; value: number; low: number; high: number; budget: number }>();
  for (const c of components) {
    const acc = byCode.get(c.account);
    const t = acc ? rollupTargets(acc).find((x) => x.line === line) : undefined;
    if (!t) continue;
    const cur = out.get(c.month) ?? { month: c.month, value: 0, low: 0, high: 0, budget: 0 };
    const s = subByKey.get(`${c.account}|${c.dept}|${c.month}`);
    const useSub = s && usesSubmission(s.status, mode);
    const v = useSub ? s.amount : (c.forecast ?? c.budget);
    const lo = useSub ? s.amount : (c.lower ?? v);
    const hi = useSub ? s.amount : (c.upper ?? v);
    cur.value += t.factor * v;
    cur.low += t.factor * (t.factor > 0 ? lo : hi);
    cur.high += t.factor * (t.factor > 0 ? hi : lo);
    cur.budget += t.factor * c.budget;
    out.set(c.month, cur);
  }
  return [...out.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** How much one submission moves full-year operating profit if it is approved (vs. the ML forecast). */
export function submissionEffect(sub: Submission, components: ForecastComponent[], accounts: Account[]): number {
  const acc = accounts.find((a) => a.code === sub.account);
  if (!acc) return 0;
  let diff = 0;
  for (const a of sub.amounts) {
    const c = components.find((x) => x.account === sub.account && x.dept === sub.dept && x.month === a.month);
    const base = c ? (c.forecast ?? c.budget) : 0;
    diff += a.amount - base;
  }
  return diff * goodSign(acc.type);
}
