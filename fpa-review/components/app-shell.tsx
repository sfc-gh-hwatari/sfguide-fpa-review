'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { useFiscal } from '@/components/fiscal-provider';
import { SampleBanner } from '@/components/sample-banner';
import { ThemeToggle } from '@/components/theme-toggle';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { APP_TITLE, LOGO_SRC, NAV } from '@/lib/constants';
import { dateLong, monthLabel } from '@/lib/finance';
import { cn } from '@/lib/utils';

function BrandMark({ size = 30 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={LOGO_SRC} width={size} height={size} alt="" className="rounded-[6px]" />;
}

function isActive(pathname: string, item: (typeof NAV)[number]) {
  const p = pathname.replace(/^\/sfguide-fpa-review\/try/, '') || '/';
  if ('match' in item && item.match) return p.startsWith(item.match);
  if (item.href === '/') return p === '/' || p === '';
  return p.startsWith(item.href.replace(/\/$/, ''));
}

function MonthPicker({ onPick }: { onPick?: () => void }) {
  const { meta, month, setMonth } = useFiscal();
  if (!meta) return <div className="h-[132px]" />;
  return (
    <div>
      <div className="caps mb-1.5 flex items-baseline justify-between">
        <span>決算月</span>
        <span className="font-normal normal-case tracking-normal">FY2026</span>
      </div>
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="決算月">
        {meta.months.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={m === month}
            onClick={() => {
              setMonth(m);
              onPick?.();
            }}
            className={cn(
              'num h-8 rounded-sm border text-[13px] transition-colors',
              m === month
                ? 'border-gold bg-gold text-white dark:text-[#0d1528]'
                : 'border-border bg-card text-foreground hover:border-gold/70',
            )}
          >
            {monthLabel(m)}
          </button>
        ))}
        {meta.remaining.map((m) => (
          <span key={m} className="num flex h-8 items-center justify-center rounded-sm border border-dashed text-[13px] text-muted-foreground/70" title="まだ締まっていない月">
            {monthLabel(m)}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">破線は未決算（着地見込みで予測）</p>
    </div>
  );
}

function NavList({ onPick }: { onPick?: () => void }) {
  const pathname = usePathname() ?? '/';
  return (
    <nav aria-label="画面" className="space-y-0.5">
      {NAV.map((item) => {
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onPick}
            className={cn(
              'group flex items-baseline justify-between rounded-sm border-l-[3px] px-3 py-2 text-sm transition-colors',
              active ? 'border-gold bg-card font-bold text-foreground shadow-[0_1px_0_var(--rule)]' : 'border-transparent text-foreground/80 hover:bg-card/70',
            )}
            aria-current={active ? 'page' : undefined}
          >
            <span>{item.label}</span>
            <span className="text-[11px] font-normal text-muted-foreground">{item.hint}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function RailFooter() {
  const { meta } = useFiscal();
  return (
    <div className="space-y-2 border-t pt-3 text-[11px] text-muted-foreground">
      <p>基準日：{meta ? dateLong(meta.asOf) : '—'}</p>
      <p>単位：百万円（△は減少・マイナス）</p>
      <ThemeToggle />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { meta } = useFiscal();
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-5 overflow-y-auto border-r bg-rail px-4 py-5 lg:flex">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <div className="leading-tight">
            <div className="text-[17px] font-bold tracking-wide">{APP_TITLE}</div>
            <div className="text-[11px] text-muted-foreground">{meta?.company ?? '\u00a0'}</div>
          </div>
        </div>
        <MonthPicker />
        <NavList />
        <div className="mt-auto">
          <RailFooter />
        </div>
      </aside>

      <div className="min-w-0">
        <SampleBanner />
        <header className="flex items-center gap-3 border-b bg-rail px-4 py-2.5 lg:hidden">
          <button type="button" aria-label="メニューを開く" onClick={() => setOpen(true)} className="rounded-sm border p-1.5">
            <Menu className="h-4 w-4" />
          </button>
          <BrandMark size={24} />
          <span className="font-bold">{APP_TITLE}</span>
          <span className="ml-auto truncate text-[11px] text-muted-foreground">{meta?.company}</span>
        </header>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-[290px] space-y-5 overflow-y-auto bg-rail p-4">
            <SheetTitle className="flex items-center gap-2">
              <BrandMark size={24} />
              {APP_TITLE}
            </SheetTitle>
            <SheetDescription className="sr-only">決算月と画面を選びます</SheetDescription>
            <MonthPicker onPick={() => setOpen(false)} />
            <NavList onPick={() => setOpen(false)} />
            <RailFooter />
          </SheetContent>
        </Sheet>
        <main className="mx-auto max-w-[1180px] px-4 pb-16 pt-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

/** Page title row: screen name, a one-line explanation, and optional controls on the right. */
export function PageHead({ title, sub, chips, children }: { title: string; sub?: React.ReactNode; chips?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-x-6 gap-y-3 border-b-2 border-foreground pb-3">
      <div className="min-w-0 flex-[1_1_18rem]">
        <h1 className="text-[22px] font-bold tracking-wide">{title}</h1>
        {sub ? <p className="mt-0.5 text-[13px] text-muted-foreground">{sub}</p> : null}
        {chips ? <div className="mt-1.5 flex flex-wrap gap-1.5">{chips}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

/** Segmented control (当月 / 累計 / 通期着地 …) */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-sm border bg-card p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 rounded-[2px] px-3 text-[13px] transition-colors',
            o.value === value ? 'bg-foreground font-bold text-background' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Panel({ title, aside, children, className }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-md border bg-card p-4', className)}>
      {title ? (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-bold">{title}</h2>
          {aside ? <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{aside}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
