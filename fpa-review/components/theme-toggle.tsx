'use client';

import { Moon, Sun } from 'lucide-react';

import { useTheme } from '@/components/theme-provider';

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="inline-flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-bold text-muted-foreground hover:text-foreground"
      aria-label={dark ? 'ライトの表示にする' : 'ダークの表示にする'}
    >
      {dark ? <Sun className="h-3.5 w-3.5" aria-hidden /> : <Moon className="h-3.5 w-3.5" aria-hidden />}
      {dark ? 'ライト' : 'ダーク'}
    </button>
  );
}
