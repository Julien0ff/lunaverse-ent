'use client'

import clsx from 'clsx'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'

type Tab<T extends string> = { id: T; label: string; icon?: PapiconName; count?: number }

/** Pill tabs; scrolls horizontally on small screens. */
export function Tabs<T extends string>({ tabs, value, onChange, label, className }: {
  tabs: Tab<T>[]
  value: T
  onChange: (id: T) => void
  label: string
  className?: string
}) {
  return (
    <div role="tablist" aria-label={label} className={clsx('flex gap-2 overflow-x-auto no-scrollbar', className)}>
      {tabs.map(tab => {
        const active = tab.id === value
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={clsx(
              'lv-press flex min-h-[44px] flex-shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold',
              active ? 'bg-lv-text text-lv-bg' : 'bg-lv-card text-lv-text-2 hover:bg-lv-card-hover',
            )}
          >
            {tab.icon && <Papicon name={tab.icon} size={18} />}
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span className={clsx('rounded-full px-1.5 text-[11px] font-bold', active ? 'bg-lv-bg/15' : 'bg-[var(--lv-active)]')}>{tab.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
