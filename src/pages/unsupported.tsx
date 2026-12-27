import { MicSetup } from '@/components/mic/setup'
import { MonitorX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Logo } from '@/components/layout/logo'
import { buttonVariants } from '@/components/ui/button'
import type { SupportProblem } from '@/lib/support'

export function UnsupportedPage({ problem }: { problem: SupportProblem }) {
  const { t } = useTranslation()
  return (
    <div
      className="bg-background flex flex-col min-h-svh items-center justify-center p-6"
      data-testid="unsupported"
    >
      <div className="max-w-md text-center">
        <Logo className="mx-auto mb-8 size-12" />
        <div className="bg-muted mx-auto mb-5 flex size-12 items-center justify-center rounded-2xl">
          <MonitorX className="text-muted-foreground size-6" />
        </div>
        <h1 className="font-heading mb-3 text-2xl font-semibold tracking-tight">{t('unsupported.title')}</h1>
        <p className="text-muted-foreground mb-8 leading-relaxed">{t(`unsupported.${problem}`)}</p>
        {problem === 'no-webhid' && (
          <a
            className={buttonVariants({ size: 'lg' })}
            href="https://www.google.com/chrome/"
            rel="noreferrer"
          >
            {t('unsupported.action')}
          </a>
        )}
      </div>
      <div className="w-full max-w-3xl">
        <MicSetup />
      </div>
    </div>
  )
}
