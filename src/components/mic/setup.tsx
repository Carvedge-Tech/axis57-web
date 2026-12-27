import { Bluetooth, Download, Usb } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { buttonVariants } from '@/components/ui/button'

const systems = {
  Windows: {
    version: '0.1.2',
    arch: 'x64 · ZIP',
    file: 'axis57-mic-windows-v0.1.2.zip',
    driver: 'VB-CABLE',
    url: 'https://vb-audio.com/Cable/',
    start: 'Start.cmd',
    input: 'CABLE Output',
  },
  macOS: {
    version: '0.1.1',
    arch: 'Apple Silicon · ZIP',
    file: 'axis57-mic-macos.zip',
    driver: 'BlackHole 2ch',
    url: 'https://existential.audio/blackhole/',
    start: 'Start.command',
    input: 'BlackHole 2ch',
  },
  Linux: {
    version: '0.1.1',
    arch: 'amd64 · Ubuntu 24.04+ / Debian 13+ · PipeWire',
    file: 'axis57-mic_0.1.1_amd64.deb',
    input: 'axis57 Bluetooth',
  },
}
type Platform = keyof typeof systems
function detect(): Platform {
  const ua = navigator.userAgent
  return /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Windows'
}
export function MicSetup() {
  const { t } = useTranslation()
  const [os, choose] = useState<Platform>(detect)
  const app = systems[os]
  const base = `https://github.com/Carvedge-Tech/axis57-web/releases/download/mic-v${app.version}/`
  return (
    <section
      className="bg-card ring-foreground/10 mt-5 rounded-2xl p-5 ring-1 md:p-6 text-sm leading-relaxed"
      data-testid="mic-setup"
    >
      <div className="flex items-start gap-3 border-b pb-5">
        <Usb className="mt-1 size-4 shrink-0" />
        <div>
          <h2 className="font-semibold">USB · 2.4G</h2>
          <p className="text-muted-foreground">{t('setup.receiver')}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Bluetooth className="size-4" />
          Bluetooth · axis57-mic <span className="text-muted-foreground text-xs">v{app.version} Beta</span>
        </h2>
        <div className="bg-muted flex rounded-xl p-1">
          {(Object.keys(systems) as Platform[]).map((s) => (
            <button
              type="button"
              key={s}
              aria-pressed={os === s}
              onClick={() => choose(s)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium aria-pressed:bg-background aria-pressed:shadow-sm"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a className={buttonVariants({ size: 'lg' })} href={base + app.file}>
          <Download />
          {t('setup.download')} · {os}
        </a>
        <span className="text-muted-foreground text-xs">{app.arch}</span>
        <a href={base + 'SHA256SUMS'} className="text-xs underline underline-offset-4">
          SHA-256
        </a>
      </div>
      <ol className="my-4 list-decimal space-y-2 pl-5 marker:text-muted-foreground">
        <li>{t('setup.pair')}</li>
        {os === 'Windows' && <li>{t('setup.winUpdate')}</li>}
        {'driver' in app ? (
          <>
            <li>
              <a
                href={app.url}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline underline-offset-4"
              >
                {app.driver} ↗
              </a>{' '}
              · {t('setup.driver')}
            </li>
            <li>{t('setup.run', { script: app.start })}</li>
            {os === 'Windows' && <li>{t('setup.winReady')}</li>}
          </>
        ) : (
          <li>
            {t('setup.linux')}
            <pre className="bg-muted mt-2 rounded-lg p-3 whitespace-pre-wrap break-all text-xs">
              {'sudo apt install ./' + app.file + '\nsystemctl --user start axis57-mic'}
            </pre>
          </li>
        )}
        <li>
          <strong>{app.input}</strong> · {t('setup.test')}
        </li>
      </ol>
      {os === 'Windows' && (
        <details className="bg-muted mb-4 rounded-xl px-4 py-3">
          <summary className="cursor-pointer font-medium">
            {t('setup.winBusy')} · -2004287478 (0x8889000A)
          </summary>
          <p className="text-muted-foreground mt-2">{t('setup.winFix')}</p>
        </details>
      )}
      <p className="text-muted-foreground text-xs">{t('guide.mic.use')}</p>
    </section>
  )
}
