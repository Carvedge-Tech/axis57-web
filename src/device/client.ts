import {
  ProtocolError,
  decodeReport,
  encodeRequest,
  type DeviceEvent,
  type RequestArgs,
  type Response,
  type ResponsePayload,
} from '@/protocol/codec'
import type { CmdName, StatusName } from '@/protocol/constants'
import type { Transport } from './transport'

export class DeviceError extends Error {
  readonly status: StatusName | 'TIMEOUT' | 'CLOSED'
  readonly cmd: CmdName
  readonly location: { layer: number; pos: number } | null
  constructor(cmd: CmdName, status: DeviceError['status'], location: DeviceError['location'] = null) {
    super(`${cmd}: ${status}`)
    this.name = 'DeviceError'
    this.cmd = cmd
    this.status = status
    this.location = location
  }
}

interface Pending {
  seq: number
  cmd: CmdName
  resolve: (r: Response) => void
  reject: (e: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export interface RequestOptions {
  timeoutMs?: number
  retries?: number
}

/**
 * Request / response over a Transport. Requests are sent one at a time (the
 * dongle answers in order and has a small response queue); events go to
 * onEvent listeners.
 */
export class DeviceClient {
  private seq = 0
  private pending: Pending | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private eventListeners = new Set<(e: DeviceEvent) => void>()
  private unsub: () => void
  private closed = false
  readonly transport: Transport

  constructor(transport: Transport) {
    this.transport = transport
    this.unsub = transport.onReport((r) => this.onReport(r))
  }

  onEvent(cb: (e: DeviceEvent) => void) {
    this.eventListeners.add(cb)
    return () => this.eventListeners.delete(cb)
  }

  /** Send a command; resolves with the payload on OK, rejects with DeviceError otherwise. */
  request<C extends CmdName>(
    cmd: C,
    args: RequestArgs[C],
    opts: RequestOptions = {},
  ): Promise<ResponsePayload[C]> {
    const run = () => this.attempt(cmd, args, opts.timeoutMs ?? 1500, opts.retries ?? 1)
    const p = this.chain.then(run, run)
    this.chain = p.catch(() => {})
    return p
  }

  private async attempt<C extends CmdName>(
    cmd: C,
    args: RequestArgs[C],
    timeoutMs: number,
    retries: number,
  ): Promise<ResponsePayload[C]> {
    for (let i = 0; ; i++) {
      try {
        const r = await this.once(cmd, args, timeoutMs)
        if (r.status !== 'OK') throw new DeviceError(cmd, r.status, r.error)
        return r.payload as ResponsePayload[C]
      } catch (e) {
        const retry = e instanceof DeviceError && (e.status === 'TIMEOUT' || e.status === 'BUSY')
        if (!retry || i >= retries || this.closed) throw e
      }
    }
  }

  private once<C extends CmdName>(cmd: C, args: RequestArgs[C], timeoutMs: number): Promise<Response> {
    if (this.closed) return Promise.reject(new DeviceError(cmd, 'CLOSED'))
    this.seq = (this.seq % 255) + 1 // 1..255; 0 is for events
    const seq = this.seq
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending?.seq === seq) this.pending = null
        reject(new DeviceError(cmd, 'TIMEOUT'))
      }, timeoutMs)
      const request = { seq, cmd, resolve, reject, timer }
      this.pending = request
      this.transport.send(encodeRequest(seq, cmd, args)).catch((err: unknown) => {
        clearTimeout(timer)
        if (this.pending === request) this.pending = null
        reject(err instanceof Error ? err : new Error(String(err)))
      })
    })
  }

  private onReport(r: Uint8Array) {
    let d
    try {
      d = decodeReport(r)
    } catch (e) {
      if (!(e instanceof ProtocolError)) throw e
      return // not ours / other version: ignore
    }
    if (d.kind === 'event') {
      this.eventListeners.forEach((cb) => cb(d))
      return
    }
    const p = this.pending
    if (!p || d.seq !== p.seq || d.cmd !== p.cmd) return // late answer to a timed-out request
    clearTimeout(p.timer)
    this.pending = null
    p.resolve(d as Response)
  }

  async close() {
    this.closed = true
    this.unsub()
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.reject(new DeviceError(this.pending.cmd, 'CLOSED'))
      this.pending = null
    }
    this.eventListeners.clear()
    await this.transport.close()
  }
}
