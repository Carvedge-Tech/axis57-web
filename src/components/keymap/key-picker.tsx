import { Ban, Circle, Keyboard, Layers, Lock, Radio, Search } from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { KeyGeom } from '@/data/layout'
import type { Binding } from '@/protocol/codec'
import { BindingType as T, SLOTS_MAX } from '@/protocol/constants'
import { CONSUMER_USAGES, KEY_BY_CODE, KEY_USAGES, Mod, type KeyGroup } from '@/keys/hid'
import { capLabel, sameBinding, slotLabel } from '@/keys/labels'
import { Action } from '@/keys/default-keymap'
import { LAYER, lockReason } from '@/keys/rules'
import { cn } from '@/lib/utils'
import { useContext } from 'react'
import { MacLayout } from './layout-context'
import { CapContent, KeySymbol } from './keycap'
import { EASE } from '@/lib/motion'

type Tab =
  | 'basic'
  | 'symbols'
  | 'function'
  | 'navigation'
  | 'numpad'
  | 'modifiers'
  | 'media'
  | 'international'
  | 'special'
const TABS: Tab[] = [
  'basic',
  'symbols',
  'function',
  'navigation',
  'numpad',
  'modifiers',
  'media',
  'international',
  'special',
]
const GROUPS: Record<Tab, KeyGroup[]> = {
  basic: ['letters', 'digits', 'basic'],
  symbols: ['symbols'],
  function: ['function'],
  navigation: ['navigation'],
  numpad: ['numpad'],
  modifiers: ['modifiers'],
  media: [],
  international: ['international', 'system'],
  special: [],
}

const MODS: [number, string][] = [
  [Mod.LCTL, 'Ctrl'],
  [Mod.LSFT, 'Shift'],
  [Mod.LALT, 'Alt'],
  [Mod.LGUI, 'GUI'],
  [Mod.RALT, 'AltGr'],
]

interface Option {
  id: string
  binding: Binding
  label: string
  name: string
}

