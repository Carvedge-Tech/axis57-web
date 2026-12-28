import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HalfArt } from './half-art'
import { KeyboardArt } from './keyboard-art'

const caps = (hand: 'L' | 'R') => (hand === 'L' ? 28 : 29)

describe('HalfArt', () => {
  it('draws the mic opening on the left half only', () => {
    const { unmount } = render(<HalfArt hand="L" />)
    expect(screen.getByTestId('mic-slot').querySelectorAll('circle')).toHaveLength(19)
    unmount()
    render(<HalfArt hand="R" />)
    expect(screen.queryByTestId('mic-slot')).toBeNull()
  })

  it('sends one light across the half when flash changes', () => {
    const { rerender } = render(<HalfArt hand="R" flash={0} />)
    expect(screen.queryByTestId('half-sweep')).toBeNull()
    rerender(<HalfArt hand="R" flash={1} />)
    const sweep = screen.getByTestId('half-sweep')
    expect(sweep.querySelectorAll('rect')).toHaveLength(caps('R'))
  })

  it('has the layer key dots', () => {
    render(<HalfArt hand="L" />)
    expect(screen.getByTestId('half-art-L').querySelector('circle.fill-sys')).not.toBeNull()
  })
})

describe('KeyboardArt', () => {
  it('is made of both halves', () => {
    render(<KeyboardArt />)
    const art = screen.getByTestId('keyboard-art')
    expect(art.querySelector('[data-testid=half-art-L]')).not.toBeNull()
    expect(art.querySelector('[data-testid=half-art-R]')).not.toBeNull()
    expect(art.querySelectorAll('[data-testid=mic-slot]')).toHaveLength(1)
  })
})
