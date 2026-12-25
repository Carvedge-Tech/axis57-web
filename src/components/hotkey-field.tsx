import { Circle, Pencil, RotateCcw, X } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyCombo } from '@/components/kbd'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  KEY_USAGES,
  Mod,
  comboFromEvent,
  comboParts,
  hotkeyMods,
  hotkeyUsage,
  makeHotkey,
  type KeyGroup,
} from '@/keys/hid'
import { cn } from '@/lib/utils'

const MODS: [number, string][] = [
  [Mod.LCTL, 'Ctrl'],
  [Mod.LSFT, 'Shift'],
  [Mod.LALT, 'Alt'],
  [Mod.LGUI, 'GUI'],
]

// Keys a dictation app hotkey is usually built from; F13-F24 first (no
// keyboard has them, so they never clash).
const GROUPS: KeyGroup[] = ['function', 'letters', 'digits', 'symbols', 'navigation', 'numpad', 'basic']

/**
 * Mic hotkey editor: record it from the keyboard (left / right modifiers are
 * told apart), or pick modifiers and a key by hand (F13-F24 can't be typed
 * on most keyboards).
 */
export function HotkeyField({
  value,
  defaultValue,
  onChange,
  testId,
}: {
  value: number
  defaultValue: number
  onChange: (v: number) => void
  testId?: string
}) {
  const { t } = useTranslation()
  const still = useReducedMotion()
  const [recording, setRecording] = useState(false)
  const held = useRef(new Set<string>())
  const parts = comboParts(hotkeyMods(value), hotkeyUsage(value))

  useEffect(() => {
    if (!recording) return
    held.current.clear()
    const down = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (/^(Control|Shift|Alt|Meta)(Left|Right)$/.test(e.code)) {
        held.current.add(e.code)
        return
      }
      const combo = comboFromEvent(e, held.current)
      if (combo) {
        setRecording(false)
        onChange(makeHotkey(combo.mods, combo.usage))
      }
    }
    const up = (e: KeyboardEvent) => {
      held.current.delete(e.code)
      e.preventDefault()
    }
    const blur = () => setRecording(false)
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', blur)
    }
  }, [recording, onChange])

  return (
    <div className="flex max-w-full flex-wrap items-center gap-2" data-testid={testId}>
      <div
        className={cn(
          'relative flex h-9 min-w-32 flex-1 sm:min-w-44 items-center justify-center rounded-lg border px-3 transition-colors',
          recording ? 'border-ok bg-ok/5' : 'bg-muted/40',
        )}
        data-testid={testId && `${testId}-value`}
      >
        {recording ? (
          <span className="text-ok flex items-center gap-2 text-xs font-medium">
            <motion.span
              animate={still ? undefined : { opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.2, repeat: Infinity }}
            >
              <Circle className="size-2.5 fill-current" />
            </motion.span>
            {t('settings.hotkey.listening')}
          </span>
        ) : parts.length ? (
          <KeyCombo parts={parts} />
        ) : (
          <span className="text-muted-foreground text-xs">{t('settings.hotkey.none')}</span>
        )}
      </div>
      {recording ? (
        <Button variant="ghost" size="sm" onClick={() => setRecording(false)}>
          {t('common.cancel')}
        </Button>
      ) : (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRecording(true)}
            data-testid={testId && `${testId}-record`}
          >
            {t('settings.hotkey.record')}
          </Button>
          <ManualPicker value={value} onChange={onChange} />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('settings.hotkey.clear')}
            title={t('settings.hotkey.clear')}
            onClick={() => onChange(0)}
            disabled={value === 0}
          >
            <X />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('settings.resetOne')}
            title={t('settings.resetOne')}
            onClick={() => onChange(defaultValue)}
            disabled={value === defaultValue}
          >
            <RotateCcw />
          </Button>
        </>
      )}
    </div>
  )
}

function ManualPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t } = useTranslation()
  const mods = hotkeyMods(value)
  const usage = hotkeyUsage(value)
  const items = KEY_USAGES.filter((k) => GROUPS.includes(k.group)).map((k) => ({
    value: String(k.usage),
    label: k.label,
  }))
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('settings.hotkey.edit')}
            title={t('settings.hotkey.edit')}
          />
        }
      >
        <Pencil />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <div className="text-sm font-medium">{t('settings.hotkey.edit')}</div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {MODS.map(([bit, label]) => {
            const on = (mods & bit) !== 0
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(makeHotkey(mods ^ bit, usage))}
                className={cn(
                  'rounded-md border py-1.5 font-mono text-xs font-medium transition-colors',
                  on ? 'bg-foreground text-background border-foreground' : 'hover:bg-muted',
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
        <div className="mt-3">
          <Select
            items={items}
            value={usage ? String(usage) : null}
            onValueChange={(v) => v !== null && onChange(makeHotkey(mods, Number(v)))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={t('settings.hotkey.key')} />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {GROUPS.map((g) => (
                <SelectGroup key={g}>
                  <SelectLabel>{t(`keys.groups.${g}`)}</SelectLabel>
                  {KEY_USAGES.filter((k) => k.group === g).map((k) => (
                    <SelectItem key={k.usage} value={String(k.usage)}>
                      {k.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
          {t('settings.hotkey.manualHint')}
        </p>
      </PopoverContent>
    </Popover>
  )
}
