import type { ReactNode } from 'react'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'

/** Full-width empty state for a list or page section. */
export function EmptyBlock({ icon, title, text, action }: { icon: PapiconName; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
      <Papicon name={icon} size={32} className="mx-auto text-lv-muted" />
      <p className="mt-3 text-[16px] font-bold text-lv-text">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-md text-[14px] text-lv-muted">{text}</p>}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  )
}
