import { Bluetooth, Download, Usb } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { buttonVariants } from '@/components/ui/button'

import releases from '@/data/assistant.json'
const systems = {
  Windows: {
    arch: 'Windows x64 · WebView2 · EXE',
    ...releases['windows-x64'],
    driver: 'VB-CABLE',
    url: 'https://vb-audio.com/Cable/',
    input: 'axis57 Bluetooth',
  },
  macOS: {
    arch: 'macOS 13+ · Intel / Apple Silicon · PKG',
    ...releases['macos-universal'],
    driver: 'BlackHole 2ch',
    url: 'https://existential.audio/blackhole/',
    input: 'axis57 Bluetooth',
  },
  Linux: {
    arch: 'DEB · amd64 · Ubuntu 24.04+ / Debian 13+ · PipeWire',
    ...releases['linux-amd64'],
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
  const { version } = app
  const releasesUrl = 'https://github.com/Carvedge-Tech/axis57-web/releases'
  const base = `${releasesUrl}/download/mic-v${version}/`
  return (
    <section
      className="bg-card ring-foreground/10 mt-5 rounded-2xl p-5 ring-1 md:p-6 text-sm leading-relaxed"
      data-testid="mic-setup"
    >
      <div className="flex items-start gap-3 border-b pb-5">
        <Usb className="mt-1 size-4 shrink-0" />
        <div>
          <h2 className="font-semibold">USB · 2.4G</h2>
          <p className="text-muted-foreground">{t('setup.wired')}</p>
          <p className="text-muted-foreground mt-1">{t('setup.receiver')}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex flex-wrap items-center gap-2 font-semibold">
          <Bluetooth className="size-4" />
          AXIS-57 Assistant
          <span className="text-muted-foreground text-xs">v{version}</span>
          {os !== 'Linux' && (
            <span className="bg-muted text-muted-foreground rounded-md px-2 py-0.5 text-xs">
              {t('setup.preview')}
            </span>
          )}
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
        <a
          className="text-xs underline underline-offset-4"
          href={`${releasesUrl}/tag/mic-v${version}`}
          target="_blank"
          rel="noreferrer"
        >
          {t('setup.releaseNotes')} ↗
        </a>
      </div>
      <ol className="my-4 list-decimal space-y-2 pl-5 marker:text-muted-foreground">
        {os !== 'Linux' && <li>{t('setup.compatible')}</li>}
        <li>{t('setup.pair')}</li>
        {'driver' in app ? (
          <>
            <li>
              {os === 'Windows' ? t('setup.winInstall') : t('setup.macInstall')}{' '}
              <a
                href={app.url}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline underline-offset-4"
              >
                {app.driver} ↗
              </a>
            </li>
            <li>{os === 'Windows' ? t('setup.winStart') : t('setup.macStart')}</li>
            <li>{t('setup.name', { device: os === 'Windows' ? 'CABLE Output' : 'BlackHole 2ch' })}</li>
          </>
        ) : (
          <>
            <li>
              {t('setup.linux')}
              <pre className="bg-muted mt-2 rounded-lg p-3 whitespace-pre-wrap break-all text-xs">
                {'sudo apt install ./' + app.file + '\nsystemctl --user daemon-reload\naxis57-mic-tray'}
              </pre>
            </li>
            <li>{t('setup.linuxVoice')}</li>
          </>
        )}
        <li>
          <strong>{app.input}</strong> · {t('setup.test')}
        </li>
      </ol>
      <p className="text-muted-foreground mb-4 text-sm">{t('setup.health')}</p>
      <p className="text-muted-foreground mb-4 text-sm">{t('setup.usage', { version })}</p>
      <p className="text-muted-foreground mb-4 text-sm">{t('setup.layers')}</p>
      {os !== 'Linux' && (
        <p className="bg-muted mb-4 rounded-xl px-4 py-3" data-testid="voice-guide">
          {t('setup.voiceKey')}
        </p>
      )}
      {os !== 'Linux' && <p className="text-muted-foreground mb-4 text-xs">{t('setup.beta')}</p>}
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
