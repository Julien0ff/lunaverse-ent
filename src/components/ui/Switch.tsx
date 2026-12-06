'use client'

import clsx from 'clsx'

export function Switch({ checked, onChange, label, description, disabled }: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="lv-press flex min-h-[56px] w-full items-center justify-between gap-4 rounded-[16px] bg-lv-card px-4 py-3 text-left hover:bg-lv-card-hover disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-lv-text">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] text-lv-muted">{description}</span>}
      </span>
      <span
        aria-hidden="true"
        className={clsx('relative h-7 w-12 flex-shrink-0 rounded-full transition-colors duration-150', checked ? 'bg-[var(--lv-accent)]' : 'bg-lv-line')}
      >
        <span className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white transition-[left] duration-150', checked ? 'left-6' : 'left-1')} />
      </span>
    </button>
  )
}
