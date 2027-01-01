import { BookOpen, Globe, Keyboard, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Logo } from '@/components/layout/logo'
import { PageHeader } from '@/components/page-header'
import { useDeviceState } from '@/device/context'
import { reportedVersion } from '@/device/store'
import { LANGUAGES } from '@/i18n/languages'
import { PROTOCOL_VERSION, Target } from '@/protocol/constants'

function Item({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 px-5 py-4">
      <span className="text-muted-foreground mt-0.5 [&_svg]:size-5">{icon}</span>
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-muted-foreground mt-0.5 text-sm leading-relaxed">{children}</div>
      </div>
    </div>
  )
}

export function AboutPage() {
  const { t } = useTranslation()
  const dongleVersion = reportedVersion(useDeviceState(), Target.DONGLE)
  return (
    <div data-testid="about-page">
      <PageHeader title={t('about.title')} />
      <div className="bg-card ring-foreground/10 mb-6 flex items-center gap-4 rounded-2xl p-5 ring-1">
        <Logo className="size-12" />
        <div>
          <div className="font-heading text-lg font-semibold">{t('app.name')}</div>
          <div className="text-muted-foreground text-sm" data-testid="about-maker">
            {t('about.maker')}
          </div>
          <div className="text-muted-foreground text-sm" data-testid="about-version">
            {t('about.version', { version: __APP_VERSION__, protocol: PROTOCOL_VERSION })}
            {dongleVersion ? ` · ${t('about.dongle', { version: dongleVersion })}` : ''}
          </div>
        </div>
      </div>
      <div className="bg-card ring-foreground/10 divide-border/70 divide-y rounded-2xl ring-1">
        <Item icon={<ShieldCheck />} title={t('about.privacy.title')}>
          {t('about.privacy.body')}
        </Item>
        <Item icon={<Keyboard />} title={t('about.browsers.title')}>
          {t('about.browsers.body')}
        </Item>
        <Item icon={<Globe />} title={t('about.languages.title')}>
          {LANGUAGES.map((l) => l.name).join(' · ')}. {t('about.languages.body')}
        </Item>
        <Item icon={<BookOpen />} title={t('about.licenses.title')}>
          {t('about.licenses.body')}
        </Item>
      </div>
    </div>
  )
}
