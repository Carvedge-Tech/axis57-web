/**
 * Can this browser talk to the dongle? WebHID exists only in Chromium-based
 * desktop browsers (Chrome, Edge, Opera, ...) and only on secure origins
 * (https or localhost).
 */
export type SupportProblem = 'mobile' | 'insecure' | 'no-webhid'

export interface SupportEnv {
  hasHid: boolean
  secure: boolean
  userAgent: string
}

export function currentEnv(): SupportEnv {
  return {
    hasHid: typeof navigator !== 'undefined' && 'hid' in navigator,
    secure: typeof window !== 'undefined' && window.isSecureContext,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  }
}

const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i

export function supportProblem(env: SupportEnv): SupportProblem | null {
  if (MOBILE.test(env.userAgent)) return 'mobile'
  if (!env.secure) return 'insecure'
  if (!env.hasHid) return 'no-webhid'
  return null
}
