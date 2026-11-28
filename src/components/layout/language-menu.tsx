import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { loadLanguage } from '@/i18n'
import { LANGUAGES } from '@/i18n/languages'

export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  const current = LANGUAGES.find((l) => l.code === i18n.resolvedLanguage) ?? LANGUAGES[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="sm" aria-label={t('language.label')} data-testid="language-menu" />
        }
      >
        <Languages className="size-4" />
        <span className="hidden sm:inline">{current.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup
          value={current.code}
          onValueChange={(v) => void loadLanguage(String(v)).then(() => i18n.changeLanguage(String(v)))}
        >
          {LANGUAGES.map((l) => (
            <DropdownMenuRadioItem
              closeOnClick
              key={l.code}
              value={l.code}
              lang={l.code}
              data-testid={`lang-${l.code}`}
            >
              {l.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
