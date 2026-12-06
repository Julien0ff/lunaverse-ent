import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import clsx from 'clsx'
import { Amount } from './Amount'

type Props = {
  label: string
  amount: number
  chips?: string[]
  actions?: ReactNode
  /** Makes the label and amount a link (actions stay outside it). */
  href?: string
  className?: string
  index?: number
}

/** Gradient hero for money: the only place the logo gradient is used, with primary actions. */
export function MoneyCard({ label, amount, chips = [], actions, href, className, index = 0 }: Props) {
  const head = (
    <>
      <p className="text-[14px] font-semibold text-white/80">{label}</p>
      <Amount value={amount} className="lv-amount mt-2 block" />
    </>
  )
  return (
    <section className={clsx('lv-money lv-rise flex flex-col gap-5', className)} style={{ '--i': index } as CSSProperties}>
      {href ? (
        <Link href={href} className="block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70">
          {head}
        </Link>
      ) : (
        <div>{head}</div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chips.map(c => (
            <span key={c} className="lv-chip">{c}</span>
          ))}
        </div>
      )}
      {actions && <div className="mt-auto flex flex-wrap gap-3">{actions}</div>}
    </section>
  )
}
