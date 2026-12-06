'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Papicon } from '@/components/icons/Papicon'

/**
 * Dialog rendered in a portal (so no page wrapper can trap it).
 * Bottom sheet on phones, centred panel from md. Esc and the backdrop close it.
 */
export function Modal({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const [mounted, setMounted] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    panel.current?.focus()
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open || !mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className={clsx(
          'lv-sheet relative flex max-h-[calc(92dvh-var(--lv-safe-top))] w-full flex-col overflow-hidden rounded-t-[24px] bg-lv-panel outline-none md:rounded-[var(--lv-r-panel)]',
          { sm: 'md:max-w-md', md: 'md:max-w-xl', lg: 'md:max-w-3xl', xl: 'md:max-w-5xl' }[size],
        )}
      >
        <div className="flex items-center justify-between gap-4 border-b border-lv-line px-5 py-4 md:px-6">
          <h2 className="min-w-0 truncate text-[18px] font-bold text-lv-text">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="lv-press -mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card hover:text-lv-text">
            <Papicon name="cross" size={20} />
          </button>
        </div>
        <div className={clsx('flex-1 overflow-y-auto px-5 py-5 md:px-6', !footer && 'pb-[calc(20px+env(safe-area-inset-bottom,0px))] md:pb-5')}>{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-lv-line px-5 py-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
