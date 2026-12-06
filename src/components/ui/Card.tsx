import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import clsx from 'clsx'

type Props = {
  as?: 'section' | 'div' | 'a'
  href?: string
  className?: string
  /** Position in a cascade: each step delays the entrance by 40 ms. */
  index?: number
  children: ReactNode
}

export function Card({ as = 'section', href, className, index = 0, children }: Props) {
  const style = { '--i': index } as CSSProperties
  const cls = clsx('lv-card lv-rise', className)
  if (as === 'a' || href) {
    return (
      <Link href={href ?? '#'} className={clsx(cls, 'block lv-press')} style={style}>
        {children}
      </Link>
    )
  }
  const Tag = as
  return (
    <Tag className={cls} style={style}>
      {children}
    </Tag>
  )
}
