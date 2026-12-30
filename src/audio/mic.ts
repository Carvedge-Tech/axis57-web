/**
 * Microphone test helpers: find the keyboard's microphone, open it without
 * browser processing, measure its level, record a short clip.
 */

import type { StatusMsg } from '@/protocol/codec'
import { Channel } from '@/protocol/constants'

// MIC_TEST follows the active output, which may differ from the WebHID interface.
export function micTarget(status: Pick<StatusMsg, 'channel' | 'slot'> | null) {
  if (!status) return null
  const { channel, slot } = status
  if (channel === null) return 'axis57 Keyboard' // legacy ESB
  if (channel === Channel.WIRED) return 'axis57 Wired'
  if (channel === Channel.DONGLE) return 'axis57 2.4G'
  if (channel <= Channel.BT3 || (channel === Channel.UNKNOWN && slot !== null && slot < 10))
    return 'axis57 Bluetooth'
  return null
}

export type MicTarget = NonNullable<ReturnType<typeof micTarget>>

/** Skip OS aliases that can silently follow a changed default input. */
export function findAxisMic(devices: MediaDeviceInfo[], target: MicTarget) {
  const name = new RegExp('\\b' + target.replace('.', '\\.').replace(' ', '\\s+') + '\\b', 'i')
  return devices.find(
    (d) =>
      d.kind === 'audioinput' &&
      d.deviceId &&
      !['default', 'communications'].includes(d.deviceId) &&
      name.test(d.label),
  )
}

/** RMS of float samples in -1..1. */
export function rms(samples: Float32Array): number {
  if (!samples.length) return 0
  let sum = 0
  for (const v of samples) sum += v * v
  return Math.sqrt(sum / samples.length)
}

/** dBFS, floored at -90. */
export function toDb(level: number): number {
  return level <= 0 ? -90 : Math.max(-90, 20 * Math.log10(level))
}

/** Meter position 0..1 for -60..0 dBFS. */
export function meterPos(db: number): number {
  return Math.min(1, Math.max(0, (db + 60) / 60))
}

export type MicSource = {
  stream: MediaStream
  /** Extra cleanup (synthetic source). */
  close: () => void
}

/** Open @p deviceId raw: no echo cancellation, noise suppression or gain control. */
export async function openMic(deviceId: string | undefined): Promise<MicSource> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    },
  })
  return { stream, close: () => stream.getTracks().forEach((t) => t.stop()) }
}

/** Demo mode: a voice-like synthetic signal instead of a real microphone. */
export function openDemoMic(ctx: AudioContext): MicSource {
  const dest = ctx.createMediaStreamDestination()
  const osc = ctx.createOscillator()
  const formant = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  const lfo = ctx.createOscillator()
  const lfoGain = ctx.createGain()
  osc.type = 'sawtooth'
  osc.frequency.value = 140
  formant.type = 'bandpass'
  formant.frequency.value = 800
  formant.Q.value = 1.2
  amp.gain.value = 0.15
  lfo.frequency.value = 3.2 // syllables
  lfoGain.gain.value = 0.14
  lfo.connect(lfoGain).connect(amp.gain)
  osc.connect(formant).connect(amp).connect(dest)
  osc.start()
  lfo.start()
  return {
    stream: dest.stream,
    close: () => {
      osc.stop()
      lfo.stop()
      dest.stream.getTracks().forEach((t) => t.stop())
    },
  }
}

/** Analyser on @p stream; read with level() / waveform(). */
export class LevelMeter {
  readonly analyser: AnalyserNode
  private readonly src: MediaStreamAudioSourceNode
  private readonly buf: Float32Array<ArrayBuffer>

  constructor(ctx: AudioContext, stream: MediaStream) {
    this.src = ctx.createMediaStreamSource(stream)
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.buf = new Float32Array(this.analyser.fftSize)
    this.src.connect(this.analyser)
  }

  /** Current level in dBFS. */
  level(): number {
    this.analyser.getFloatTimeDomainData(this.buf)
    return toDb(rms(this.buf))
  }

  waveform(): Float32Array {
    this.analyser.getFloatTimeDomainData(this.buf)
    return this.buf
  }

  disconnect() {
    this.src.disconnect()
  }
}

/** Record @p ms of @p stream; resolves with an object URL of the clip. */
export function recordClip(stream: MediaStream, ms: number, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstop = () => resolve(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })))
    rec.onerror = () => reject(new Error('recording failed'))
    const t = setTimeout(() => rec.state === 'recording' && rec.stop(), ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      if (rec.state === 'recording') rec.stop()
    })
    rec.start()
  })
}
