import { describe, expect, it } from 'vitest'
import { supportProblem } from './support'

const CHROME_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
const SAFARI_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0 Mobile/15E148 Safari/604.1'
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'

describe('supportProblem', () => {
  it('accepts desktop Chrome on a secure origin', () => {
    expect(supportProblem({ hasHid: true, secure: true, userAgent: CHROME_MAC })).toBeNull()
  })
  it('rejects Safari and Firefox (no WebHID)', () => {
    expect(supportProblem({ hasHid: false, secure: true, userAgent: SAFARI_MAC })).toBe('no-webhid')
    expect(supportProblem({ hasHid: false, secure: true, userAgent: FIREFOX })).toBe('no-webhid')
  })
  it('rejects phones and tablets even with Chrome', () => {
    expect(supportProblem({ hasHid: false, secure: true, userAgent: IPHONE_CHROME })).toBe('mobile')
    expect(supportProblem({ hasHid: true, secure: true, userAgent: ANDROID_CHROME })).toBe('mobile')
  })
  it('requires a secure origin', () => {
    expect(supportProblem({ hasHid: true, secure: false, userAgent: CHROME_MAC })).toBe('insecure')
  })
})
