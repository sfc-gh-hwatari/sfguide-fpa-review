import { asset } from '@/lib/hosted';

export const APP_TITLE = '予実レビュー';
export const DEFAULT_THEME = 'light' as const;
export const LOGO_SRC = asset('/icon.svg');

export const NAV = [
  { href: '/', label: 'サマリ', hint: '予実の全体' },
  { href: '/bridge/', label: '差異ブリッジ', hint: '要因に分ける' },
  { href: '/matrix/', label: '科目×部門', hint: 'どこで差が出たか' },
  { href: '/accounts/5100/', label: '科目の詳細', hint: '推移と内訳', match: '/accounts/' },
  { href: '/forecast/', label: '着地見込み', hint: '通期の着地' },
  { href: '/submissions/', label: '部門の見込み', hint: '提出と承認' },
  { href: '/report/', label: '月次レポート', hint: '経営会議の下書き' },
] as const;

export const DRIVER_HELP: Record<string, string> = {
  VOLUME: '実際の数量と予算の数量の差 × セグメントの予算平均単価 × 予算の粗利率',
  MIX: '製品カテゴリの構成が変わった分（数量の差を予算単価で評価した額 − 平均単価で評価した額）× 予算の粗利率',
  PRICE: '実際の数量 ×（実際の単価 − 予算の単価）。為替は予算レートで評価',
  FX: '海外の売上を、実際のレートと予算レート（1 ドル 145 円）で換算した差',
  COST_RATE: '売上原価 − 実際の数量を予算の単価・予算の原価率で置き直した額。材料単価・固定費の吸収の差',
  LOGISTICS: '物流費の予算 − 実績（委託先別）',
  ADVERTISING: '広告宣伝費の予算 − 実績（媒体別）。発売時期のずれによる前倒しを含む',
  PERSONNEL: '販管費の人件費の予算 − 実績（部門別）',
  OTHER: '残りの販管費（販売促進費・地代家賃・減価償却費・システム費・その他）。端数もここに入る',
};
