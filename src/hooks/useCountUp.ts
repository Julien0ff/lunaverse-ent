'use client'

import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion, tweenValue } from '@/lib/motion'

/**
 * Shows `value` straight away on first render, then counts from the previous
 * value to the new one when it changes. Under reduced motion it never animates.
 */
export function useCountUp(value: number, durationMs = 600): number {
  const [shown, setShown] = useState(value)
  const previous = useRef(value)

  useEffect(() => {
    const from = previous.current
    previous.current = value
    if (from === value) return
    if (prefersReducedMotion() || durationMs <= 0) {
      setShown(value)
      return
    }
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const t = (now - start) / durationMs
      setShown(t >= 1 ? value : Math.round(tweenValue(from, value, t)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, durationMs])

  return shown
}
