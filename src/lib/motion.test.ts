import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { prefersReducedMotion, tweenValue } from './motion'
import { useCountUp } from '@/hooks/useCountUp'

describe('tweenValue', () => {
  it('starts at from', () => expect(tweenValue(0, 100, 0)).toBe(0))
  it('ends at to', () => expect(tweenValue(0, 100, 1)).toBe(100))
  it('clamps t above 1', () => expect(tweenValue(0, 100, 2)).toBe(100))
  it('clamps t below 0', () => expect(tweenValue(0, 100, -1)).toBe(0))
  it('eases out (ahead of linear at half time)', () => expect(tweenValue(0, 100, 0.5)).toBeGreaterThan(50))
})

describe('prefersReducedMotion', () => {
  it('is false without a window (SSR)', () => expect(prefersReducedMotion()).toBe(false))
})

describe('useCountUp', () => {
  it('returns the target value on first render', () => {
    function Probe() {
      return createElement('span', null, String(useCountUp(28030)))
    }
    expect(renderToStaticMarkup(createElement(Probe))).toBe('<span>28030</span>')
  })
})
