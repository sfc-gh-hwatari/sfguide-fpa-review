// Synthetic management P&L for 藍凪生活用品株式会社 (fictional), FY2023/4 .. FY2026/11 actuals and the
// FY2026 budget. Fixed seed, fixed as-of date: every run writes the same CSV files.
//   node data/generate.mjs
// Amounts are in 千円 (thousand yen, integers). Volumes in 千個. Overseas prices in USD.
// The scripted story (see data/README.md) is built into the numbers below.
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const OUT = path.dirname(new URL(import.meta.url).pathname);
const SEED = 20261208;
export const AS_OF = '2026-12-08';

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const noise = (sd) => {
  // Box-Muller, clipped to 2.5 sd
  const u = Math.max(rnd(), 1e-9);
  const v = rnd();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.max(-2.5, Math.min(2.5, z)) * sd;
};
const r0 = (x) => Math.round(x);
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------
// Masters
// ---------------------------------------------------------------------------
const ACCOUNTS = [
  // code, name, parent, type, sort
  ['4000', '売上高', '', 'REVENUE', 10],
  ['5000', '売上原価', '', 'SUBTOTAL_COST', 20],
  ['5100', '材料費', '5000', 'COST', 21],
  ['5200', '労務費', '5000', 'COST', 22],
  ['5300', '製造経費', '5000', 'COST', 23],
  ['6000', '売上総利益', '', 'PROFIT', 30],
  ['7000', '販管費', '', 'SUBTOTAL_COST', 40],
  ['7100', '人件費', '7000', 'COST', 41],
  ['7200', '広告宣伝費', '7000', 'COST', 42],
  ['7300', '販売促進費', '7000', 'COST', 43],
  ['7400', '物流費', '7000', 'COST', 44],
  ['7500', '地代家賃', '7000', 'COST', 45],
  ['7600', '減価償却費', '7000', 'COST', 46],
  ['7700', 'システム費', '7000', 'COST', 47],
  ['7800', 'その他販管費', '7000', 'COST', 48],
  ['8000', '営業利益', '', 'PROFIT', 50],
];
const DEPTS = [
  ['D10', '営業本部（家庭用品）', '営業', 'HOME', '高木 浩二'],
  ['D20', '営業本部（業務用品）', '営業', 'PRO', '佐々木 隆'],
  ['D30', '海外事業部', '営業', 'INTL', '中村 亮'],
  ['D40', 'マーケティング部', '本社', 'CORP', '石井 恵'],
  ['D50', '製造部', '製造', 'CORP', '小野 誠'],
  ['D60', '物流部', '本社', 'CORP', '森田 健'],
  ['D70', '管理部', '本社', 'CORP', '村上 直子'],
];
const SEGMENTS = [
  ['HOME', '家庭用品', 'JPY'],
  ['PRO', '業務用品', 'JPY'],
  ['INTL', '海外', 'USD'],
  ['CORP', '全社共通', 'JPY'],
];
// category: code, segment, name, base volume (千個/月), budget price, material ratio (budget)
const CATEGORIES = [
  ['H1', 'HOME', 'キッチン用品', 1050, 560, 0.39],
  ['H2', 'HOME', '収納用品', 690, 820, 0.40],
  ['H3', 'HOME', 'バス・ランドリー用品', 620, 450, 0.37],
  ['H4', 'HOME', '新シリーズ（詰め替え容器）', 0, 980, 0.33],
  ['P1', 'PRO', '清掃用品', 400, 900, 0.38],
  ['P2', 'PRO', '厨房用品', 250, 1200, 0.39],
  ['P3', 'PRO', '衛生用品', 300, 500, 0.36],
  ['I1', 'INTL', '北米向け', 300, 3.2, 0.38],
  ['I2', 'INTL', 'アジア向け', 420, 2.3, 0.38],
];
const BUDGET_FX = 145;

