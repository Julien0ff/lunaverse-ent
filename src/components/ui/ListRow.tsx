import Link from 'next/link'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'

/** One row of a list: leading icon/avatar, title, subtitle, trailing content. */
export function ListRow({ icon, leading, title, subtitle, trailing, href, onClick, className }: {
  icon?: PapiconName
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  href?: string
  onClick?: () => void
  className?: string
}) {
  const body = (
    <>
      {leading ?? (icon && (
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-[var(--lv-active)] text-lv-accent">
          <Papicon name={icon} size={20} />
        </span>
      ))}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-lv-text">{title}</span>
        {subtitle && <span className="block truncate text-[12px] text-lv-muted">{subtitle}</span>}
      </span>
      {trailing && <span className="flex flex-shrink-0 items-center gap-2">{trailing}</span>}
    </>
  )
  const cls = clsx('flex min-h-[56px] w-full items-center gap-3 rounded-[14px] px-3 py-2 text-left', (href || onClick) && 'lv-press hover:bg-[var(--lv-active)]', className)
  if (href) return <Link href={href} className={cls}>{body}</Link>
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>
  return <div className={cls}>{body}</div>
}
