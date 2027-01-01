import { Cable, ChevronDown, CircleHelp, Keyboard, Lightbulb, Mic, Power, Radio } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/page-header'

/** guide.* sections, in page order. */
const SECTIONS = [
  { id: 'channels', icon: Radio },
  { id: 'connect', icon: Cable },
  { id: 'mic', icon: Mic },
  { id: 'lights', icon: Lightbulb },
  { id: 'keys', icon: Keyboard },
  { id: 'power', icon: Power },
  { id: 'faq', icon: CircleHelp },
] as const

const LIGHTS = [
  'boot',
  'pairing',
  'searching',
  'connected',
  'mic',
  'hold',
  'low',
  'charging',
  'sleep',
  'waking',
]
const KEYS = ['usb', 'bt', 'dongle', 'clear', 'mac', 'boot']
const FAQ = [1, 2, 3, 4, 5, 6, 7, 8]
const HOTKEYS = [
  { press: 'base', sends: 'Ctrl+Alt+F16', use: 'useBase' },
  { press: 'fn', sends: 'Ctrl+Alt+F17', use: 'useFn' },
  { press: 'sys', sends: 'Ctrl+Alt+F18', use: 'useSys' },
]

function Section({ id, icon: Icon, children }: { id: string; icon: typeof Radio; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <section
      id={`guide-${id}`}
      className="bg-card ring-foreground/10 scroll-mt-20 rounded-2xl p-5 ring-1 md:p-6"
      data-testid={`guide-${id}`}
    >
      <h2 className="font-heading mb-4 flex items-center gap-2 text-base font-semibold">
        <Icon className="text-muted-foreground size-4" />
        {t(`guide.${id}.title`)}
      </h2>
      <div className="text-muted-foreground space-y-3 text-sm leading-relaxed">{children}</div>
    </section>
  )
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b">
            {head.map((h) => (
              <th key={h} className="text-foreground py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-border/70 divide-y">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td
                  key={j}
                  className={j === 0 ? 'text-foreground py-2 pr-4 align-top' : 'py-2 pr-4 align-top'}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-foreground mb-1 font-medium">{title}</h3>
      <p>{children}</p>
    </div>
  )
}

/** How to use the keyboard: channels, connecting, microphone, lights, keys, FAQ. No device needed. */
export function GuidePage() {
  const { t } = useTranslation()
  const g = (k: string) => t(`guide.${k}`)
  return (
    <div data-testid="guide-page">
      <PageHeader title={g('title')} description={g('description')} />
      <nav className="mb-6 flex flex-wrap gap-2" aria-label={g('title')}>
        {SECTIONS.map(({ id, icon: Icon }) => (
          <a
            key={id}
            href={`#guide-${id}`}
            onClick={(e) => {
              // hash routing: scroll instead of changing the route
              e.preventDefault()
              document.getElementById(`guide-${id}`)?.scrollIntoView({
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
              })
            }}
            className="hover:bg-muted text-muted-foreground hover:text-foreground flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors"
          >
            <Icon className="size-3.5" />
            {g(`${id}.title`)}
          </a>
        ))}
      </nav>

      <div className="space-y-4">
        <Section {...SECTIONS[0]}>
          <p>{g('channels.intro')}</p>
          <Table
            head={['colChannel', 'colHow', 'colSwitch', 'colMic'].map((c) => g(`channels.${c}`))}
            rows={['bt', 'dongle', 'wired'].map((c) =>
              ['Name', 'How', 'Switch', 'Mic'].map((f) => g(`channels.${c}${f}`)),
            )}
          />
          <p>{g('channels.note')}</p>
        </Section>

        <Section {...SECTIONS[1]}>
          {['wired', 'bt', 'dongle', 'split', 'page'].map((k) => (
            <Sub key={k} title={g(`connect.${k}T`)}>
              {g(`connect.${k}`)}
            </Sub>
          ))}
        </Section>

        <Section {...SECTIONS[2]}>
          <p>{g('mic.use')}</p>
          <p>{g('mic.names')}</p>
          <p>{g('mic.bluetooth')}</p>
          <a className="inline-block font-medium underline underline-offset-4" href="#/microphone">
            {t('setup.download')} · AXIS-57 Assistant ↗
          </a>
          <Sub title={g('mic.smartT')}>{g('mic.smart')}</Sub>
          <Sub title={g('mic.hotkeysT')}>{g('mic.hotkeys')}</Sub>
          <Table
            head={['colPress', 'colSends', 'colUse'].map((c) => g(`mic.${c}`))}
            rows={HOTKEYS.map((h) => [
              g(`mic.${h.press}`),
              <code key="k" className="bg-muted rounded px-1.5 py-0.5 text-xs">
                {h.sends}
              </code>,
              g(`mic.${h.use}`),
            ])}
          />
          <p>{g('mic.apps')}</p>
        </Section>

        <Section {...SECTIONS[3]}>
          <p>{g('lights.intro')}</p>
          <Table
            head={[g('lights.colLight'), g('lights.colMeaning')]}
            rows={LIGHTS.map((l) => [g(`lights.${l}L`), g(`lights.${l}M`)])}
          />
        </Section>

        <Section {...SECTIONS[4]}>
          <p>{g('keys.intro')}</p>
          <Table
            head={[g('keys.colKey'), g('keys.colAction')]}
            rows={KEYS.map((k) => [g(`keys.${k}K`), g(`keys.${k}A`)])}
          />
        </Section>

        <Section {...SECTIONS[5]}>
          <p>{g('power.switch')}</p>
          <p>{g('power.sleep')}</p>
          <p>{g('power.wake')}</p>
        </Section>

        <Section {...SECTIONS[6]}>
          <div className="divide-border/70 -my-2 divide-y">
            {FAQ.map((n) => (
              <details key={n} className="group py-2" data-testid={`faq-${n}`}>
                <summary className="text-foreground flex cursor-pointer list-none items-center justify-between gap-4 py-1 font-medium">
                  {g(`faq.q${n}`)}
                  <ChevronDown className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pt-1 pb-1">{g(`faq.a${n}`)}</p>
              </details>
            ))}
          </div>
        </Section>
      </div>
    </div>
  )
}
