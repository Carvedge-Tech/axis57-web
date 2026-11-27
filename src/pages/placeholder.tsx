import { useTranslation } from 'react-i18next'

export function PlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return (
    <div>
      <h1 className="font-heading mb-2 text-2xl font-semibold tracking-tight">{t(titleKey)}</h1>
      <p className="text-muted-foreground">{t('placeholder.soon')}</p>
    </div>
  )
}
