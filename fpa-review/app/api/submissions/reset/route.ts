import { errorResponse } from '@/lib/api-error';
import { resetSubmissions } from '@/lib/fpa';

export const dynamic = 'force-dynamic';

/** Puts the department submissions back to the seed data (PLAN.RESET_SUBMISSIONS). */
export async function POST() {
  try {
    await resetSubmissions();
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse('reset-submissions', e);
  }
}
