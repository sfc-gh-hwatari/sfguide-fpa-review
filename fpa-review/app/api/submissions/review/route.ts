import { badRequest, errorResponse, readJson } from '@/lib/api-error';
import { PATTERNS, reviewSubmission } from '@/lib/fpa';
import { FPA_REVIEWER } from '@/lib/route';

export const dynamic = 'force-dynamic';

const MESSAGES: Record<string, string> = {
  BAD_INPUT: '差し戻すときは、コメントを入れてください。',
  BAD_STATE: '提出済みの見込みだけ、承認または差し戻しができます。',
  NOT_FOUND: 'この見込みは見つかりませんでした。',
};

/** FP and A approves or sends back a submission (PLAN.REVIEW_SUBMISSION). */
export async function POST(request: Request) {
  const b = await readJson(request);
  const id = String(b?.id ?? '');
  const action = b?.action === '承認' ? '承認' : b?.action === '差し戻し' ? '差し戻し' : null;
  const comment = typeof b?.comment === 'string' ? b.comment.trim().slice(0, 400) : '';
  if (!PATTERNS.submission.test(id) || !action) return badRequest('操作の指定が正しくありません。');
  try {
    const result = await reviewSubmission(id, action, comment, FPA_REVIEWER);
    if (result !== 'OK') return badRequest(MESSAGES[result] ?? '操作できませんでした。');
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse('review-submission', e);
  }
}