// ---------------------------------------------------------------------------
// Calendar: fiscal year April-March. FY2026 = 2026-04 .. 2027-03.
// ---------------------------------------------------------------------------
const months = [];
for (let fy = 2023; fy <= 2026; fy++) {
  for (let i = 0; i < 12; i++) {
    const m = ((3 + i) % 12) + 1;
    const y = m >= 4 ? fy : fy + 1;
    months.push({ fy, idx: i, key: `${y}-${String(m).padStart(2, '0')}` });
  }
}
const LAST_ACTUAL = '2026-11';
const actualMonths = months.filter((m) => m.key <= LAST_ACTUAL); // 44
const budgetMonths = months.filter((m) => m.fy === 2026); // 12
const date = (k) => `${k}-01`;
// Apr..Mar: spring new-life demand, summer, year-end peak, March fiscal year-end
const SEASON = [0.97, 0.96, 0.97, 1.01, 0.99, 0.97, 0.99, 1.02, 1.16, 0.92, 0.94, 1.1];
const GROWTH = { 2023: 0.925, 2024: 0.955, 2025: 0.982, 2026: 1.0 };
const PRICE_LEVEL = { 2023: 0.965, 2024: 0.975, 2025: 0.99, 2026: 1.0 };
// USD/JPY monthly average (fictional but in a plausible range)
const FX = {
  2023: [133.5, 137.1, 141.4, 141.2, 143.7, 146.6, 149.6, 149.8, 144.4, 146.1, 149.5, 149.7],
  2024: [153.3, 155.9, 157.9, 157.5, 146.3, 143.2, 149.5, 153.6, 153.8, 156.5, 151.9, 149.1],
  2025: [144.3, 144.9, 144.6, 146.7, 147.6, 147.9, 151.4, 154.2, 155.1, 153.6, 150.2, 149.4],
  2026: [148.6, 149.9, 151.1, 152.0, 152.5, 153.2, 154.1, 155.3],
};
const fxOf = (m) => FX[m.fy][m.idx];

// New product (H4) launch: budget assumed September 2026, actual launch slipped to November.
const H4_BUDGET = { '2026-09': 60, '2026-10': 90, '2026-11': 110, '2026-12': 140, '2027-01': 115, '2027-02': 120, '2027-03': 150 };
const H4_ACTUAL = { '2026-11': 42 };
const PRICE_UP_FROM = '2026-10'; // 家庭用品 +3% from October
const RESIN_FROM = '2026-07'; // material unit cost +4% from July

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------
const actuals = []; // MONTH, ACCOUNT_CODE, DEPT_CODE, SEGMENT_CODE, AMOUNT
const budget = [];
const salesDetail = []; // MONTH, SCENARIO, SEGMENT, CATEGORY, VOLUME, UNIT_PRICE, CURRENCY, FX_RATE, SALES_AMOUNT
const vendor = []; // MONTH, SCENARIO, ACCOUNT, DEPT, VENDOR, AMOUNT
const headcount = []; // MONTH, SCENARIO, DEPT, HEADCOUNT
const fxRows = []; // MONTH, CURRENCY, SCENARIO, RATE

const push = (arr, m, acct, dept, seg, amt) => arr.push([date(m.key), acct, dept, seg, r0(amt)]);

// Labor and overhead fixed parts by segment (千円/月, FY2026 budget level)
const LABOR = { HOME: 158000, PRO: 82000, INTL: 33000 };
const OVERHEAD_FIXED = { HOME: 88000, PRO: 47000, INTL: 15000 };
const OVERHEAD_VAR = 0.04;

// SG&A people: budget headcount by department; hiring planned from July (+18), actual delayed.
const HEADS_BASE = { D10: 120, D20: 88, D30: 40, D40: 30, D60: 78, D70: 95 };
const HIRE_PLAN = { D10: 7, D20: 0, D30: 5, D40: 2, D60: 0, D70: 4 }; // joins 2026-07 in the budget
const HIRE_ACTUAL_OCT = { D10: 3, D20: 0, D30: 2, D40: 1, D60: 0, D70: 1 }; // half joined in October
const COST_PER_HEAD = 780; // 千円/月 incl. benefits and bonus accrual
const MFG_HEADS = 520;

