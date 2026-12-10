import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  Download,
  EllipsisVertical,
  Lock,
  MousePointerClick,
  Redo2,
  RotateCcw,
  Undo2,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { KeyboardView } from '@/components/keymap/keyboard-view'
import { KeyPicker } from '@/components/keymap/key-picker'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { KEY_BY_USAGE } from '@/keys/hid'
import { useKeyTester } from '@/keys/use-key-tester'
import { BindingType } from '@/protocol/constants'
import { KEYS, KEY_BY_POS } from '@/data/layout'
import { DeviceError } from '@/device/client'
import { dirtyCount, useKeymapEditor } from '@/keys/editor'
import { changes, exportKeymap, importKeymap } from '@/keys/keymap-model'
import { LAYER } from '@/keys/rules'
import type { Binding } from '@/protocol/codec'
import { cn } from '@/lib/utils'

const LAYERS = [
  { id: LAYER.BASE, key: 'base', dot: 'bg-foreground/60' },
  { id: LAYER.FN, key: 'fn', dot: 'bg-fn' },
  { id: LAYER.SYS, key: 'sys', dot: 'bg-sys' },
  { id: LAYER.ADJ, key: 'adj', dot: 'bg-gradient-to-r from-fn to-sys' },
] as const

export function KeymapPage() {
  const { t } = useTranslation()
  const [st, editor] = useKeymapEditor()
  const [layer, setLayer] = useState<number>(LAYER.BASE)
  const [selected, setSelected] = useState<number | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const store = useDeviceStore()
  const { demo } = useDeviceState()

  useEffect(() => {
    void editor.load()
  }, [editor])

  const dirty = dirtyCount(st)
  const changed = useMemo(() => {
    const s = new Set<number>()
    if (st.device && st.draft)
      for (const c of changes(st.device, st.draft)) if (c.layer === layer) s.add(c.pos)
    return s
  }, [st.device, st.draft, layer])
  const layerDirty = useMemo(() => {
    const s = new Set<number>()
    if (st.device && st.draft) for (const c of changes(st.device, st.draft)) s.add(c.layer)
    return s
  }, [st.device, st.draft])

  const fail = useCallback(
    (e: unknown) => {
      const status = e instanceof DeviceError ? e.status : 'UNKNOWN'
      toast.error(t(`errors.${status}`, { defaultValue: t('errors.generic') }))
    },
    [t],
  )

  const tester = useKeyTester(fail)
  // while testing, show the layer the keyboard is on
  const shownLayer = tester.on && tester.layers > 1 ? 31 - Math.clz32(tester.layers) : layer

  // demo: the computer's keyboard plays the axis57 (base layer positions)
  useEffect(() => {
    if (!tester.on || !demo || !st.device) return
    const base = st.device[0]
    const posOf = (code: string) => {
      const usage = [...KEY_BY_USAGE.values()].find((k) => k.code === code)?.usage
      return usage === undefined
        ? -1
        : base.findIndex((b) => b.type === BindingType.KEY && b.p1 === 0 && b.p2 === usage)
    }
    const on = (down: boolean) => (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return
      const p = posOf(e.code)
      if (p >= 0) store.mock?.pressKey(p, down)
    }
    const d = on(true)
    const u = on(false)
    window.addEventListener('keydown', d)
    window.addEventListener('keyup', u)
    return () => {
      window.removeEventListener('keydown', d)
      window.removeEventListener('keyup', u)
    }
  }, [tester.on, demo, st.device, store])

  const save = useCallback(async () => {
    try {
      await editor.save()
      toast.success(t('keymap.saved'))
    } catch (e) {
      const r = editor.getSnapshot().rejected
      if (r) {
        setLayer(r.layer)
        setSelected(r.pos)
        toast.error(t(r.reason === 'LOCKED' ? 'errors.LOCKED' : 'keymap.rejected'))
      } else fail(e)
    }
  }, [editor, fail, t])

  // Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.tagName === 'INPUT') return
      const k = e.key.toLowerCase()
      if (k === 'z') {
        e.preventDefault()
        if (e.shiftKey) editor.redoEdit()
        else editor.undoEdit()
      } else if (k === 's' && dirty) {
        e.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, dirty, save])

  // leaving the page keeps the draft; closing the tab asks
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const onImport = async (f: File) => {
    if (!st.draft) return
    const r = importKeymap(await f.text(), st.draft)
    if (!r.ok) {
      toast.error(t(`keymap.import.${r.reason}`))
      return
    }
    editor.replace(r.keymap)
    toast.success(t('keymap.import.done', { count: r.applied }), {
      description: r.skipped ? t('keymap.import.skipped', { count: r.skipped }) : undefined,
    })
  }

  const onExport = () => {
    if (!st.draft) return
    const url = URL.createObjectURL(new Blob([exportKeymap(st.draft)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'axis57-keymap.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (st.status === 'error') {
    return (
      <div>
        <PageHeader title={t('keymap.title')} />
        <div className="bg-card ring-foreground/10 rounded-2xl p-8 text-center ring-1" role="alert">
          <p className="text-muted-foreground mb-4 text-sm">
            {t(`errors.${st.loadError?.status}`, { defaultValue: t('errors.generic') })}
          </p>
          <Button variant="outline" onClick={() => void editor.load(true)}>
            {t('common.retry')}
          </Button>
        </div>
      </div>
    )
  }

  const ready = st.status === 'ready' && st.draft && st.device
  const geom = selected !== null ? KEY_BY_POS.get(selected) : undefined

  return (
    <div data-testid="keymap-page" className="pb-24">
      <PageHeader
        title={t('keymap.title')}
        description={t('keymap.description')}
        actions={
          <>
            <label className="mr-2 flex cursor-pointer items-center gap-2 text-sm font-medium">
              <Switch
                checked={tester.on}
                onCheckedChange={(on) => void tester.setOn(on)}
                disabled={!ready}
                data-testid="key-tester"
              />
              {t('keymap.tester.toggle')}
            </label>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => editor.undoEdit()}
              disabled={!st.undo.length}
              aria-label={t('keymap.undo')}
              title={t('keymap.undo')}
              data-testid="undo"
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => editor.redoEdit()}
              disabled={!st.redo.length}
              aria-label={t('keymap.redo')}
              title={t('keymap.redo')}
            >
              <Redo2 />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={t('overview.more')}
                    data-testid="keymap-menu"
                  />
                }
              >
                <EllipsisVertical />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuItem onClick={() => fileRef.current?.click()} disabled={!ready}>
                  <Upload />
                  {t('keymap.importAction')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onExport} disabled={!ready} data-testid="export">
                  <Download />
                  {t('keymap.exportAction')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setConfirmReset(true)}
                  disabled={!ready}
                  data-testid="reset-keymap"
                >
                  <RotateCcw />
                  {t('keymap.resetAction')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              data-testid="import-file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void onImport(f)
              }}
            />
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label={t('keymap.layers')}>
        {LAYERS.map((l) => (
          <button
            key={l.id}
            role="tab"
            aria-selected={shownLayer === l.id}
            data-testid={`layer-${l.key}`}
            onClick={() => setLayer(l.id)}
            className={cn(
              'relative flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
              shownLayer === l.id
                ? 'border-foreground bg-foreground text-background'
                : 'hover:bg-muted text-muted-foreground',
              tester.on && tester.layers & (1 << l.id) && shownLayer !== l.id && 'border-fn text-foreground',
            )}
          >
            <span className={cn('size-2 rounded-full', l.dot)} />
            {t(`keymap.layer.${l.key}`)}
            {l.id === LAYER.ADJ && <Lock className="size-3 opacity-70" />}
            {layerDirty.has(l.id) && (
              <span className="bg-warn absolute -top-0.5 -right-0.5 size-2 rounded-full" />
            )}
          </button>
        ))}
      </div>
      {tester.on ? (
        <div
          className="bg-ok/10 border-ok/30 mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-2.5 text-sm"
          data-testid="tester-bar"
        >
          <Activity className="text-ok size-4" />
          <span className="font-medium">{t(demo ? 'keymap.tester.hintDemo' : 'keymap.tester.hint')}</span>
          <span className="flex-1" />
          <span className="text-muted-foreground tabular-nums" data-testid="tester-count">
            {t('keymap.tester.count', { seen: tester.seen.size, total: KEYS.length })}
          </span>
          <Button variant="ghost" size="sm" onClick={tester.resetSeen} disabled={!tester.seen.size}>
            {t('keymap.tester.reset')}
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground mb-5 text-sm">{t(`keymap.layerHint.${LAYERS[layer].key}`)}</p>
      )}

      <div className="bg-card ring-foreground/10 mb-6 rounded-2xl p-4 ring-1 md:p-6">
        {ready ? (
          <KeyboardView
            map={st.draft!}
            layer={shownLayer}
            selected={selected}
            pressed={tester.on ? tester.down : undefined}
            tested={tester.on ? tester.seen : undefined}
            onSelect={(p) => setSelected((s) => (s === p ? null : p))}
            changed={changed}
            rejected={st.rejected?.layer === shownLayer ? st.rejected.pos : null}
          />
        ) : (
          <Skeleton className="aspect-[2.6/1] w-full rounded-xl" />
        )}
      </div>

      {ready && geom ? (
        <KeyPicker
          geom={geom}
          layer={shownLayer}
          binding={st.draft![shownLayer][geom.pos]}
          original={st.device![shownLayer][geom.pos]}
          onChange={(b: Binding) => editor.edit(shownLayer, geom.pos, b)}
        />
      ) : (
        <div className="text-muted-foreground flex items-center justify-center gap-2 rounded-2xl border border-dashed py-10 text-sm">
          <MousePointerClick className="size-4" />
          {t('keymap.selectHint')}
        </div>
      )}

      <AnimatePresence>
        {dirty > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 md:pl-60"
            data-testid="unsaved-bar"
          >
            <div className="bg-foreground text-background flex items-center gap-3 rounded-full py-2 pr-2 pl-5 shadow-xl">
              <span className="text-sm font-medium">{t('keymap.unsaved', { count: dirty })}</span>
              <Button
                variant="ghost"
                size="sm"
                className="text-background hover:bg-background/15 hover:text-background rounded-full"
                onClick={() => editor.discard()}
                disabled={st.saving}
                data-testid="discard"
              >
                {t('keymap.discard')}
              </Button>
              <Button
                size="sm"
                className="bg-background text-foreground hover:bg-background/90 rounded-full px-4"
                onClick={() => void save()}
                disabled={st.saving}
                data-testid="save"
              >
                {st.saving ? t('keymap.saving') : t('keymap.save')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('keymap.resetTitle')}
        description={t('keymap.resetBody')}
        confirm={t('keymap.resetAction')}
        destructive
        onConfirm={() =>
          void editor
            .resetDefault()
            .then(() => toast.success(t('keymap.resetDone')))
            .catch(fail)
        }
      />
    </div>
  )
}
