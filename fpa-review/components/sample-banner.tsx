'use client';

import { PACK_PAGE, SAMPLE_MODE } from '@/lib/hosted';

/** Shown only in the sample (the browser-only build). */
export function SampleBanner() {
  if (!SAMPLE_MODE) return null;
  return (
    <div className="border-b border-gold/40 bg-gold-soft/70 text-foreground">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs leading-relaxed sm:px-6">
        <span className="rounded-sm border border-gold/70 px-1.5 py-0.5 font-bold">サンプル版（ブラウザ内で動作）</span>
        <span className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
          会社・数字はすべて架空のデータです。AI の出力は Live 版で一度生成したものを記録したサンプルで、「【サンプル】」と出ます。承認などの操作はブラウザの中だけで反映し、再読み込みで初期状態に戻ります。
        </span>
        <a href={PACK_PAGE} className="ml-auto font-bold underline sm:ml-0 underline-offset-2 hover:opacity-80">
          説明ページ
        </a>
      </div>
    </div>
  );
}
