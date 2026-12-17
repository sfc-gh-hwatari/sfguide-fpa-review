import { badRequest, errorResponse, readJson } from '@/lib/api-error';
import { getMeta, PATTERNS, regenerate, validAccount } from '@/lib/fpa';

export const dynamic = 'force-dynamic';

/** Runs AI_COMPLETE again for one comment or report (PLAN.GENERATE_COMMENTARY) and returns it. */
export async function POST(request: Request) {
  const b = await readJson(request);
  const kind = b?.kind === 'ACCOUNT' || b?.kind === 'DEPT' || b?.kind === 'REPORT' ? b.kind : null;
  const key = String(b?.key ?? '');
  if (!kind) return badRequest('作り直す対象の指定が正しくありません。');
  try {
    const meta = await getMeta();
    const ok =
      kind === 'ACCOUNT'
        ? PATTERNS.account.test(key) && !!validAccount(meta, key)
        : kind === 'DEPT'
          ? PATTERNS.dept.test(key) && meta.depts.some((d) => d.code === key)
          : PATTERNS.month.test(key) && meta.months.includes(key);
    if (!ok) return badRequest('作り直す対象の指定が正しくありません。');
    return Response.json(await regenerate(kind, key));
  } catch (e) {
    return errorResponse('regenerate', e);
  }
}
