/**
 * Small helpers for the route handlers: one GET wrapper with error JSON, and request parsing.
 */
import { errorResponse } from '@/lib/api-error';

export const FPA_REVIEWER = '山本 彩';

export async function handle<T>(context: string, fn: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await fn(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return errorResponse(context, e);
  }
}

export function query(request: Request): URLSearchParams {
  return new URL(request.url).searchParams;
}