function scenarioSales(m, scen) {
  // returns per-category rows and per-segment totals (sales, flex sales at budget price/FX, material)
  const g = GROWTH[m.fy];
  const pl = PRICE_LEVEL[m.fy];
  const out = [];
  for (const [code, seg, , baseVol, price, mr] of CATEGORIES) {
    let vol;
    if (code === 'H4') {
      const plan = scen === 'BUDGET' ? H4_BUDGET : H4_ACTUAL;
      vol = plan[m.key] ?? 0;
      if (scen === 'ACTUAL' && vol) vol *= 1 + noise(0.01);
    } else {
      vol = baseVol * SEASON[m.idx] * g;
      if (scen === 'ACTUAL') {
        vol *= 1 + noise(seg === 'INTL' ? 0.012 : 0.015);
        if (seg === 'HOME' && m.key >= PRICE_UP_FROM && m.fy === 2026) vol *= 0.988; // a little volume lost after the price rise
        if (seg === 'PRO' && m.fy === 2026) vol *= 1.008;
      }
    }
    if (vol <= 0) continue;
    vol = r1(vol);
    let p = seg === 'INTL' ? price * (m.fy === 2026 ? 1 : pl) : price * pl;
    if (scen === 'ACTUAL' && seg === 'HOME' && code !== 'H4' && m.fy === 2026 && m.key >= PRICE_UP_FROM) p *= 1.03;
    p = seg === 'INTL' ? r2(p) : r0(p);
    const fx = seg === 'INTL' ? (scen === 'BUDGET' ? BUDGET_FX : fxOf(m)) : 1;
    const amount = r0(vol * p * fx);
    // material per unit in JPY at budget conditions of the year
    const pBudgetJpy = (seg === 'INTL' ? price * BUDGET_FX : price) * (m.fy === 2026 ? 1 : pl);
    let matUnit = pBudgetJpy * mr;
    if (scen === 'ACTUAL') {
      matUnit *= 1 + noise(0.004);
      if (m.fy === 2026 && m.key >= RESIN_FROM) matUnit *= 1.04;
    }
    out.push({ code, seg, vol, p, fx, amount, mat: vol * matUnit, flex: vol * pBudgetJpy });
    salesDetail.push([date(m.key), scen, seg, code, vol, p, seg === 'INTL' ? 'USD' : 'JPY', fx, amount]);
  }
  return out;
}

