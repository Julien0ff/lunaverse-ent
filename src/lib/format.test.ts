import { describe, expect, it } from 'vitest'
import { formatEuros } from './format'

const N = ' ' // narrow no-break space, as Intl fr-FR groups
const MINUS = '−'

describe('formatEuros', () => {
  it('groups thousands', () => expect(formatEuros(28030)).toBe(`28${N}030${N}€`))
  it('handles huge balances', () => expect(formatEuros(1234567890)).toBe(`1${N}234${N}567${N}890${N}€`))
  it('shows cents only when needed', () => expect(formatEuros(12.5)).toBe(`12,50${N}€`))
  it('signs losses with a real minus', () => expect(formatEuros(-4, { sign: true })).toBe(`${MINUS}${N}4${N}€`))
  it('signs gains', () => expect(formatEuros(50, { sign: true })).toBe(`+${N}50${N}€`))
  it('keeps the minus without sign option', () => expect(formatEuros(-4)).toBe(`${MINUS}4${N}€`))
  it('never prints NaN', () => expect(formatEuros(Number.NaN)).toBe(`0${N}€`))
})
