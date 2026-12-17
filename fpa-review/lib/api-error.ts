/** API ルート共通のエラー応答と入力読み取り（サーバー専用）。 */
import { isSarError } from '@snowflake/sar-sdk';

/** Snowflake のメッセージ（SQL のリテラルを含みうる）はログにだけ出し、画面には平易な文を返す */
export function errorResponse(context: string, e: unknown): Response {
  console.error(new Date().toISOString(), `[${context}]`, e);
  const code = isSarError(e) ? e.details.errorCode : undefined;
  const message =
    code === '002003'
      ? 'データが見つからないか、参照する権限がありません。'
      : code === '003001'
        ? 'このアプリのロールには、その操作の権限がありません。'
        : 'Snowflake への問い合わせに失敗しました。少し待ってからもう一度お試しください。';
  return Response.json({ error: message, code }, { status: 500 });
}

export function badRequest(message: string): Response {
  return Response.json({ error: message }, { status: 400 });
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
