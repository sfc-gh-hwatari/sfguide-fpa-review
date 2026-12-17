import { badRequest } from '@/lib/api-error';
import { getDeptDetail, PATTERNS } from '@/lib/fpa';
import { handle, query } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** One department: its accounts year-to-date, headcount and the AI comment. ?month=YYYY-MM */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const month = query(request).get('month') ?? '';
  if (!PATTERNS.dept.test(code) || !PATTERNS.month.test(month)) return badRequest('部門または月の指定が正しくありません。');
  return handle('dept', () => getDeptDetail(code, month));
}
