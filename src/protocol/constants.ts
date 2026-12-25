/**
 * Wire values of the axis57 configuration protocol.
 * Source of truth: axis57-fw docs/CONFIG_PROTOCOL.md (include/axis57/cfg_proto.h).
 */
export const PROTOCOL_VERSION = 1
export const REPORT_LEN = 64
export const REQ_HDR = 4
export const RSP_HDR = 5
export const REQ_MAX = REPORT_LEN - REQ_HDR
export const RSP_MAX = REPORT_LEN - RSP_HDR
export const RSP_FLAG = 0x80
export const KM_MAX = 14
export const VERSION_LEN = 16
export const DEVID_LEN = 8
export const BOOT_MAGIC = 0x544f4f42

export const USB_VID = 0x2fe3
/** 0x5702: a half on USB ("axis57 Wired", either half), 0x5704: the 2.4G dongle; 0x5700/1: old ESB dongles. */
export const USB_PIDS = [0x5702, 0x5704, 0x5700, 0x5701] as const
export const HID_USAGE_PAGE = 0xff57
export const HID_USAGE = 0x01

export const Cmd = {
  GET_INFO: 0x01,
  GET_STATUS: 0x02,
  IDENTIFY: 0x03,
  BOOTLOADER: 0x04,
  GET_DIAGNOSTICS: 0x05,
  GET_LOCAL: 0x06,
  SET_RADIO_POLICY: 0x07,
  GET_SETTINGS: 0x10,
  SET_SETTING: 0x11,
  RESET_SETTINGS: 0x12,
  SET_MAC: 0x13,
  GET_SLOTS: 0x14,
  SET_SLOT_TYPE: 0x15,
  DONGLE_PAIR: 0x16,
  DONGLE_UNBIND: 0x17,
  SLOT_BIND: 0x18,
  GET_LOCKS: 0x20,
  KEYMAP_READ: 0x21,
  KEYMAP_WRITE: 0x22,
  KEYMAP_COMMIT: 0x23,
  KEYMAP_DISCARD: 0x24,
  KEYMAP_RESET: 0x25,
  MAC_RESET: 0x26,
  KEY_EVENTS: 0x30,
  MIC_TEST: 0x31,
} as const
export type CmdName = keyof typeof Cmd

export const Evt = {
  EVT_STATUS: 0x40,
  EVT_KEY: 0x41,
  EVT_INFO: 0x42,
} as const
export type EvtName = keyof typeof Evt

export const Status = {
  OK: 0,
  UNKNOWN_CMD: 1,
  BAD_LENGTH: 2,
  BAD_ARG: 3,
  LOCKED: 4,
  BUSY: 5,
  OFFLINE: 6,
  STORAGE: 7,
  BAD_VERSION: 8,
  NOT_SUPPORTED: 9,
  FULL: 10,
} as const
export type StatusName = keyof typeof Status

export const Target = { DONGLE: 0, LEFT: 1, RIGHT: 2 } as const
export type TargetId = (typeof Target)[keyof typeof Target]

export const Setting = {
  HOLD_SHORT_MS: 1,
  HOLD_LONG_MS: 2,
  MIC_TAIL_MS: 3,
  MIC_HOTKEY_BASE: 4,
  MIC_HOTKEY_FN: 5,
  MIC_HOTKEY_SYS: 6,
  SLEEP_MIN: 7,
  LED_MAX_PCT: 8,
  MIC_CANCEL_ON_KEY: 9,
  MIC_LED_EFFECT: 10,
  MIC_LED_COLOR_A: 11,
  MIC_LED_COLOR_B: 12,
  MIC_LED_RAINBOW_MS: 13,
  MIC_LED_BLINK_MS: 14,
} as const
export type SettingName = keyof typeof Setting

export const MacState = { AUTO: 0, MAC: 1, PC: 2 } as const
export const MAC_UNKNOWN = 0xff
export const BATTERY_UNKNOWN = 0xff

export const Hw = {
  UNKNOWN: 0,
  DONGLE: 4,
  LEFT: 16,
  RIGHT: 17,
} as const

export const Cap = { SETTINGS: 1, KEYMAP: 2, KEY_EVENTS: 4, MIC_TEST: 8, SYNC: 16, PAIR: 32 } as const
export const HalfCap = { SYNC: 1, BLE_MAC: 2, MIC: 4, SLOTS: 8 } as const

/** Wireless slots of the left half (GET_SLOTS). */
export const SLOTS_MAX = 10
export const SlotType = { EMPTY: 0, BT: 1, DONGLE: 2 } as const
export const SlotFlag = { BOUND: 1 } as const
/** GET_SLOTS bind_state: binding a dongle to a slot (SLOT_BIND). */
export const BindState = { IDLE: 0, CONNECTING: 1, PAIRING: 2, DONE: 3, FAILED: 4 } as const
export const BIND_NONE = 0xff
export const OOB_LEN = 40

export const StatusFlag = {
  HOST_UP: 1,
  MIC_LIVE: 2,
  PAIRING: 4,
  MIC_TEST: 8,
  KEY_EVENTS: 16,
  KM_DIRTY: 32,
  SAVING: 64,
  SAVE_ERR: 128,
} as const
export const PowerFlag = { CHARGING: 1, CHARGED: 2, USB: 4, MIC: 8 } as const

export const Link = { UNPAIRED: 0, OFFLINE: 1, UP: 2 } as const
/** Where the keyboard types (BT1-3 = 0..2). */
export const Channel = { BT1: 0, BT2: 1, BT3: 2, DONGLE: 3, WIRED: 4, UNKNOWN: 0xff } as const
/** The USB device this page talks to. */
export const Via = { LEFT: 0, RIGHT: 1, DONGLE: 2 } as const
export const Sync = { UNKNOWN: 0, OK: 1, SENDING: 2, PENDING: 3 } as const

/** enum kb_type in the firmware. */
export const BindingType = {
  NONE: 0,
  TRANS: 1,
  KEY: 2,
  CONSUMER: 3,
  MO: 4,
  TG: 5,
  LT: 6,
  MT: 7,
  ACTION: 8,
  MIC: 9,
  HOLD_ACT: 10,
} as const

export function nameOf<T extends Record<string, number>>(table: T, value: number): keyof T | undefined {
  return (Object.keys(table) as (keyof T)[]).find((k) => table[k] === value)
}
