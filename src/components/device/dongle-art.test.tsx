import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DongleArt } from './dongle-art'

describe('DongleArt', () => {
  it('draws the dongle, active by default, without a greeting', () => {
    render(<DongleArt />)
    const art = screen.getByTestId('dongle-art')
    expect(art).not.toHaveAttribute('data-inactive')
    expect(screen.queryByTestId('dongle-greet')).toBeNull()
  })

  it('fades when offline', () => {
    render(<DongleArt active={false} />)
    expect(screen.getByTestId('dongle-art')).toHaveAttribute('data-inactive')
  })

  it('greets right after connecting', () => {
    render(<DongleArt greet />)
    expect(screen.getByTestId('dongle-greet')).toBeInTheDocument()
  })
})
