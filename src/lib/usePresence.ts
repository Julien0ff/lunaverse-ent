'use client'

import { useEffect, useState } from 'react'

/**
 * Keeps something mounted for `exitMs` after `open` turns false, so its closing
 * animation can play. `closing` is true during that window (put it on a
 * `data-closing` attribute). Users who prefer reduced motion skip the wait.
 */
export function usePresence(open: boolean, exitMs = 200): { mounted: boolean; closing: boolean } {
  const [mounted, setMounted] = useState(open)

  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    if (!mounted) return
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => setMounted(false), reduce ? 0 : exitMs)
    return () => clearTimeout(t)
  }, [open, mounted, exitMs])

  return { mounted: open || mounted, closing: !open && mounted }
}
