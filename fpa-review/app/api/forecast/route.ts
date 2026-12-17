import { getForecast } from '@/lib/fpa';
import { handle } from '@/lib/route';

export const dynamic = 'force-dynamic';

/** Landing components: FY budget and YTD actual per leaf, ML forecast with interval per remaining month. */
export async function GET() {
  return handle('forecast', getForecast);
}