function genMonth(m, scen) {
  const rows = scen === 'BUDGET' ? budget : actuals;
  const g = GROWTH[m.fy];
  const cats = scenarioSales(m, scen);
  const bySeg = {};
  for (const c of cats) {
    const s = (bySeg[c.seg] ??= { sales: 0, mat: 0, flex: 0 });
    s.sales += c.amount;
    s.mat += c.mat;
    s.flex += c.flex;
  }
  const deptOfSeg = { HOME: 'D10', PRO: 'D20', INTL: 'D30' };
  let totalSales = 0;
  for (const seg of ['HOME', 'PRO', 'INTL']) {
    const s = bySeg[seg];
    totalSales += s.sales;
    push(rows, m, '4000', deptOfSeg[seg], seg, s.sales);
    push(rows, m, '5100', 'D50', seg, s.mat);
    const labor = LABOR[seg] * (0.97 + 0.03 * g) * (scen === 'ACTUAL' ? 1 + noise(0.008) : 1);
    push(rows, m, '5200', 'D50', seg, labor);
    const oh = OVERHEAD_FIXED[seg] * (0.97 + 0.03 * g) * (scen === 'ACTUAL' ? 1 + noise(0.012) : 1) + OVERHEAD_VAR * s.flex;
    push(rows, m, '5300', 'D50', seg, oh);
  }

  // 人件費 by department (headcount x cost per head)
  for (const [d, base] of Object.entries(HEADS_BASE)) {
    let heads = Math.round(base * (0.9 + 0.1 * g));
    if (m.fy === 2026) {
      const planned = m.key >= '2026-07' ? HIRE_PLAN[d] : 0;
      if (scen === 'BUDGET') heads += planned;
      else heads += m.key >= '2026-10' ? HIRE_ACTUAL_OCT[d] : 0;
      if (scen === 'ACTUAL' && d === 'D60' && m.key >= '2026-06') heads -= 1; // one retirement not replaced
    }
    headcount.push([date(m.key), scen, d, heads]);
    const rate = COST_PER_HEAD * (0.96 + 0.04 * g) * (scen === 'ACTUAL' ? 1.004 + noise(0.003) : 1);
    push(rows, m, '7100', d, DEPTS.find((x) => x[0] === d)[3], heads * rate);
  }
  headcount.push([date(m.key), scen, 'D50', Math.round(MFG_HEADS * (0.95 + 0.05 * g))]);

  // 広告宣伝費 (marketing) by media. Launch campaign: budget Oct-Jan, actual spent ahead in Aug-Sep.
  const adBase = 52000 * g * (m.idx === 8 ? 1.15 : 1);
  const campBudget = { '2026-10': 40000, '2026-11': 60000, '2026-12': 80000, '2027-01': 40000 };
  const campActual = { '2026-08': 30000, '2026-09': 70000, '2026-10': 20000, '2026-11': 48000 };
  const camp = m.fy === 2026 ? (scen === 'BUDGET' ? campBudget : campActual)[m.key] ?? 0 : 0;
  const media = [
    ['テレビ', 0.4, 0.55],
    ['Web 広告', 0.3, 0.25],
    ['SNS', 0.15, 0.15],
    ['交通広告', 0.15, 0.05],
  ];
  let adTotal = 0;
  for (const [name, share, campShare] of media) {
    const amt = r0((adBase * share + camp * campShare) * (scen === 'ACTUAL' ? 1 + noise(0.03) : 1));
    adTotal += amt;
    if (m.fy >= 2025) vendor.push([date(m.key), scen, '7200', 'D40', name, amt]);
  }
  rows.push([date(m.key), '7200', 'D40', 'CORP', adTotal]);

  // 販売促進費 3.4% of segment sales
  for (const seg of ['HOME', 'PRO', 'INTL']) {
    const base = scen === 'BUDGET' ? bySeg[seg].sales : bySeg[seg].flex;
    push(rows, m, '7300', deptOfSeg[seg], seg, 0.034 * base * (scen === 'ACTUAL' ? 1 + noise(0.025) : 1));
  }

  // 物流費 by carrier. Fuel surcharge from October (+6% on 幹線), more small-lot shipments from August.
  const flexAll = Object.values(bySeg).reduce((a, s) => a + s.flex, 0);
  const logiBase = 0.046 * (scen === 'BUDGET' ? totalSales : flexAll);
  const carriers = [
    ['委託先 A（幹線輸送）', 0.55, (k) => (k >= '2026-10' ? 1.06 : 1)],
    ['委託先 B（小口配送）', 0.3, (k) => (k >= '2026-10' ? 1.2 : k >= '2026-08' ? 1.12 : 1)],
    ['委託先 C（倉庫作業）', 0.15, () => 1],
  ];
  let logiTotal = 0;
  for (const [name, share, f] of carriers) {
    const story = scen === 'ACTUAL' && m.fy === 2026 ? f(m.key) : 1;
    const amt = r0(logiBase * share * story * (scen === 'ACTUAL' ? 1 + noise(0.012) : 1));
    logiTotal += amt;
    if (m.fy >= 2025) vendor.push([date(m.key), scen, '7400', 'D60', name, amt]);
  }
  rows.push([date(m.key), '7400', 'D60', 'CORP', logiTotal]);

  // Fixed SG&A
  const fixed = [
    ['7500', 'D60', 27500],
    ['7500', 'D70', 31800],
    ['7600', 'D60', 9200],
    ['7600', 'D70', 17600],
    ['7700', 'D70', 29800],
  ];
  for (const [a, d, base] of fixed) push(rows, m, a, d, 'CORP', base * (0.94 + 0.06 * g) * (scen === 'ACTUAL' ? 1 + noise(0.01) : 1));
  const other = { D10: 6200, D20: 4300, D30: 3900, D40: 2100, D50: 5600, D60: 3300, D70: 9800 };
  for (const [d, base] of Object.entries(other)) {
    push(rows, m, '7800', d, DEPTS.find((x) => x[0] === d)[3], base * g * (scen === 'ACTUAL' ? 1 + noise(0.05) : 1));
  }
  if (scen === 'ACTUAL') fxRows.push([date(m.key), 'USD', 'ACTUAL', fxOf(m)]);
  else fxRows.push([date(m.key), 'USD', 'BUDGET', BUDGET_FX]);
}

for (const m of actualMonths) genMonth(m, 'ACTUAL');
for (const m of budgetMonths) genMonth(m, 'BUDGET');

