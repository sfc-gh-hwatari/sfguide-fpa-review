// サンプル版の layout。app/layout.tsx に、/api/* をブラウザ内で答える SampleInstall を足したもの
import '@fontsource/biz-udpgothic/400.css';
import '@fontsource/biz-udpgothic/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import type { Metadata } from 'next';
import type React from 'react';

import { AppShell } from '@/components/app-shell';
import { FiscalProvider } from '@/components/fiscal-provider';
import { QueryProvider } from '@/components/query-provider';
import { SampleInstall } from '@/components/sample-install';
import { ThemeProvider } from '@/components/theme-provider';
import { APP_TITLE, DEFAULT_THEME, LOGO_SRC } from '@/lib/constants';
import './globals.css';

const THEME_SCRIPT = `try{var t=localStorage.getItem("theme")||${JSON.stringify(DEFAULT_THEME)};if(t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export const metadata: Metadata = {
  title: `${APP_TITLE}（サンプル版）`,
  description: '予算・実績・前年を同じ定義で並べ、営業利益の差異を要因に分け、ML の予測と部門の見込みで着地を出す経営企画向けアプリの例（合成データ、ブラウザだけで動くサンプル版）',
  icons: { icon: LOGO_SRC },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <SampleInstall />
        <ThemeProvider>
          <QueryProvider>
            <FiscalProvider>
              <AppShell>{children}</AppShell>
            </FiscalProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
