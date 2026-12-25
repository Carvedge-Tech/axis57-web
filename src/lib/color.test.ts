import {
  ledHue,
  hueToLedColor,
  hexToLedColor,
  micEffectRgb,
  rgb565ToHex,
  rgb565ToRgb,
  rgbTo565,
} from './color'

describe('RGB565 microphone colours', () => {
  it('decodes full-range primaries and the default purple', () => {
    expect(rgb565ToRgb(0xf800)).toEqual({ r: 255, g: 0, b: 0 })
    expect(rgb565ToRgb(0x07e0)).toEqual({ r: 0, g: 255, b: 0 })
    expect(rgb565ToRgb(0x001f)).toEqual({ r: 0, g: 0, b: 255 })
    expect(rgb565ToHex(0xb01f)).toBe('#B500FF')
  })

  it('accepts complete hex colours, quantizes them and rejects partial input', () => {
    expect(hexToLedColor('#ff0000')).toBe(0xf800)
    expect(hexToLedColor('#00FFFF')).toBe(0x07ff)
    expect(hexToLedColor('#12345')).toBeNull()
    expect(hexToLedColor('123456')).toBeNull()
    expect(rgbTo565({ r: 255, g: 255, b: 255 })).toBe(0xffff)
  })

  it('separates colour from intensity before quantization', () => {
    expect(hexToLedColor('#010002')).toBe(hexToLedColor('#8000FF'))
    expect(hexToLedColor('#290039')).toBe(hexToLedColor('#B700FF'))
    expect(hexToLedColor('#000000')).toBeNull()
    expect(hexToLedColor('#101010')).toBe(0xffff)
    for (let h = 0; h < 360; h += 3) {
      const c = hueToLedColor(h)
      expect(Math.max(...Object.values(rgb565ToRgb(c)))).toBe(255)
      expect(Math.abs(ledHue(c) - h)).toBeLessThanOrEqual(2)
    }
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
