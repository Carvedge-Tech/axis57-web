/**
 * Opening the microphone for the test page (replaced in tests: jsdom has no
 * Web Audio). Real: the device labelled "axis57"; demo: a synthetic voice.
 */
import { LevelMeter, findAxisMic, openDemoMic, openMic, type MicSource, type MicTarget } from './mic'

export type OpenError = 'denied' | 'notFound' | 'unsupported' | 'other'

export interface OpenedMic {
  label: string
  source: MicSource
  meter: LevelMeter
  close: () => void
}

export class MicOpenError extends Error {
  readonly kind: OpenError
  constructor(kind: OpenError) {
    super(kind)
    this.kind = kind
  }
}

export async function openTestMic(demo: boolean, target: MicTarget, signal: AbortSignal): Promise<OpenedMic> {
  if (typeof AudioContext === 'undefined' || !navigator.mediaDevices?.getUserMedia)
    throw new MicOpenError('unsupported')
  const ctx = new AudioContext()
  let source: MicSource | undefined
  let label = 'axis57 Keyboard (demo)'
  try {
    if (demo) {
      source = openDemoMic(ctx)
    } else {
      let devices = await navigator.mediaDevices.enumerateDevices()
      signal.throwIfAborted()
      if (!devices.some((d) => d.kind === 'audioinput' && d.label)) {
        // Request permission only to reveal labels. Never meter or record the probe.
        const probe = await openMic(undefined)
        try {
          signal.throwIfAborted()
          devices = await navigator.mediaDevices.enumerateDevices()
        } finally {
          probe.close()
        }
      }
      signal.throwIfAborted()
      const dev = findAxisMic(devices, target)
      if (!dev) throw new MicOpenError('notFound')
      source = await openMic(dev.deviceId)
      label = dev.label
    }
    signal.throwIfAborted()
    const opened = source
    await ctx.resume().catch(() => {})
    signal.throwIfAborted()
    const meter = new LevelMeter(ctx, opened.stream)
    return {
      label,
      source: opened,
      meter,
      close: () => {
        meter.disconnect()
        opened.close()
        void ctx.close()
      },
    }
  } catch (e) {
    source?.close()
    void ctx.close()
    if (e instanceof MicOpenError) throw e
    const name = (e as DOMException)?.name
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new MicOpenError('denied')
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new MicOpenError('notFound')
    throw new MicOpenError('other')
  }
}
