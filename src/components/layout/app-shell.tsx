import { Menu, PanelLeft, ChevronRight, Keyboard } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useDeviceState } from '@/device/context'
import { StatusFlag } from '@/protocol/constants'
import { cn } from '@/lib/utils'
import { ConnectionPill } from './connection-pill'
import { LanguageMenu } from './language-menu'
import { Logo } from './logo'
import { NAV } from './nav'
import { ThemeMenu } from './theme-menu'

function SaveNotice() {
  const { t } = useTranslation()
  const { conn, status } = useDeviceState()
  const flags = status?.flags ?? 0
  if (conn !== 'connected' || !(flags & (StatusFlag.SAVING | StatusFlag.SAVE_ERR))) return null
  const error = !!(flags & StatusFlag.SAVE_ERR)
  return (
    <div
      data-testid="save-status"
      role={error ? 'alert' : 'status'}
      className={cn(
        'pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full border bg-background px-4 py-2 text-center text-sm shadow-sm',
        error ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {error ? t('connection.retryWrite') : t('connection.writing')}
    </div>
  )
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  return (
    <>
      <NavLink
        to="/"
        aria-label={t('app.tagline')}
        onClick={onNavigate}
        className="flex h-[54px] shrink-0 items-center gap-2.5 px-3"
      >
        <Logo className="size-6" />
        <span className="text-[17px] font-semibold tracking-[-0.04em]">Carvedge</span>
      </NavLink>
      <nav className="flex flex-1 flex-col gap-6 overflow-y-auto pt-5 pb-3" aria-label={t('app.tagline')}>
        {(['keyboard', 'tools', 'help'] as const).map((group) => (
          <div key={group} className={cn('space-y-0.5', group === 'help' && 'mt-auto')}>
            <div className="text-muted-foreground mb-2 px-3 text-xs font-medium">{t('app.' + group)}</div>
            {NAV.filter((item) => item.group === group).map(({ path, key, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                end={path === '/'}
                onClick={onNavigate}
                data-testid={`nav-${key}`}
                className={({ isActive }) =>
                  cn(
                    'group flex min-h-[35px] items-center gap-2.5 rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors',
                    isActive
                      ? 'bg-sidebar-accent text-foreground'
                      : 'text-sidebar-foreground hover:text-foreground hover:bg-accent/70',
                  )
                }
              >
                <Icon className="text-muted-foreground group-aria-[current=page]:text-sys size-4 shrink-0" />
                {t(`nav.${key}`)}
                {key === 'about' && (
                  <span
                    aria-hidden="true"
                    className="text-muted-foreground ml-auto text-xs font-normal tabular-nums"
                  >
                    v{__APP_VERSION__}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const active = NAV.find(({ path }) => path === pathname)

  return (
    <div
      className={cn(
        'bg-sidebar flex min-h-svh [--sidebar-width:0px]',
        !collapsed && 'md:[--sidebar-width:214px] lg:[--sidebar-width:224px]',
      )}
    >
      <aside
        id="sidebar"
        className={cn(
          'sticky top-0 hidden h-svh w-[var(--sidebar-width)] shrink-0 flex-col px-3',
          !collapsed && 'md:flex',
        )}
      >
        <Navigation />
      </aside>
      <div
        className={cn(
          'bg-background min-w-0 flex-1',
          !collapsed && 'md:border-sidebar-border md:rounded-tl-xl md:border-t md:border-l md:mt-1.5',
        )}
      >
        <header className="bg-background sticky top-0 z-20 flex h-12 items-center gap-1.5 border-b px-3 md:rounded-tl-xl md:px-5">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" className="md:hidden" aria-label={t('app.menu')} />}
            >
              <Menu />
            </SheetTrigger>
            <SheetContent side="left" className="bg-sidebar w-64 gap-0 px-3">
              <SheetTitle className="sr-only">{t('app.name')}</SheetTitle>
              <Navigation onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hidden md:inline-flex aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted"
            aria-label={t('app.menu')}
            aria-controls="sidebar"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeft className="size-4" />
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-medium">
            <div className="bg-border mx-2 hidden h-4 w-px md:block" />
            <Keyboard className="text-muted-foreground hidden size-4 sm:block" />
            <span className="shrink-0 tracking-tight">{t('app.name')}</span>
            {active && (
              <>
                <ChevronRight className="text-muted-foreground/60 hidden size-3.5 sm:block" />
                <span className="text-muted-foreground hidden truncate font-normal sm:block">
                  {t('nav.' + active.key)}
                </span>
              </>
            )}
          </div>
          <ConnectionPill />
          <div className="bg-border mx-1 h-4 w-px sm:mx-2" />
          <LanguageMenu />
          <ThemeMenu />
        </header>
        <SaveNotice />
        <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 lg:px-9 lg:py-9">{children}</main>
      </div>
    </div>
  )
}
