'use client';

/** Hooks the screens use to call the API routes. Never imports the server-side @/lib/snowflake. */
import { useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  AccountDetail,
  BridgeResponse,
  DeptDetail,
  ForecastResponse,
  Meta,
  PeriodType,
  PlResponse,
  Report,
  Submission,
  TrendRow,
} from '@/lib/types';

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  } catch {
    throw new Error('サーバーに接続できませんでした。');
  }
  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `通信がうまくいきませんでした（${response.status}）。`;
    throw new Error(message);
  }
  return body as T;
}

export function postJson<T>(url: string, payload: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'POST', body: JSON.stringify(payload) });
}

const STALE = 60_000;

export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: () => apiFetch<Meta>('/api/meta'), staleTime: Infinity });

export const usePl = (month: string | null, period: PeriodType) =>
  useQuery({
    queryKey: ['pl', month, period],
    queryFn: () => apiFetch<PlResponse>(`/api/pl?month=${month}&period=${period}`),
    enabled: !!month,
    staleTime: STALE,
  });

export const useTrend = () => useQuery({ queryKey: ['trend'], queryFn: () => apiFetch<TrendRow[]>('/api/trend'), staleTime: STALE });

export const useBridge = (month: string | null, period: PeriodType) =>
  useQuery({
    queryKey: ['bridge', month, period],
    queryFn: () => apiFetch<BridgeResponse>(`/api/bridge?month=${month}&period=${period}`),
    enabled: !!month,
    staleTime: STALE,
  });

export const useAccount = (code: string, month: string | null) =>
  useQuery({
    queryKey: ['account', code, month],
    queryFn: () => apiFetch<AccountDetail>(`/api/accounts/${code}?month=${month}`),
    enabled: !!month,
    staleTime: STALE,
  });

export const useDept = (code: string | null, month: string | null) =>
  useQuery({
    queryKey: ['dept', code, month],
    queryFn: () => apiFetch<DeptDetail>(`/api/depts/${code}?month=${month}`),
    enabled: !!month && !!code,
    staleTime: STALE,
  });

export const useForecast = () =>
  useQuery({ queryKey: ['forecast'], queryFn: () => apiFetch<ForecastResponse>('/api/forecast'), staleTime: STALE });

export const useSubmissions = () =>
  useQuery({ queryKey: ['submissions'], queryFn: () => apiFetch<Submission[]>('/api/submissions'), staleTime: 10_000 });

export const useReport = (month: string | null) =>
  useQuery({
    queryKey: ['report', month],
    queryFn: () => apiFetch<Report>(`/api/report?month=${month}`),
    enabled: !!month,
    staleTime: STALE,
  });

/** After a write: submissions change the landing; a regenerated comment changes its screen. */
export function useRefresh() {
  const client = useQueryClient();
  return (...keys: string[]) => Promise.all(keys.map((k) => client.invalidateQueries({ queryKey: [k] })));
}
