import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  Download,
  EllipsisVertical,
  Lock,
  MousePointerClick,
  Redo2,
  RotateCcw,
  RefreshCw,
  Undo2,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DraftPending, readBackup, RestoreChanged } from '@/keys/backup'
import { recoveryFor, type Recovery } from '@/keys/recovery'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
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
import { Link, MacState } from '@/protocol/constants'
import { Segmented } from '@/components/segmented'
import { SystemLabel } from '@/components/system-label'
import { MacLayout } from '@/components/keymap/layout-context'
import { useDeviceStore, useDeviceState } from '@/device/context'
import { useSlots } from '@/device/use-slots'
import { useKeyTester } from '@/keys/use-key-tester'
import { useDemoKeys } from '@/keys/use-live-keys'
import { KEYS, KEY_BY_POS } from '@/data/layout'
import { DeviceError } from '@/device/client'
import { dirtyCount, StagedKeymap, useKeymapEditor } from '@/keys/editor'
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
  const store = useDeviceStore()
  const { status, info } = useDeviceState()
  const { state: slotState } = useSlots()
  const slotTypes = slotState.kind === 'ok' ? slotState.slots.slots.map((s) => s.type) : undefined
  const owner = info[1]?.device_id
  const online = status?.half[0].link === Link.UP
  const [supported, setSupported] = useState(false)
  const [mac, setMac] = useState(status?.mac === MacState.MAC)
  useEffect(() => {
    let live = true
    if (online)
      void store.device
        .request('GET_LOCKS', { layer: 128 })
        .then((r) => {
          if (live) setSupported(r.layer === 128)
        })
        .catch(() => {
          if (live) setSupported(false)
        })
    return () => {
      live = false
    }
  }, [store, owner, online])
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof StagedKeymap) {
        toast.error(t('keymap.staged'), { duration: 10000 })
        return
      }
      const status = e instanceof DeviceError ? e.status : 'UNKNOWN'
      toast.error(t(`errors.${status}`, { defaultValue: t('errors.generic') }))
    },
    [t],
  )
  const tester = useKeyTester(fail)
  const editingMac = supported && (tester.on ? status?.mac === MacState.MAC : mac)
  const [st, editor] = useKeymapEditor(editingMac)
  const [layer, setLayer] = useState<number>(LAYER.BASE)
  const [selected, setSelected] = useState<number | null>(null)
  const [confirmRead, setConfirmRead] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const backupFile = useRef<HTMLInputElement>(null)
  const [operation, setOperation] = useState<'read' | 'saving' | null>(null)
  const busy = operation !== null
  const [, refreshRecovery] = useState(0)
  const recovery = recoveryFor(store)
  const [restore, setRestore] = useState<{
    original: string
    action?: keyof Recovery
    plan: ReturnType<Awaited<ReturnType<typeof readBackup>>['plan']>
  } | null>(null)
  const restoreLabel = t(
    restore?.action === 'original'
      ? 'keymap.revert'
      : restore?.action === 'target'
        ? 'keymap.resume'
        : 'keymap.restore',
  )
  const fileRef = useRef<HTMLInputElement>(null)
  const { demo } = useDeviceState()

  useEffect(() => {
    if (st.status === 'idle') void editor.load()
  }, [editor, st.status])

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

  const readDevice = async () => {
    if (tester.on) return
    try {
      if (await editor.reread()) {
        setSelected(null)
        toast.success(t('keymap.readDone'))
      }
    } catch (e) {
      fail(e)
    }
  }
  // while testing, show the layer the keyboard is on
  const shownLayer = tester.on ? 31 - Math.clz32(tester.layers & 0xf || 1) : layer

  // demo: the computer's keyboard plays the AXIS-57
  useDemoKeys(tester.on)

  const save = useCallback(async () => {
    try {
      if (await editor.save()) toast.success(t('keymap.saved'))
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
      if (tester.on) {
        if ((e.ctrlKey || e.metaKey) && ['s', 'z'].includes(e.key.toLowerCase())) e.preventDefault()
        return
      }
      if (busy || restore) return
      if (editor.getSnapshot().status !== 'ready' || editor.getSnapshot().saving) return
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
  }, [editor, dirty, save, busy, restore, tester.on])

  // leaving the page keeps the draft; closing the tab asks
  useEffect(() => {
    if (!dirty && !busy) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty, busy])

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

  const download = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const onExport = () => {
    if (st.draft)
      download(editingMac ? 'axis57-mac-keymap.json' : 'axis57-keymap.json', exportKeymap(st.draft))
  }
  async function backup(file?: File, action?: keyof Recovery) {
    if (busy || tester.on) return
    setOperation('read')
    try {
      const b = await readBackup(store)
      if (action) {
        if (!recovery?.pending || recoveryFor(store)?.pending !== recovery.pending) throw new RestoreChanged()
        setRestore({ original: b.text, action, plan: b.plan(recovery.pending[action]) })
      } else if (!file) download('axis57-backup.json', b.text)
      else {
        try {
          if (file.size > 128 * 1024) throw Error('File too large')
          setRestore({ original: b.text, plan: b.plan(await file.text()) })
        } catch {
          toast.error(t('keymap.import.shape'))
        }
      }
    } catch (e) {
      if (e instanceof DraftPending) toast.error(t('keymap.pending'))
      else if (e instanceof RestoreChanged) toast.error(t('keymap.changed'))
      else fail(e)
    } finally {
      setOperation(null)
    }
  }
  async function applyBackup() {
    if (!restore || busy) return
    setOperation('saving')
    try {
      download('axis57-before-restore.json', restore.original)
      await restore.plan.apply()
      toast.success(t('keymap.verified'))
    } catch (error) {
      if (error instanceof DraftPending) toast.error(t('keymap.pending'))
      else if (error instanceof RestoreChanged) toast.error(t('keymap.changed'))
      else fail(error)
    } finally {
      setOperation(null)
      setRestore(null)
    }
  }

  if (st.status === 'error' && !busy) {
    return (
      <div>
        <PageHeader title={t('keymap.title')} />
        <div className="bg-card ring-foreground/10 rounded-2xl p-8 text-center ring-1" role="alert">
          <p className="text-muted-foreground mb-4 text-sm">
            {t(`errors.${st.loadError?.status}`, { defaultValue: t('errors.generic') })}
          </p>
          {tester.on && (
            <Button variant="ghost" onClick={() => void tester.setOn(false)}>
              {t('common.cancel')}
            </Button>
          )}
          <Button variant="outline" onClick={() => void editor.load()}>
            {t('common.retry')}
          </Button>
        </div>
      </div>
    )
  }

  if (st.conflict && !busy && !tester.on) {
    return (
      <div data-testid="keymap-page">
        <PageHeader title={t('keymap.title')} />
        <section className="bg-card ring-foreground/10 rounded-2xl p-6 ring-1">
          <p role="alert" className="text-sm">
            {t('keymap.conflict')}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => editor.resolveConflict(true)}>{t('keymap.restoreDraft')}</Button>
            <Button variant="outline" onClick={() => editor.resolveConflict(false)}>
              {t('keymap.discard')}
            </Button>
          </div>
        </section>
      </div>
    )
  }

  const ready = st.status === 'ready' && st.draft && st.device
  const geom = selected !== null ? KEY_BY_POS.get(selected) : undefined

  return (
    <MacLayout.Provider value={editingMac}>
      <div data-testid="keymap-page" className="pb-24">
        <PageHeader
          title={t('keymap.title')}
          description={t('keymap.description')}
          actions={
            <>
              {supported && (
                <Segmented
                  label={t('keymap.title')}
                  testId="layout-system"
                  value={editingMac ? 1 : 0}
                  disabled={!ready || st.saving || tester.on}
                  onChange={(v) => {
                    setSelected(null)
                    setMac(v === 1)
                  }}
                  options={[
                    { value: 0, label: <SystemLabel mac={false} /> },
                    { value: 1, label: <SystemLabel mac /> },
                  ]}
                />
              )}
              <label className="flex cursor-pointer items-center gap-1 text-sm font-medium whitespace-nowrap sm:mr-2 sm:gap-2">
                <Switch
                  checked={tester.on}
                  onCheckedChange={(on) => void tester.setOn(on)}
                  disabled={!tester.on && (!ready || st.saving || busy)}
                  data-testid="key-tester"
                />
                {t('keymap.tester.toggle')}
              </label>
              <div className="flex items-center gap-1 sm:gap-2">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => editor.undoEdit()}
                  disabled={!ready || tester.on || !st.undo.length}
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
                  disabled={!ready || tester.on || !st.redo.length}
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
                        disabled={tester.on || busy || st.saving}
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
                    {supported && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          data-testid="backup"
                          disabled={!ready || st.saving || tester.on || busy}
                          onClick={() => void backup()}
                        >
                          <Download />
                          {t('keymap.backup')}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          data-testid="restore"
                          disabled={!ready || st.saving || tester.on || busy || !!recovery?.pending}
                          onClick={() => backupFile.current?.click()}
                        >
                          <Upload />
                          {t('keymap.restore')}
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => setConfirmReset(true)}
                      disabled={!ready || st.saving}
                      data-testid="reset-keymap"
                    >
                      <RotateCcw />
                      {t('keymap.resetAction')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <input
                ref={backupFile}
                type="file"
                accept=".json,application/json"
                hidden
                data-testid="restore-file"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void backup(f)
                }}
              />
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

        {recovery?.pending && !busy && (
          <section className="bg-card ring-foreground/10 mb-4 rounded-2xl p-4 ring-1" data-testid="recovery">
            <p role="alert" className="mb-3 text-sm">
              {t('keymap.partial')}
            </p>
            <div className="flex flex-wrap gap-2">
              {(['target', 'original'] as const).map((action) => (
                <Button
                  key={action}
                  variant={action === 'target' ? 'default' : 'outline'}
                  size="sm"
                  disabled={!online || !ready || tester.on || st.saving}
                  data-testid={'recover-' + action}
                  onClick={() => void backup(undefined, action)}
                >
                  {t(action === 'target' ? 'keymap.resume' : 'keymap.revert')}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => download('axis57-before-restore.json', recovery.pending!.original)}
              >
                <Download />
                {t('keymap.downloadOriginal')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  recovery.save(null)
                  refreshRecovery((n) => n + 1)
                }}
              >
                {t('keymap.keepCurrent')}
              </Button>
            </div>
          </section>
        )}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1 sm:gap-2"
            role="tablist"
            aria-label={t('keymap.layers')}
          >
            {LAYERS.map((l) => (
              <button
                key={l.id}
                role="tab"
                aria-selected={shownLayer === l.id}
                data-testid={`layer-${l.key}`}
                disabled={tester.on}
                onClick={() => setLayer(l.id)}
                className={cn(
                  'relative flex items-center gap-1.5 rounded-md border px-2 py-1.5 sm:gap-2 sm:px-3 text-[13px] font-medium transition-colors',
                  shownLayer === l.id
                    ? 'border-sys/30 bg-sys/10 text-sys'
                    : 'hover:bg-muted text-muted-foreground',
                  tester.on &&
                    tester.layers & (1 << l.id) &&
                    shownLayer !== l.id &&
                    'border-fn text-foreground',
                )}
              >
                <span className={cn('size-2 rounded-full', l.dot)} />
                {t(`keymap.layer.${l.key}`)}
                {l.id === LAYER.ADJ && <Lock className="size-3 opacity-70" />}
                {!tester.on && layerDirty.has(l.id) && (
                  <span className="bg-warn absolute -top-0.5 -right-0.5 size-2 rounded-full" />
                )}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            data-testid="read-keymap"
            disabled={!ready || tester.on || st.saving}
            onClick={() => (dirty ? setConfirmRead(true) : void readDevice())}
          >
            <RefreshCw className="size-4" />
            {t('keymap.read')}
          </Button>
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
              slotTypes={slotTypes}
              map={tester.on ? st.device! : st.draft!}
              layer={shownLayer}
              selected={tester.on ? null : selected}
              pressed={tester.on ? tester.down : undefined}
              tested={tester.on ? tester.seen : undefined}
              onSelect={tester.on ? undefined : (p) => setSelected((s) => (s === p ? null : p))}
              changed={tester.on ? undefined : changed}
              rejected={!tester.on && st.rejected?.layer === shownLayer ? st.rejected.pos : null}
            />
          ) : (
            <Skeleton className="aspect-[2.6/1] w-full rounded-xl" />
          )}
        </div>

        {tester.on ? null : ready && geom ? (
          <KeyPicker
            slotTypes={slotTypes}
            geom={geom}
            layer={shownLayer}
            binding={st.draft![shownLayer][geom.pos]}
            original={st.device![shownLayer][geom.pos]}
            onChange={(b: Binding) => editor.edit(shownLayer, geom.pos, b)}
          />
        ) : (
          <div className="text-muted-foreground flex items-center justify-center gap-2 rounded-2xl border border-dashed py-6 text-sm">
            <MousePointerClick className="size-4" />
            {t('keymap.selectHint')}
          </div>
        )}

        <AnimatePresence>
          {ready && !tester.on && dirty > 0 && (
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="fixed left-[var(--sidebar-width)] right-0 bottom-5 z-30 flex justify-center px-4"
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

        <Dialog open={busy}>
          <DialogContent showCloseButton={false} aria-describedby={undefined}>
            <DialogTitle>{operation === 'saving' ? t('keymap.saving') : t('keymap.read')} …</DialogTitle>
          </DialogContent>
        </Dialog>
        <ConfirmDialog
          open={!!restore && !busy}
          onOpenChange={(open) => {
            if (!open) setRestore(null)
          }}
          title={restoreLabel}
          description={restore ? t('keymap.restoreBody', restore.plan.counts) : ''}
          confirm={restoreLabel}
          destructive
          onConfirm={() => void applyBackup()}
        />
        <ConfirmDialog
          open={confirmRead}
          onOpenChange={setConfirmRead}
          title={t('keymap.read')}
          description={t('keymap.readBody', { system: editingMac ? 'Mac' : 'PC' })}
          confirm={t('keymap.read')}
          destructive
          onConfirm={() => void readDevice()}
        />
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
    </MacLayout.Provider>
  )
}
