'use client';

/** The fiscal month picked in the left rail, shared by every screen (kept in localStorage). */
import { createContext, useContext, useEffect, useState } from 'react';

import { useMeta } from '@/components/use-fpa';
import type { Meta } from '@/lib/types';

interface FiscalValue {
  meta: Meta | undefined;
  month: string | null;
  setMonth: (m: string) => void;
  metaError: Error | null;
}
const FiscalContext = createContext<FiscalValue>({ meta: undefined, month: null, setMonth: () => {}, metaError: null });
const KEY = 'fpa-review-month';

export function FiscalProvider({ children }: { children: React.ReactNode }) {
  const { data: meta, error } = useMeta();
  const [month, setMonthState] = useState<string | null>(null);

  useEffect(() => {
    if (!meta) return;
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem(KEY) : null;
    setMonthState(stored && meta.months.includes(stored) ? stored : meta.lastClosed);
  }, [meta]);

  const setMonth = (m: string) => {
    setMonthState(m);
    try {
      window.localStorage.setItem(KEY, m);
    } catch {
      // private mode: keep it in memory only
    }
  };

  return <FiscalContext.Provider value={{ meta, month, setMonth, metaError: error as Error | null }}>{children}</FiscalContext.Provider>;
}

export function useFiscal() {
  return useContext(FiscalContext);
}
