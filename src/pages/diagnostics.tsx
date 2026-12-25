import { Activity, Download, RefreshCw, Radio, Timer, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/segmented'
import { DeviceError } from '@/device/client'
import { useDeviceStore, useDeviceState } from '@/device/context'
import { snapshot, type Snapshot } from '@/device/diagnostics'
import { Link, Channel, Target } from '@/protocol/constants'

function exportReport(data: Snapshot) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = 'axis57-' + data.capturedAt.replaceAll(':', '-') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Readings({
  icon: Icon,
  title,
  rows,
}: {
  icon: LucideIcon
  title: string
  rows: [string, number | string][]
}) {
  return (
    <section className="bg-card ring-foreground/10 rounded-2xl p-5 ring-1">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="text-muted-foreground size-4" />
        {title}
      </h2>
      <dl className="mt-3 divide-y text-sm">
        {rows.map(([label, value]) => (
          <div className="flex justify-between gap-4 py-2.5" key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="max-w-[55%] text-right font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function DiagnosticsPage() {
  const { t } = useTranslation()
  const store = useDeviceStore()
  const state = useDeviceState()
  const owner = state.info[Target.LEFT]?.device_id
  const online = state.status?.half[0].link === Link.UP
  const [report, setReport] = useState<Snapshot | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const seq = useRef(0)
  const invalidate = useCallback(() => {
    seq.current++
  }, [])
  const refresh = useCallback(
    async (policy?: number) => {
      const id = ++seq.current
      setBusy(true)
      setError('')
      try {
        if (!online) throw new DeviceError('GET_DIAGNOSTICS', 'OFFLINE')
        if (policy !== undefined) {
          const client = store.device
          await client.request('SET_RADIO_POLICY', { policy })
          await store.confirmSave(client)
          if (id !== seq.current) return
        }
        const next = await snapshot(store)
        if (id === seq.current) setReport(next)
      } catch (e) {
        if (id === seq.current) setError(e instanceof DeviceError ? e.status : 'generic')
      } finally {
        if (id === seq.current) setBusy(false)
      }
    },
    [store, online],
  )
  useEffect(() => {
    const id = ++seq.current
    void Promise.resolve().then(() => {
      if (id === seq.current) {
        setReport(null)
        void refresh()
      }
    })
    return invalidate
  }, [refresh, owner, invalidate])
  const r = report
  const causes = ['pin', 'software', 'brownout', 'power', 'watchdog', null, null, 'wake', 'lockup']
  const reset = r
    ? causes.flatMap((key, i) => (key && r.resetCause & (1 << i) ? [t('diag.' + key)] : [])).join(' / ')
    : ''
  const db = (v: number | null) => (v === null ? '—' : v + ' dBm')
  const channel =
    !r || r.channel === null
      ? '—'
      : r.channel === Channel.WIRED
        ? t('overview.channelName.wired')
        : r.channel === Channel.DONGLE
          ? t('overview.channelName.dongle')
          : r.slot !== null && r.slot < 10
            ? t('overview.channelName.bt', { n: r.slot + 1 })
            : '—'
  return (
    <div data-testid="diagnostics-page">
      <PageHeader
        title={t('nav.diagnostics')}
        description={t('diag.hint')}
        actions={
          <>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void refresh()}>
              <RefreshCw className={busy ? 'animate-spin' : ''} />
              {t('common.refresh')}
            </Button>
            <Button
              size="sm"
              data-testid="export-report"
              disabled={!r || busy}
              onClick={() => r && exportReport(r)}
            >
              <Download />
              {t('diag.export')}
            </Button>
          </>
        }
      />
      {error && (
        <p role="alert" className="text-destructive mb-5 text-sm">
          {t('errors.' + error, { defaultValue: t('errors.generic') })}
        </p>
      )}
      {r && (
        <>
          <section className="bg-card ring-foreground/10 mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 ring-1">
            <div>
              <h2 className="text-sm font-semibold">{t('diag.policy')}</h2>
              <p className="text-muted-foreground mt-1 text-xs">
                {new Date(r.capturedAt).toLocaleString()} · {channel} · {r.firmware.left || '—'}
              </p>
            </div>
            <Segmented
              disabled={busy || !!error}
              value={r.policy}
              testId="radio-policy"
              label={t('diag.policy')}
              onChange={(p) => void refresh(p)}
              className="grid max-w-full grid-cols-3 [&_button]:break-words [&_button]:px-2"
              options={['balanced', 'fast', 'eco'].map((k, value) => ({ value, label: t('diag.' + k) }))}
            />
          </section>
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Readings
              icon={Timer}
              title={t('diag.input')}
              rows={[
                [t('diag.wait'), r.maxWaitMs + ' ms'],
                [t('diag.submit'), r.maxSubmitMs + ' ms'],
                [t('diag.failed'), r.failedReports],
                [t('diag.overflow') + ' · ' + t('overview.target.1'), r.localOverflows],
                [t('diag.overflow') + ' · ' + t('overview.target.2'), r.remoteOverflows],
                [t('diag.overflow') + ' · HID', r.hidOverflows],
                [t('diag.sync'), r.syncFailures],
              ]}
            />
            <Readings
              icon={Radio}
              title={t('diag.wireless')}
              rows={[
                [t('overview.via'), r.via === null ? '—' : t('overview.viaName.' + r.via)],
                [t('diag.links'), r.links],
                [t('diag.interval'), r.intervalUs === null ? '—' : r.intervalUs / 1000 + ' ms'],
                [t('diag.latency'), r.latency ?? '—'],
                [t('overview.host'), db(r.hostRssi)],
                [t('overview.target.2'), db(r.rightRssi)],
                [t('overview.target.0'), db(r.dongleRssi)],
              ]}
            />
            <Readings
              icon={Activity}
              title={t('nav.overview')}
              rows={[
                [t('diag.uptime'), r.uptimeSeconds + ' s'],
                [
                  t('diag.reset'),
                  reset || (r.resetCause ? '0x' + r.resetCause.toString(16).toUpperCase() : '—'),
                ],
                [t('diag.faults'), r.faults],
                [t('diag.watchdog'), t(r.watchdog ? 'common.on' : 'common.off')],
                ['VDDH', r.supplyMv ? r.supplyMv + ' mV' : '—'],
                [t('overview.target.1'), r.batteryPct[0] === null ? '—' : r.batteryPct[0] + '%'],
                [t('overview.target.2'), r.batteryPct[1] === null ? '—' : r.batteryPct[1] + '%'],
              ]}
            />
          </div>
        </>
      )}
    </div>
  )
}
