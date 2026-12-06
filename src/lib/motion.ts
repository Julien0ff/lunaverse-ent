/** Ease-out cubic between `from` and `to`; `t` is clamped to [0, 1]. */
export function tweenValue(from: number, to: number, t: number): number {
  const c = Math.min(1, Math.max(0, t))
  const eased = 1 - Math.pow(1 - c, 3)
  return from + (to - from) * eased
}

/** True when the visitor asked for less motion. SSR-safe (false without a window). */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
