// Records the Live app's API responses into lib/sample/snapshot.json for the sample build.
// Run against a Live dev server connected to Snowflake (as FPA_REVIEW_APP_ROLE):
//   npm run dev            (another terminal; port 3513)
//   RECORD_REDACT_USER=<your Snowflake user> npm run record   (BASE_URL=http://localhost:3513 by default)
// It calls every API the screens use, with every value the UI can produce: 8 closed months x
// 当月/累計, 12 accounts, 7 departments, the monthly reports, and 「作り直す」 once per comment
// and report (AI_COMPLETE runs again; the second version is what the sample returns after the
// button). Department submissions are reset to the seed first and after the run.
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://localhost:3513';
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'lib', 'sample', 'snapshot.json');
const CONCURRENCY = 4;

async function call(method, p, body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(BASE + p, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (res.ok) return json;
    console.warn(`  retry ${attempt} ${method} ${p}: ${res.status} ${JSON.stringify(json).slice(0, 120)}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  throw new Error(`${method} ${p} failed`);
}
const get = (p) => call('GET', p);
const post = (p, b) => call('POST', p, b);

async function pool(items, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

const started = Date.now();
await post('/api/submissions/reset', {});
const meta = await get('/api/meta');
const [trend, forecast, submissions] = await Promise.all([get('/api/trend'), get('/api/forecast'), get('/api/submissions')]);
const leaves = meta.accounts.filter((a) => a.type === 'REVENUE' || a.type === 'COST').map((a) => a.code);
const depts = meta.depts.map((d) => d.code);
const periods = ['MONTH', 'YTD'];

const snap = { recordedAt: new Date().toISOString().slice(0, 10), meta, trend, forecast, submissions, pl: {}, bridge: {}, accounts: {}, depts: {}, reports: {}, regenerated: {} };

const mp = meta.months.flatMap((m) => periods.map((p) => [m, p]));
await pool(mp, async ([m, p]) => {
  snap.pl[`${m}|${p}`] = await get(`/api/pl?month=${m}&period=${p}`);
  snap.bridge[`${m}|${p}`] = await get(`/api/bridge?month=${m}&period=${p}`);
});
console.log(`pl + bridge: ${mp.length * 2}`);
await pool(leaves.flatMap((a) => meta.months.map((m) => [a, m])), async ([a, m]) => {
  snap.accounts[`${a}|${m}`] = await get(`/api/accounts/${a}?month=${m}`);
});
console.log(`accounts: ${Object.keys(snap.accounts).length}`);
await pool(depts.flatMap((d) => meta.months.map((m) => [d, m])), async ([d, m]) => {
  snap.depts[`${d}|${m}`] = await get(`/api/depts/${d}?month=${m}`);
});
console.log(`depts: ${Object.keys(snap.depts).length}`);
await pool(meta.months, async (m) => {
  snap.reports[m] = await get(`/api/report?month=${m}`);
});
console.log(`reports: ${Object.keys(snap.reports).length}`);

if (!process.env.SKIP_REGENERATE) {
  const targets = [...leaves.map((k) => ['ACCOUNT', k]), ...depts.map((k) => ['DEPT', k]), ...meta.months.map((k) => ['REPORT', k])];
  await pool(targets, async ([kind, key]) => {
    const r = await post('/api/ai/regenerate', { kind, key });
    snap.regenerated[`${kind}|${key}`] = kind === 'REPORT' ? r.report : r.comment;
  });
  console.log(`regenerated: ${Object.keys(snap.regenerated).length}`);
}
await post('/api/submissions/reset', {});

// The recorded JSON must not carry a real user name: RECORD_REDACT_USER=<your Snowflake user>.
let text = JSON.stringify(snap);
const redact = (process.env.RECORD_REDACT_USER ?? '').trim();
if (/^[A-Za-z0-9_.@-]+$/.test(redact)) text = text.replace(new RegExp(redact.replace(/[.]/g, '\\.'), 'gi'), '<YOUR_USER>');
else console.warn('RECORD_REDACT_USER is not set: check the snapshot for your user name before committing.');
writeFileSync(OUT, text);
console.log(`wrote ${OUT} (${(text.length / 1024).toFixed(0)} KB) in ${Math.round((Date.now() - started) / 1000)} s`);
