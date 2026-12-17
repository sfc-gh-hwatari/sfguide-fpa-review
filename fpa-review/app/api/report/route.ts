import { badRequest } from '@/lib/api-error';
import { getReport, PATTERNS } from '@/lib/fpa';
import { handle, query } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** The AI draft of the monthly management report and the facts it was written from. ?month=YYYY-MM */
export async function GET(request: Request) {
  const month = query(request).get('month') ?? '';
  if (!PATTERNS.month.test(month)) return badRequest('月の指定が正しくありません。');
  return handle('report', () => getReport(month));
}
