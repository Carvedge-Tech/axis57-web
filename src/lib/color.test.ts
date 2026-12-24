import { hexToRgb565, micEffectRgb, rgb565ToHex, rgb565ToRgb, rgbTo565 } from './color'

describe('RGB565 microphone colours', () => {
  it('decodes full-range primaries and the default purple', () => {
    expect(rgb565ToRgb(0xf800)).toEqual({ r: 255, g: 0, b: 0 })
    expect(rgb565ToRgb(0x07e0)).toEqual({ r: 0, g: 255, b: 0 })
    expect(rgb565ToRgb(0x001f)).toEqual({ r: 0, g: 0, b: 255 })
    expect(rgb565ToHex(0x2807)).toBe('#290039')
  })

  it('accepts complete hex colours, quantizes them and rejects partial input', () => {
    expect(hexToRgb565('#ff0000')).toBe(0xf800)
    expect(hexToRgb565('#00FFFF')).toBe(0x07ff)
    expect(hexToRgb565('#12345')).toBeNull()
    expect(hexToRgb565('123456')).toBeNull()
    expect(rgbTo565({ r: 255, g: 255, b: 255 })).toBe(0xffff)
  })

  it('matches firmware rainbow and equal-dwell two-colour timing', () => {
    expect(micEffectRgb(1, 0, 0, 6000, 500, 0)).toEqual({ r: 255, g: 0, b: 0 })
    expect(micEffectRgb(1, 0, 0, 6000, 500, 3000)).toEqual({ r: 0, g: 255, b: 255 })
    expect(micEffectRgb(1, 0, 0, 6000, 500, 6000)).toEqual({ r: 255, g: 0, b: 0 })
    expect(micEffectRgb(2, 0xf800, 0x001f, 6000, 500, 499)).toEqual({ r: 255, g: 0, b: 0 })
    expect(micEffectRgb(2, 0xf800, 0x001f, 6000, 500, 500)).toEqual({ r: 0, g: 0, b: 255 })
    expect(micEffectRgb(2, 0xf800, 0x001f, 6000, 500, 1000)).toEqual({ r: 255, g: 0, b: 0 })
  })
})