export function KeyPicker({
  geom,
  slotTypes,
  layer,
  binding,
  original,
  onChange,
}: {
  geom: KeyGeom
  slotTypes?: number[]
  layer: number
  binding: Binding
  original: Binding
  onChange: (b: Binding) => void
}) {
  const mac = useContext(MacLayout)
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>('basic')
  const [query, setQuery] = useState('')
  const [capture, setCapture] = useState(false)
  const reason = lockReason(layer, geom.pos)
  const mods = binding.type === T.KEY ? binding.p1 : 0

  const options = useMemo((): Option[] => {
    const keyOpt = (k: (typeof KEY_USAGES)[number]): Option => ({
      id: `k${k.usage}`,
      binding: { type: T.KEY, p1: mods, p2: k.usage },
      label: k.label,
      name: k.name,
    })
    const media = CONSUMER_USAGES.map((c): Option => ({
      id: `c${c.usage}`,
      binding: { type: T.CONSUMER, p1: 0, p2: c.usage },
      label: c.label,
      name: c.name,
    }))
    const q = query.trim().toLowerCase()
    if (q) {
      return [...KEY_USAGES.map(keyOpt), ...media].filter(
        (o) => o.label.toLowerCase().includes(q) || o.name.toLowerCase().includes(q),
      )
    }
    if (tab === 'media') return media
    if (tab === 'special') return []
    return KEY_USAGES.filter((k) => GROUPS[tab].includes(k.group)).map(keyOpt)
  }, [tab, query, mods])

  // capture a key from the computer's keyboard
  const held = useRef(new Set<string>())
  useEffect(() => {
    if (!capture) return
    held.current.clear()
    const down = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const k = KEY_BY_CODE.get(e.code)
      if (!k) return
      setCapture(false)
      onChange({ type: T.KEY, p1: 0, p2: k.usage })
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [capture, onChange])

  const where = t('keymap.keyName', {
    half: t(geom.hand === 'L' ? 'keymap.left' : 'keymap.right'),
    row: geom.row + 1,
    col: geom.col + 1,
  })
  const cur = capLabel(binding, slotTypes)
  const curName =
    cur.kind === 'key' || cur.kind === 'consumer'
      ? cur.name
      : cur.kind === 'action'
        ? cur.text
        : t(`keymap.kind.${cur.kind}`, { layer: cur.kind === 'layer' ? cur.layer : 0 })

  return (
    <motion.div
      key={`${layer}-${geom.pos}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE }}
      className="bg-card ring-foreground/10 rounded-2xl ring-1"
      data-testid="key-picker"
    >
      <div className="flex items-center gap-4 border-b px-5 py-4">
        <div className="bg-secondary border-foreground/10 flex size-14 shrink-0 items-center justify-center rounded-xl border text-[15px] shadow-[0_2px_0_0] shadow-foreground/10">
          <CapContent label={cur} base={layer === LAYER.BASE} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-muted-foreground text-xs">{where}</div>
          <div className="truncate font-medium" data-testid="picker-current">
            {curName}
          </div>
        </div>
        {!sameBinding(binding, original) && (
          <Button variant="ghost" size="sm" onClick={() => onChange(original)} data-testid="picker-revert">
            {t('keymap.revertKey')}
          </Button>
        )}
      </div>

      {reason !== 'none' ? (
        <div
          className="text-muted-foreground flex items-start gap-3 px-5 py-6 text-sm"
          data-testid="picker-locked"
        >
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p className="leading-relaxed">{t(`keymap.locked.${reason}`)}</p>
        </div>
      ) : (
        <div className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground mr-1 text-xs font-medium">{t('keymap.withMods')}</span>
            {MODS.map(([bit, l]) => {
              const on = (mods & bit) !== 0
              return (
                <button
                  key={l}
                  type="button"
                  aria-pressed={on}
                  disabled={binding.type !== T.KEY}
                  data-testid={`mod-${l}`}
                  onClick={() => onChange({ type: T.KEY, p1: mods ^ bit, p2: binding.p2 })}
                  className={cn(
                    'rounded-md border px-2.5 py-1 font-mono text-xs font-medium transition-colors disabled:opacity-40',
                    on ? 'bg-foreground text-background border-foreground' : 'hover:bg-muted',
                  )}
                >
                  <KeySymbol text={l} mac={mac} />
                </button>
              )
            })}
            <div className="flex-1" />
            <Button variant="outline" size="sm" onClick={() => setCapture((c) => !c)} data-testid="capture">
              {capture ? (
                <>
                  <Circle className="text-destructive size-2.5 animate-pulse fill-current" />
                  {t('keymap.capturing')}
                </>
              ) : (
                <>
                  <Keyboard />
                  {t('keymap.capture')}
                </>
              )}
            </Button>
          </div>

          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('keymap.search')}
              className="pl-8"
              data-testid="picker-search"
            />
          </div>

          {!query && (
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
              {TABS.map((x) => (
                <button
                  key={x}
                  role="tab"
                  aria-selected={tab === x}
                  onClick={() => setTab(x)}
                  data-testid={`tab-${x}`}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                    tab === x ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted',
                  )}
                >
                  {t(`keymap.tabs.${x}`)}
                </button>
              ))}
            </div>
          )}

          {tab === 'special' && !query ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <SpecialOption
                icon={<Layers className="size-4" />}
                title={t('keymap.special.trans')}
                description={t('keymap.special.transHint')}
                disabled={layer === LAYER.BASE}
                active={binding.type === T.TRANS}
                onClick={() => onChange({ type: T.TRANS, p1: 0, p2: 0 })}
                testId="special-trans"
              />
              <SpecialOption
                icon={<Ban className="size-4" />}
                title={t('keymap.special.none')}
                description={t('keymap.special.noneHint')}
                active={binding.type === T.NONE}
                onClick={() => onChange({ type: T.NONE, p1: 0, p2: 0 })}
                testId="special-none"
              />
              <div className="sm:col-span-2" data-testid="special-slots">
                <div className="mb-1 flex items-center gap-2 text-sm font-medium">
                  <Radio className="text-muted-foreground size-4" />
                  {t('keymap.special.slots')}
                </div>
                <p className="text-muted-foreground mb-2 text-xs leading-relaxed">
                  {t('keymap.special.slotsHint')}
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: SLOTS_MAX }, (_, n) => {
                    const b = { type: T.HOLD_ACT, p1: Action.SLOT, p2: n }
                    const on = sameBinding(b, binding)
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={on}
                        aria-label={t('keymap.special.slot', { n: n + 1 })}
                        title={t('keymap.special.slot', { n: n + 1 })}
                        data-testid={`special-slot-${n + 1}`}
                        onClick={() => onChange(b)}
                        className={cn(
                          'bg-background hover:border-foreground/30 flex h-9 items-center justify-center rounded-lg border text-xs font-medium transition-colors',
                          on && 'border-foreground bg-foreground text-background',
                        )}
                      >
                        {slotLabel(n, slotTypes).text}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid max-h-64 grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5 overflow-y-auto pr-1">
              {options.map((o) => {
                const on = sameBinding(o.binding, binding)
                return (
                  <button
                    key={o.id}
                    type="button"
                    title={o.name}
                    aria-label={o.name}
                    aria-pressed={on}
                    data-testid={`opt-${o.id}`}
                    onClick={() => onChange(o.binding)}
                    className={cn(
                      'bg-background hover:border-foreground/30 flex h-11 items-center justify-center rounded-lg border px-1 text-xs font-medium shadow-[0_1px_0_0] shadow-foreground/5 transition-colors',
                      on && 'border-foreground bg-foreground text-background',
                    )}
                  >
                    <span className="truncate">
                      <KeySymbol
                        text={o.label}
                        mac={mac}
                        stacked
                        pair={!mods}
                        shiftOnly={mods === Mod.LSFT || mods === Mod.RSFT}
                      />
                    </span>
                  </button>
                )
              })}
              {options.length === 0 && (
                <p className="text-muted-foreground col-span-full py-6 text-center text-sm">
                  {t('keymap.noResults')}
                </p>
              )}
            </div>
          )}
          <p className="text-muted-foreground text-xs leading-relaxed">{t('keymap.layoutHint')}</p>
        </div>
      )}
    </motion.div>
  )
}

function SpecialOption({
  icon,
  title,
  description,
  active,
  disabled,
  onClick,
  testId,
}: {
  icon: React.ReactNode
  title: string
  description: string
  active: boolean
  disabled?: boolean
  onClick: () => void
  testId: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      data-testid={testId}
      className={cn(
        'hover:border-foreground/30 flex items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:pointer-events-none disabled:opacity-40',
        active && 'border-foreground bg-muted/50',
      )}
    >
      <span className="text-muted-foreground mt-0.5">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs leading-relaxed">{description}</span>
      </span>
    </button>
  )
}
