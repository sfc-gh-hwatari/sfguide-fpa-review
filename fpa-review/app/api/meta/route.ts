import { getMeta } from '@/lib/fpa';
import { handle } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** Company, as-of date, fiscal months, accounts, departments, segments. */
export async function GET() {
  return handle('meta', getMeta);
}