// ---------------------------------------------------------------------------
// Department submissions for the remaining months (Dec .. Mar). Amounts are the department's own
// view; the generator builds them from the same drivers so they are consistent with the story.
// ---------------------------------------------------------------------------
const REMAINING = ['2026-12', '2027-01', '2027-02', '2027-03'];
const bud = (acct, dept, k) => budget.filter((r) => r[0] === date(k) && r[1] === acct && r[2] === dept).reduce((a, r) => a + r[4], 0);
const submissions = [];
const sub = (id, dept, acct, amounts, reason, status, by, at, reviewer, reviewedAt, comment) => {
  REMAINING.forEach((k, i) => submissions.push([id, dept, acct, date(k), r0(amounts[i]), reason, status, by, at, reviewer ?? '', reviewedAt ?? '', comment ?? '']));
};
// S01 家庭用品の売上: existing items +3% price, ~1.2% volume loss, new series ramping after the November launch.
const h4Plan = [70, 80, 90, 108];
sub(
  'S01', 'D10', '4000',
  REMAINING.map((k, i) => (bud('4000', 'D10', k) - (H4_BUDGET[k] ?? 0) * 980) * 1.03 * 0.98 + h4Plan[i] * 980),
  '新シリーズ（詰め替え容器）は11月に発売し、12月 7 万個、1〜3月は 8〜11 万個を見込みます。10月の価格改定（+3%）で既存品の単価は予算を上回り、数量は 2% 程度減る前提です。',
  '提出済み', '高木 浩二', '2026-12-05 17:40', null, null, null,
);
// S02 材料費: resin +4% stays, includes the new series' production.
sub(
  'S02', 'D50', '5100',
  REMAINING.map((k, i) => (bud('5100', 'D50', k) - (H4_BUDGET[k] ?? 0) * 980 * 0.33) * 1.04 * 0.995 + h4Plan[i] * 980 * 0.33 * 1.04),
  '樹脂の購入単価は7月から 4% 上がったまま、年度末まで戻らない前提です。新シリーズの増産分（12〜3月で 34.8 万個）を含みます。',
  '提出済み', '小野 誠', '2026-12-04 11:20', null, null, null,
);
// S03 広告宣伝費: the campaign was spent ahead in Aug-Sep, so Dec-Jan come down.
sub(
  'S03', 'D40', '7200',
  REMAINING.map((k) => bud('7200', 'D40', k) - ({ '2026-12': 60000, '2027-01': 32000 }[k] ?? 0)),
  '発売キャンペーンの費用を、当初の9月発売に合わせて 8〜9 月に前倒しで使いました。その分、12月は 6,000 万円、1月は 3,200 万円を予算から減らし、年間では予算内に収めます。',
  '承認', '石井 恵', '2026-12-03 15:05', '山本 彩', '2026-12-04 10:12', '時期のずれとして扱います。年間の枠は変えません。',
);
// S04 物流費: small-lot shipments keep growing, fuel surcharge stays. Sent back by FP&A.
sub(
  'S04', 'D60', '7400',
  REMAINING.map((k) => bud('7400', 'D60', k) * (0.55 * 1.06 + 0.3 * 1.22 + 0.15)),
  '10月から幹線輸送の燃料サーチャージ（+6%）が加わり、小口配送は8月から件数が増えています。12月以降も同じ水準が続く前提です。',
  '差し戻し', '森田 健', '2026-12-02 18:30', '山本 彩', '2026-12-03 09:45', '小口配送の件数がいつまで増える想定か、月別の件数と単価に分けて示してください。',
);
// S05 人件費（管理部）: hiring delayed, 2 people join in January.
sub(
  'S05', 'D70', '7100',
  REMAINING.map((k) => bud('7100', 'D70', k) - COST_PER_HEAD * (k >= '2027-01' ? 2 : 3)),
  '中途採用の入社が遅れています。予定の 4 名のうち 1 名は10月に入社し、残りのうち 2 名は1月入社、1 名は来年度にずれます。',
  '承認', '村上 直子', '2026-12-01 16:00', '山本 彩', '2026-12-02 13:30', '採用計画の見直しとして承認します。',
);
// S06 海外の売上: FX 150 yen assumption, still a draft.
sub(
  'S06', 'D30', '4000',
  REMAINING.map((k) => (bud('4000', 'D30', k) / BUDGET_FX) * 150),
  '米ドルの販売数量は予算どおりの見込みです。為替は 1 ドル 150 円で置いています（予算は 145 円）。',
  '下書き', '中村 亮', '2026-12-07 19:10', null, null, null,
);

