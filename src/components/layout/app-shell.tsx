import { Menu } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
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

function Brand() {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2.5 px-2">
      <Logo />
      <div className="leading-tight">
        <div className="font-heading text-[15px] font-semibold tracking-tight">{t('app.name')}</div>
        <div className="text-muted-foreground text-xs">{t('app.tagline')}</div>
      </div>
    </div>
  )
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {NAV.map(({ path, key, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          onClick={onNavigate}
          data-testid={`nav-${key}`}
          className={({ isActive }) =>
            cn(
              'group text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive && 'bg-muted text-foreground',
            )
          }
        >
          <Icon className="size-4 shrink-0 opacity-80 group-[.active]:opacity-100" />
          {t(`nav.${key}`)}
        </NavLink>
      ))}
    </nav>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { t } = useTranslation()

  return (
    <div className="bg-background flex min-h-svh">
      <aside className="bg-sidebar/60 border-sidebar-border sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-6 border-r px-3 py-5 md:flex">
        <Brand />
        <NavList />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/80 sticky top-0 z-20 flex h-14 items-center gap-2 border-b px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu" />}
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-64 gap-6 px-3 py-5">
              <SheetTitle className="sr-only">{t('app.name')}</SheetTitle>
              <Brand />
              <NavList onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <div className="md:hidden">
            <Logo className="size-6" />
          </div>
          <div className="flex-1" />
          <ConnectionPill />
          <LanguageMenu />
          <ThemeMenu />
        </header>

        <SaveNotice />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  )
}
