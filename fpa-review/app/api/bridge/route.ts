import { badRequest } from '@/lib/api-error';
import { getBridge, isPeriod, PATTERNS } from '@/lib/fpa';
import { handle, query } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** Operating-profit variance bridge by driver: ?month=YYYY-MM&period=MONTH|YTD */
export async function GET(request: Request) {
  const q = query(request);
  const month = q.get('month') ?? '';
  const period = q.get('period');
  if (!PATTERNS.month.test(month) || !isPeriod(period)) return badRequest('月または期間の指定が正しくありません。');
  return handle('bridge', () => getBridge(month, period));
}
