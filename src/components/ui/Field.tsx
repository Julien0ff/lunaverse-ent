import type { ReactNode } from 'react'

/** Label + control + optional hint. Put `className="lv-input"` (or legacy glass-input) on the control. */
export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-[13px] font-semibold text-lv-text-2">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-[12px] text-lv-muted">{hint}</p>}
    </div>
  )
}