// ---------------------------------------------------------------------------
// Write CSV
// ---------------------------------------------------------------------------
const esc = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function write(name, header, rows) {
  writeFileSync(path.join(OUT, name), [header, ...rows].map((r) => r.map(esc).join(',')).join('\n') + '\n');
  console.log(`${name.padEnd(28)} ${String(rows.length).padStart(6)} rows`);
}
write('accounts.csv', ['ACCOUNT_CODE', 'ACCOUNT_NAME', 'PARENT_CODE', 'ACCOUNT_TYPE', 'SORT_ORDER'], ACCOUNTS);
write('departments.csv', ['DEPT_CODE', 'DEPT_NAME', 'DEPT_GROUP', 'SEGMENT_CODE', 'MANAGER'], DEPTS);
write('segments.csv', ['SEGMENT_CODE', 'SEGMENT_NAME', 'CURRENCY'], SEGMENTS);
write('product_categories.csv', ['CATEGORY_CODE', 'SEGMENT_CODE', 'CATEGORY_NAME'], CATEGORIES.map((c) => [c[0], c[1], c[2]]));
write('actuals.csv', ['MONTH', 'ACCOUNT_CODE', 'DEPT_CODE', 'SEGMENT_CODE', 'AMOUNT'], actuals);
write('budget.csv', ['MONTH', 'ACCOUNT_CODE', 'DEPT_CODE', 'SEGMENT_CODE', 'AMOUNT'], budget);
write('sales_detail.csv', ['MONTH', 'SCENARIO', 'SEGMENT_CODE', 'CATEGORY_CODE', 'VOLUME', 'UNIT_PRICE', 'CURRENCY', 'FX_RATE', 'SALES_AMOUNT'], salesDetail);
write('fx_rates.csv', ['MONTH', 'CURRENCY', 'SCENARIO', 'RATE'], fxRows);
write('headcount.csv', ['MONTH', 'SCENARIO', 'DEPT_CODE', 'HEADCOUNT'], headcount);
write('vendor_spend.csv', ['MONTH', 'SCENARIO', 'ACCOUNT_CODE', 'DEPT_CODE', 'VENDOR', 'AMOUNT'], vendor);
write('forecast_submissions.csv', ['SUBMISSION_ID', 'DEPT_CODE', 'ACCOUNT_CODE', 'MONTH', 'AMOUNT', 'REASON', 'STATUS', 'SUBMITTED_BY', 'SUBMITTED_AT', 'REVIEWED_BY', 'REVIEWED_AT', 'REVIEW_COMMENT'], submissions);

// Quick summary for tuning the story (百万円)
const sum = (rows, pred) => rows.filter(pred).reduce((a, r) => a + r[4], 0);
const ytd = (r) => r[0] >= '2026-04-01' && r[0] <= '2026-11-01';
const py = (r) => r[0] >= '2025-04-01' && r[0] <= '2025-11-01';
const op = (rows, pred) => sum(rows, (r) => pred(r) && r[1] === '4000') - sum(rows, (r) => pred(r) && r[1] !== '4000');
const mm = (x) => (x / 1000).toFixed(1);
const b = op(budget, ytd);
const a = op(actuals, ytd);
console.log(`YTD sales  B ${mm(sum(budget, (r) => ytd(r) && r[1] === '4000'))}  A ${mm(sum(actuals, (r) => ytd(r) && r[1] === '4000'))}  PY ${mm(sum(actuals, (r) => py(r) && r[1] === '4000'))}`);
console.log(`YTD OP     B ${mm(b)}  A ${mm(a)}  var ${mm(a - b)} (${(((a - b) / b) * 100).toFixed(1)}%)  PY ${mm(op(actuals, py))}`);
console.log(`FY budget OP ${mm(op(budget, () => true))}  sales ${mm(sum(budget, (r) => r[1] === '4000'))}`);
for (const acct of ['4000', '5100', '5200', '5300', '7100', '7200', '7300', '7400', '7500', '7600', '7700', '7800']) {
  const bb = sum(budget, (r) => ytd(r) && r[1] === acct);
  const aa = sum(actuals, (r) => ytd(r) && r[1] === acct);
  console.log(`  ${acct} B ${mm(bb).padStart(9)} A ${mm(aa).padStart(9)} var ${mm(aa - bb).padStart(8)}`);
}
