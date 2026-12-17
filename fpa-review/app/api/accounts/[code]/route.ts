import { badRequest, errorResponse } from '@/lib/api-error';
import { getAccountDetail, getMeta, PATTERNS, validAccount } from '@/lib/fpa';
import { query } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** One account: monthly trend, departments, drill-down, bridge items, AI comment. ?month=YYYY-MM */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const month = query(request).get('month') ?? '';
  if (!PATTERNS.account.test(code) || !PATTERNS.month.test(month)) return badRequest('科目または月の指定が正しくありません。');
  try {
    if (!validAccount(await getMeta(), code)) return Response.json({ error: 'この科目は見つかりませんでした。' }, { status: 404 });
    return Response.json(await getAccountDetail(code, month), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return errorResponse('account', e);
  }
}
