import { badRequest, errorResponse, readJson } from '@/lib/api-error';
import { getMeta, getSubmissions, PATTERNS, saveSubmission, validAccount } from '@/lib/fpa';
import { handle } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** Every department submission for the remaining months, with its history. */
export async function GET() {
  return handle('submissions', getSubmissions);
}

const MESSAGES: Record<string, string> = {
  BAD_INPUT: '入力が正しくありません。4 か月分の金額と理由を入れてください。',
  LOCKED: '提出済み・承認済みの見込みは直せません。差し戻されたものだけ直せます。',
  NOT_FOUND: 'この見込みは見つかりませんでした。',
};

/** Saves a draft or submits a revised forecast (PLAN.SAVE_SUBMISSION). Amounts in 千円. */
export async function POST(request: Request) {
  const b = await readJson(request);
  const id = b?.id === null || b?.id === undefined ? null : String(b.id);
  const dept = String(b?.dept ?? '');
  const account = String(b?.account ?? '');
  const reason = typeof b?.reason === 'string' ? b.reason.trim() : '';
  const action = b?.action === '提出' ? '提出' : b?.action === '下書き' ? '下書き' : null;
  const amounts = Array.isArray(b?.amounts) ? b.amounts.map(Number) : [];
  if (
    (id !== null && !PATTERNS.submission.test(id)) ||
    !PATTERNS.dept.test(dept) ||
    !PATTERNS.account.test(account) ||
    !action ||
    reason.length === 0 ||
    reason.length > 400 ||
    amounts.length !== 4 ||
    amounts.some((a: number) => !Number.isFinite(a) || a < 0 || a > 1e9)
  ) {
    return badRequest(MESSAGES.BAD_INPUT);
  }
  try {
    const meta = await getMeta();
    const manager = meta.depts.find((d) => d.code === dept)?.manager;
    if (!manager || !validAccount(meta, account)) return badRequest(MESSAGES.BAD_INPUT);
    const result = await saveSubmission({ id, dept, account, amounts, reason, actor: manager, action });
    if (MESSAGES[result]) return badRequest(MESSAGES[result]);
    return Response.json({ ok: true, id: result });
  } catch (e) {
    return errorResponse('save-submission', e);
  }
}
