import { useCallback, useEffect, useRef, useState } from 'react'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { DeviceError } from '@/device/client'
import { MicOpenError, openTestMic, type OpenError, type OpenedMic } from './backend'
import { recordClip } from './mic'
import { Via } from '@/protocol/constants'

export const TEST_SECONDS = 60
export const CLIP_MS = 5000

export type MicTestState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | { phase: 'running'; label: string; endsAt: number }
  | { phase: 'error'; error: OpenError | 'offline' | 'device' }

/**
 * Opens the computer side (the axis57 microphone) and asks the dongle to
 * keep the microphone live (MIC_TEST), for TEST_SECONDS.
 */
export function useMicTest() {
  const store = useDeviceStore()
  const { demo, conn, status } = useDeviceState()
  // the microphone of the USB device the page uses
  const via = status?.via ?? null
  const [state, setState] = useState<MicTestState>({ phase: 'idle' })
  const mic = useRef<OpenedMic | null>(null)
  const [clip, setClip] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const abortRec = useRef<AbortController | null>(null)

  const stop = useCallback(async () => {
    abortRec.current?.abort()
    mic.current?.close()
    mic.current = null
    setState({ phase: 'idle' })
    await store.device.request('MIC_TEST', { on: false }).catch(() => {})
  }, [store])

  const start = useCallback(async () => {
    setState({ phase: 'starting' })
    setClip(null)
    try {
      await store.device.request('MIC_TEST', { on: true, seconds: TEST_SECONDS })
    } catch (e) {
      setState({
        phase: 'error',
        error: e instanceof DeviceError && e.status === 'OFFLINE' ? 'offline' : 'device',
      })
      return
    }
    try {
      const prefer = via === Via.DONGLE ? /2\.4G/i : via === null ? undefined : /wired/i
      const m = await openTestMic(demo, prefer)
      mic.current = m
      setState({ phase: 'running', label: m.label, endsAt: Date.now() + TEST_SECONDS * 1000 })
    } catch (e) {
      await store.device.request('MIC_TEST', { on: false }).catch(() => {})
      setState({ phase: 'error', error: e instanceof MicOpenError ? e.kind : 'other' })
    }
  }, [store, demo, via])

  // the dongle ends the test on its own after TEST_SECONDS
  useEffect(() => {
    if (state.phase !== 'running') return
    const t = setTimeout(() => void stop(), state.endsAt - Date.now())
    return () => clearTimeout(t)
  }, [state, stop])

  // page left or dongle gone
  useEffect(() => {
    if (conn !== 'connected' && mic.current) {
      mic.current.close()
      mic.current = null
    }
  }, [conn])
  useEffect(
    () => () => {
      if (mic.current) {
        mic.current.close()
        mic.current = null
        void store.device.request('MIC_TEST', { on: false }).catch(() => {})
      }
    },
    [store],
  )
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip)), [clip])

  const record = useCallback(async () => {
    if (!mic.current) return
    setRecording(true)
    setClip(null)
    abortRec.current = new AbortController()
    try {
      setClip(await recordClip(mic.current.source.stream, CLIP_MS, abortRec.current.signal))
    } finally {
      setRecording(false)
    }
  }, [])

  return {
    state: conn === 'connected' ? state : ({ phase: 'idle' } as MicTestState),
    meter: () => mic.current?.meter ?? null,
    start,
    stop,
    record,
    recording,
    clip,
  }
}
