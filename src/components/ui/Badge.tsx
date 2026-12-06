import clsx from 'clsx'
import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'accent' | 'positive' | 'negative' | 'warning'

const TONES: Record<Tone, string> = {
  neutral: 'bg-[var(--lv-active)] text-lv-text-2',
  accent: 'bg-[rgba(51,70,255,.16)] text-lv-accent',
  positive: 'bg-[rgba(126,224,168,.14)] text-lv-positive',
  negative: 'bg-[rgba(255,138,138,.14)] text-lv-negative',
  warning: 'bg-[rgba(254,231,92,.12)] text-[#FEE75C]',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  )
}
