'use client'

import { useCountUp } from '@/hooks/useCountUp'
import { formatEuros } from '@/lib/format'

export function Amount({ value, sign, className }: { value: number; sign?: boolean; className?: string }) {
  const shown = useCountUp(value)
  return <span className={className}>{formatEuros(shown, { sign })}</span>
}
