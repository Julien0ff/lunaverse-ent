'use client'

import Link from 'next/link'
import clsx from 'clsx'
import { Papicon } from '@/components/icons/Papicon'
import { isActive, type NavItem } from '@/lib/nav'

export const PRONOTE_URL = process.env.NEXT_PUBLIC_PRONOTE_URL || 'https://pronote.lunaverse.fr'

/** Status dot colour from discord_status. */
export function statusColor(s?: string | null) {
  switch (s) {
    case 'online': return '#7ee0a8'
    case 'idle': return '#FEE75C'
    case 'dnd': return '#ff8a8a'
    default: return '#8b8c99'
  }
}

/** One navigation row, shared by the sidebar and the mobile « Plus » sheet. */
export function NavLink({ item, pathname, badge = 0, onNavigate }: {
  item: NavItem
  pathname: string
  badge?: number
  onNavigate?: () => void
}) {
  const external = item.external || item.href === 'PRONOTE'
  const active = !external && isActive(pathname, item.href)
  const cls = clsx(
    'lv-press flex items-center gap-3 min-h-[44px] px-3 py-[10px] rounded-xl text-[14px]',
    active ? 'bg-[var(--lv-active)] text-white font-semibold' : 'text-lv-text-2 hover:text-lv-text hover:bg-[var(--lv-active)]',
  )
  const body = (
    <>
      <Papicon name={item.icon} size={20} className={active ? 'text-lv-accent' : 'text-lv-muted'} />
      <span className="flex-1 truncate">{item.label}</span>
      {badge > 0 && (
        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--lv-accent)] text-white text-[11px] font-bold flex items-center justify-center">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </>
  )
  if (external) {
    return (
      <a href={item.href === 'PRONOTE' ? PRONOTE_URL : item.href} target="_blank" rel="noopener noreferrer" className={cls} onClick={onNavigate}>
        {body}
      </a>
    )
  }
  return (
    <Link href={item.href} className={cls} aria-current={active ? 'page' : undefined} onClick={onNavigate}>
      {body}
    </Link>
  )
}

export function GroupTitle({ children }: { children: React.ReactNode }) {
  return <p className="px-3 mb-1 mt-5 first:mt-0 text-[11px] font-semibold uppercase tracking-[.08em] text-lv-muted">{children}</p>
}
