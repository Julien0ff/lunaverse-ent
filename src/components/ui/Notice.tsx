import clsx from 'clsx'
import type { ReactNode } from 'react'

const TONES = {
  positive: 'bg-[rgba(126,224,168,.12)] text-lv-positive',
  negative: 'bg-[rgba(255,138,138,.12)] text-lv-negative',
  warning: 'bg-[rgba(254,231,92,.1)] text-[#FEE75C]',
  info: 'bg-[var(--lv-active)] text-lv-text-2',
} as const

/** Inline message banner. Errors are alerts; everything else is a polite status. */
export function Notice({ tone = 'info', children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <p role={tone === 'negative' ? 'alert' : 'status'} className={clsx('lv-pop rounded-[14px] px-4 py-3 text-[14px] font-semibold', TONES[tone], className)}>
      {children}
    </p>
  )
}
