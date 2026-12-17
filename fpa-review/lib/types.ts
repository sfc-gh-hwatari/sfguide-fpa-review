/** Shapes the API routes return (Live) and lib/sample/api.ts returns (sample). Amounts are in 千円. */

export type PeriodType = 'MONTH' | 'YTD';
export type AccountType = 'REVENUE' | 'COST' | 'SUBTOTAL_COST' | 'PROFIT';
export type Status = '下書き' | '提出済み' | '承認' | '差し戻し';
export const STATUSES: readonly Status[] = ['下書き', '提出済み', '承認', '差し戻し'];

export interface Account {
  code: string;
  name: string;
  parent: string | null;
  type: AccountType;
  sort: number;
}
export interface Dept {
  code: string;
  name: string;
  group: string;
  segment: string;
  manager: string;
}
export interface Meta {
  company: string;
  asOf: string; // YYYY-MM-DD
  fyStart: string; // YYYY-MM
  lastClosed: string; // YYYY-MM
  budgetFx: number;
  months: string[]; // closed months of the fiscal year, YYYY-MM
  remaining: string[]; // months not closed yet, YYYY-MM
  accounts: Account[];
  depts: Dept[];
  segments: { code: string; name: string }[];
  categories: { code: string; segment: string; name: string }[];
}

export interface PlRow {
  account: string;
  dept: string; // department code or 'ALL'
  budget: number;
  actual: number;
  priorYear: number;
}
export interface PlResponse {
  month: string;
  period: PeriodType;
  rows: PlRow[];
}

export interface TrendRow {
  month: string;
  account: string;
  budget: number;
  actual: number | null;
  priorYear: number;
}

export type Driver = 'VOLUME' | 'MIX' | 'PRICE' | 'FX' | 'COST_RATE' | 'LOGISTICS' | 'ADVERTISING' | 'PERSONNEL' | 'OTHER';
export interface BridgeDriver {
  driver: Driver;
  name: string;
  amount: number;
}
export interface BridgeItem {
  driver: Driver;
  item: string;
  name: string;
  segment: string | null;
  amount: number;
}
export interface BridgeResponse {
  month: string;
  period: PeriodType;
  opBudget: number;
  opActual: number;
  drivers: BridgeDriver[];
  items: BridgeItem[];
}

export interface Commentary {
  kind: 'ACCOUNT' | 'DEPT' | 'REPORT';
  key: string;
  headline: string;
  comment: string;
  points: string[];
  questions: string[];
  model: string;
  generatedAt: string;
}

export interface DrillRow {
  item: string;
  budget: number;
  actual: number;
  volumeBudget?: number | null;
  volumeActual?: number | null;
}
export interface AccountDetail {
  account: string;
  month: string;
  monthly: TrendRow[];
  byDept: PlRow[];
  drill: { title: string; rows: DrillRow[] } | null;
  headcount: { dept: string; budget: number; actual: number }[] | null;
  bridge: BridgeItem[];
  comment: Commentary | null;
}

export interface DeptDetail {
  dept: string;
  rows: PlRow[];
  headcount: { budget: number; actual: number } | null;
  comment: Commentary | null;
}

export interface ForecastComponent {
  account: string;
  dept: string;
  month: string;
  budget: number;
  forecast: number | null;
  lower: number | null;
  upper: number | null;
}
export interface ForecastLine {
  account: string;
  dept: string;
  fyBudget: number;
  ytdActual: number;
  fyPriorYear: number;
  mape: number | null;
}
export interface ForecastResponse {
  lastClosed: string;
  lines: ForecastLine[];
  components: ForecastComponent[];
}

export interface SubmissionLog {
  action: string;
  from: string | null;
  to: string;
  actor: string;
  comment: string | null;
  at: string;
}
export interface Submission {
  id: string;
  dept: string;
  account: string;
  status: Status;
  reason: string;
  submittedBy: string;
  submittedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  amounts: { month: string; amount: number }[];
  log: SubmissionLog[];
}

export interface ReportContent {
  title: string;
  overview: string;
  variances: string;
  landing: string;
  questions: string[];
}
export interface Report {
  month: string;
  content: ReportContent | null;
  facts: Record<string, unknown> | null;
  model: string;
  generatedAt: string;
}
