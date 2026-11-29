/**
 * Opening the microphone for the test page (replaced in tests: jsdom has no
 * Web Audio). Real: the device labelled "axis57"; demo: a synthetic voice.
 */
import { LevelMeter, findAxisMic, openDemoMic, openMic, type MicSource } from './mic'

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

export async function openTestMic(demo: boolean, prefer?: RegExp): Promise<OpenedMic> {
  if (typeof AudioContext === 'undefined' || !navigator.mediaDevices?.getUserMedia)
    throw new MicOpenError('unsupported')
  const ctx = new AudioContext()
  let source: MicSource
  let label = 'axis57 Keyboard (demo)'
  try {
    if (demo) {
      source = openDemoMic(ctx)
    } else {
      // labels are only visible once the page may use a microphone
      const probe = await openMic(undefined)
      const dev = findAxisMic(await navigator.mediaDevices.enumerateDevices(), prefer)
      if (!dev) {
        probe.close()
        throw new MicOpenError('notFound')
      }
      const probeId = probe.stream.getAudioTracks()[0]?.getSettings().deviceId
      if (probeId === dev.deviceId) source = probe
      else {
        probe.close()
        source = await openMic(dev.deviceId)
      }
      label = dev.label
    }
  } catch (e) {
    void ctx.close()
    if (e instanceof MicOpenError) throw e
    const name = (e as DOMException)?.name
    throw new MicOpenError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'other')
  }
  await ctx.resume().catch(() => {})
  const meter = new LevelMeter(ctx, source.stream)
  return {
    label,
    source,
    meter,
    close: () => {
      meter.disconnect()
      source.close()
      void ctx.close()
    },
  }
}
