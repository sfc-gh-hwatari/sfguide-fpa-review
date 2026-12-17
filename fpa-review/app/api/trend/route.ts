import { getTrend } from '@/lib/fpa';
import { handle } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** Monthly budget / actual / prior year of every P&L line for the fiscal year. */
export async function GET() {
  return handle('trend', getTrend);
}
