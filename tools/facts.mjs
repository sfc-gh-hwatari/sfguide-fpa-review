// Prints every number the pack page, README and catalog entry quote, from the recorded Live
// responses (fpa-review/lib/sample/snapshot.json) and the CSV files. The landing uses the same
// code as the screens (fpa-review/lib/finance.ts). Run after re-recording, then update the pages.
//   node tools/facts.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const { leafLandings, lineLandings, man, manSigned, pct, roundBridge, submissionEffect } = await import(path.join(ROOT, 'fpa-review/lib/finance.ts'));
const S = JSON.parse(readFileSync(path.join(ROOT, 'fpa-review/lib/sample/snapshot.json'), 'utf8'));
const rows = (f) => readFileSync(path.join(ROOT, 'data', f), 'utf8').trim().split('\n').length - 1;

const last = S.meta.lastClosed;
const pl = S.pl[`${last}|YTD`].rows.filter((r) => r.dept === 'ALL');
const line = (c) => pl.find((r) => r.account === c);
const op = line('8000');
const sales = line('4000');
const br = S.bridge[`${last}|YTD`];
const shown = roundBridge(br.drivers.map((d) => d.amount), br.opBudget, br.opActual);
const acc4000 = S.accounts[`4000|${last}`];
const h4 = acc4000.drill.rows.find((r) => r.item.startsWith('新シリーズ'));
const subs = S.submissions;
const fc = S.forecast;
const landing = (mode) => lineLandings(leafLandings(fc.lines, fc.components, subs, mode), S.meta.accounts).get('8000');
const mape = fc.lines.map((l) => l.mape).filter((v) => v !== null);
const count = (st) => subs.filter((s) => s.status === st).length;
const yv = (c) => {
  const r = line(c);
  return `${man(r.actual)} vs ${man(r.budget)} (${manSigned(r.actual - r.budget)})`;
};

const facts = {
  company: S.meta.company,
  asOf: S.meta.asOf,
  recordedAt: S.recordedAt,
  csvRows: {
    actuals: rows('actuals.csv'),
    budget: rows('budget.csv'),
    sales_detail: rows('sales_detail.csv'),
    vendor_spend: rows('vendor_spend.csv'),
    headcount: rows('headcount.csv'),
    fx_rates: rows('fx_rates.csv'),
    forecast_submissions: rows('forecast_submissions.csv'),
  },
  actualMonths: new Set(readFileSync(path.join(ROOT, 'data/actuals.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.slice(0, 7))).size,
  accountsLeaf: S.meta.accounts.filter((a) => a.type === 'REVENUE' || a.type === 'COST').length,
  departments: S.meta.depts.length,
  ytd: {
    period: `2026-04..${last}`,
    sales: `${man(sales.actual)} vs budget ${man(sales.budget)} (${manSigned(sales.actual - sales.budget)}), PY ${man(sales.priorYear)}`,
    op: `${man(op.actual)} vs budget ${man(op.budget)} (${manSigned(op.actual - op.budget)}, ${pct((op.actual - op.budget) / op.budget)}), PY ${man(op.priorYear)}`,
    material: yv('5100'),
    advertising: yv('7200'),
    logistics: yv('7400'),
    personnel: yv('7100'),
    newSeries: `${man(h4.actual)} vs budget ${man(h4.budget)} (volume ${h4.volumeActual} vs ${h4.volumeBudget} 千個)`,
  },
  bridgeYtd: Object.fromEntries(br.drivers.map((d, i) => [d.name, manSigned(shown[i])])),
  bridgeTotal: manSigned(br.opActual - br.opBudget),
  landing: Object.fromEntries(
    ['approved', 'ml', 'submitted'].map((m) => {
      const l = landing(m);
      return [m, `${man(l.landing)} vs FY budget ${man(l.fyBudget)} (${manSigned(l.landing - l.fyBudget)}, ${pct((l.landing - l.fyBudget) / l.fyBudget)}) range ${man(l.low)}..${man(l.high)}`];
    }),
  ),
  submissions: { total: subs.length, 下書き: count('下書き'), 提出済み: count('提出済み'), 承認: count('承認'), 差し戻し: count('差し戻し') },
  submissionEffects: Object.fromEntries(subs.map((s) => [s.id, manSigned(submissionEffect(s, fc.components, S.meta.accounts))])),
  ml: { series: fc.lines.length, forecastRows: fc.components.length, avgMape: `${((mape.reduce((a, b) => a + b, 0) / mape.length) * 100).toFixed(1)}% over ${mape.length} series` },
  ai: {
    accountComments: Object.keys(S.accounts).filter((k) => k.endsWith(last) && S.accounts[k].comment).length,
    deptComments: Object.keys(S.depts).filter((k) => k.endsWith(last) && S.depts[k].comment).length,
    reports: Object.values(S.reports).filter((r) => r.content).length,
    regenerated: Object.keys(S.regenerated).length,
  },
  snapshotKB: Math.round(readFileSync(path.join(ROOT, 'fpa-review/lib/sample/snapshot.json')).length / 1024),
};
console.log(JSON.stringify(facts, null, 2));
