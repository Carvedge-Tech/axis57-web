import { useCallback, useEffect, useRef, useState } from 'react'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { DeviceError, type DeviceClient } from '@/device/client'
import { Link } from '@/protocol/constants'
import { MicOpenError, openTestMic, type OpenError, type OpenedMic } from './backend'
import { micTarget, recordClip } from './mic'

export const TEST_SECONDS = 60
export const CLIP_MS = 5000

export type MicTestState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | { phase: 'running'; label: string; endsAt: number }
  | { phase: 'error'; error: OpenError | 'offline' | 'device' }

interface Session {
  client: DeviceClient
  mic?: OpenedMic
  requested?: boolean
  abort: AbortController
  recording?: boolean
}

export function useMicTest() {
  const store = useDeviceStore()
  const { demo, status } = useDeviceState()
  const target = micTarget(status)
  const online = status?.half[0].link === Link.UP
  const [state, setState] = useState<MicTestState>({ phase: 'idle' })
  const current = useRef<Session | null>(null)
  const [clip, setClip] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)

  const stop = useCallback(() => {
    const session = current.current
    if (!session) return
    current.current = null
    session.abort.abort()
    session.mic?.close()
    if (session.requested) void session.client.request('MIC_TEST', { on: false }).catch(() => {})
    setRecording(false)
    setState({ phase: 'idle' })
  }, [])

  // Leaving the page or changing route also cancels an outstanding permission request.
  useEffect(() => stop, [stop])

  const start = useCallback(async () => {
    if (!target || !online || current.current || store.getSnapshot().conn !== 'connected') return
    const session: Session = { client: store.device, abort: new AbortController() }
    current.current = session
    setState({ phase: 'starting' })
    setClip(null)
    try {
      // Do not turn on the keyboard mic while waiting for browser permission.
      const m = await openTestMic(demo, target, session.abort.signal)
      if (current.current !== session) {
        m.close()
        return
      }
      session.mic = m
      // An output change during a permission prompt may precede the next status event.
      const active = await session.client.request('GET_STATUS', {}, { retries: 0 })
      if (current.current !== session) return
      if (
        active.channel !== status.channel ||
        active.slot !== status.slot ||
        active.half[0].link !== Link.UP
      ) {
        stop()
        void store.refreshStatus()
        return
      }
      const now = store.getSnapshot()
      if (
        now.conn !== 'connected' ||
        session.client !== store.device ||
        now.status?.channel !== status.channel ||
        now.status?.slot !== status.slot ||
        now.status.half[0].link !== Link.UP
      ) {
        stop()
        return
      }
      m.source.stream.getAudioTracks()[0]?.addEventListener(
        'ended',
        () => {
          if (current.current !== session) return
          stop()
          setState({ phase: 'error', error: 'notFound' })
        },
        { once: true },
      )
      session.requested = true
      const endsAt = Date.now() + TEST_SECONDS * 1000
      await session.client.request('MIC_TEST', { on: true, seconds: TEST_SECONDS }, { retries: 0 })
      if (current.current === session) setState({ phase: 'running', label: m.label, endsAt })
    } catch (e) {
      if (current.current !== session) return
      stop()
      const error =
        e instanceof MicOpenError
          ? e.kind
          : e instanceof DeviceError
            ? e.status === 'OFFLINE'
              ? 'offline'
              : 'device'
            : 'other'
      setState({ phase: 'error', error })
    }
  }, [store, demo, target, online, status, stop])

  useEffect(() => {
    if (state.phase !== 'running') return
    const timer = setTimeout(stop, state.endsAt - Date.now())
    return () => clearTimeout(timer)
  }, [state, stop])
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip)), [clip])

  const record = useCallback(async () => {
    const session = current.current
    if (!session?.mic || session.recording) return
    setRecording(true)
    setClip(null)
    session.recording = true
    try {
      const url = await recordClip(session.mic.source.stream, CLIP_MS, session.abort.signal)
      if (current.current === session) setClip(url)
      else URL.revokeObjectURL(url)
    } catch {
      if (current.current === session) {
        stop()
        setState({ phase: 'error', error: 'other' })
      }
    } finally {
      session.recording = false
      if (current.current === session) setRecording(false)
    }
  }, [stop])

  return {
    state,
    target,
    meter: () => current.current?.mic?.meter ?? null,
    start,
    stop,
    record,
    recording,
    clip,
  }
}
