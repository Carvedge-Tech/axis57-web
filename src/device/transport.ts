import { HID_USAGE, HID_USAGE_PAGE, USB_PIDS, USB_VID } from '@/protocol/constants'

/** A 64-byte report pipe to the dongle's configuration interface. */
export interface Transport {
  readonly name: string
  send(report: Uint8Array): Promise<void>
  /** Subscribe to input reports; returns an unsubscribe function. */
  onReport(cb: (report: Uint8Array) => void): () => void
  close(): Promise<void>
}

export const HID_FILTERS: HIDDeviceFilter[] = USB_PIDS.map((productId) => ({
  vendorId: USB_VID,
  productId,
  usagePage: HID_USAGE_PAGE,
  usage: HID_USAGE,
}))

/** True if this HIDDevice exposes the configuration collection. */
export function isConfigDevice(d: HIDDevice): boolean {
  return (
    d.vendorId === USB_VID &&
    (USB_PIDS as readonly number[]).includes(d.productId) &&
    d.collections.some((c) => c.usagePage === HID_USAGE_PAGE && c.usage === HID_USAGE)
  )
}

export class WebHidTransport implements Transport {
  readonly name: string
  readonly device: HIDDevice
  private listeners = new Set<(r: Uint8Array) => void>()
  private readonly onInput = (e: HIDInputReportEvent) => {
    const r = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength)
    this.listeners.forEach((cb) => cb(r))
  }

  constructor(device: HIDDevice) {
    this.device = device
    this.name = device.productName || 'axis57'
  }

  async open() {
    if (!this.device.opened) await this.device.open()
    this.device.addEventListener('inputreport', this.onInput)
  }

  async send(report: Uint8Array) {
    // no report ID: id 0, the 64 bytes are the report
    await this.device.sendReport(0, report as Uint8Array<ArrayBuffer>)
  }

  onReport(cb: (r: Uint8Array) => void) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  async close() {
    this.device.removeEventListener('inputreport', this.onInput)
    this.listeners.clear()
    if (this.device.opened) await this.device.close().catch(() => {})
  }
}
