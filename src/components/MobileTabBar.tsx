'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'
import { MOBILE_TABS, NAV_GROUPS, SECONDARY_NAV, adminItems, isActive, type NavItem } from '@/lib/nav'
import SettingsModal from './SettingsModal'
import { usePresence } from '@/lib/usePresence'
import { GroupTitle, PRONOTE_URL } from './navParts'

const TAB_HREFS = new Set(MOBILE_TABS.map(t => t.href))
const MORE: NavItem[] = [
  ...NAV_GROUPS.flatMap(g => g.items).filter(i => !TAB_HREFS.has(i.href)),
  ...SECONDARY_NAV,
]

const TILE = 'lv-press flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[18px] bg-lv-card px-1 text-center text-[12px] font-semibold leading-tight text-lv-text-2'

/** One square shortcut in the « Plus » sheet. */
function SheetTile({ item, pathname, onNavigate, index = 0 }: { item: NavItem; pathname: string; onNavigate: () => void; index?: number }) {
  const external = item.external || item.href === 'PRONOTE'
  const active = !external && isActive(pathname, item.href)
  const body = <><Papicon name={item.icon} size={22} className={active ? 'text-[#8f9bff]' : 'text-lv-muted'} /><span className="line-clamp-2">{item.label}</span></>
  const cls = clsx(TILE, 'lv-rise', active && '!bg-[rgba(51,70,255,.22)] !text-lv-text')
  const style = { '--i': Math.min(index, 12) } as React.CSSProperties
  return external
    ? <a href={item.href === 'PRONOTE' ? PRONOTE_URL : item.href} target="_blank" rel="noopener noreferrer" className={cls} style={style} onClick={onNavigate}>{body}</a>
    : <Link href={item.href} className={cls} style={style} aria-current={active ? 'page' : undefined} onClick={onNavigate}>{body}</Link>
}

/** Bottom tab bar for phones: four tabs plus « Plus », which opens a sheet with everything else. */
export default function MobileTabBar({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname()
  const { roles, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const sheet = usePresence(open, 200)
  const closing = sheet.closing ? '' : undefined
  const admin = adminItems(roles.map(r => r.name ?? ''))

  useEffect(() => setOpen(false), [pathname])

  // Lock the page behind the sheet.
  useEffect(() => {
    if (!open) return
    const scrollY = window.scrollY
    const body = document.body.style
    body.position = 'fixed'
    body.top = `-${scrollY}px`
    body.width = '100%'
    return () => {
      body.position = ''
      body.top = ''
      body.width = ''
      window.scrollTo(0, scrollY)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const moreActive = !open && (MORE.concat(admin).some(i => isActive(pathname, i.href)) || pathname === '/profile')

  return (
    <>
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      {sheet.mounted && (
        <div className={clsx('md:hidden fixed inset-0 z-[110]', sheet.closing && 'pointer-events-none')} role="dialog" aria-modal="true" aria-label="Plus">
          <div className="lv-backdrop absolute inset-0 bg-black/60" data-closing={closing} onClick={() => setOpen(false)} />
          <div data-closing={closing} className="lv-dialog absolute left-0 right-0 bottom-[var(--lv-tabbar)] max-h-[calc(100dvh-var(--lv-tabbar)-var(--lv-safe-top)-24px)] overflow-y-auto overscroll-contain rounded-t-[24px] bg-lv-panel border-t border-lv-line px-3 pt-3 pb-4">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-lv-line" />
            <div className="grid grid-cols-3 gap-2">
              {MORE.map((item, i) => <SheetTile key={item.href} item={item} index={i} pathname={pathname} onNavigate={() => setOpen(false)} />)}
            </div>
            {admin.length > 0 && (
              <>
                <div className="mt-5"><GroupTitle>Admin</GroupTitle></div>
                <div className="grid grid-cols-3 gap-2">
                  {admin.map(item => <SheetTile key={item.href} item={item} pathname={pathname} onNavigate={() => setOpen(false)} />)}
                </div>
              </>
            )}
            <div className="mt-5 grid grid-cols-3 gap-2">
              <SheetTile item={{ href: '/profile', label: 'Profil', icon: 'user' }} pathname={pathname} onNavigate={() => setOpen(false)} />
              <button onClick={() => { setOpen(false); setIsSettingsOpen(true) }} className={TILE}>
                <Papicon name="gears" size={22} className="text-lv-muted" /> Paramètres
              </button>
              <button onClick={() => signOut()} className={clsx(TILE, '!text-lv-negative')}>
                <Papicon name="logout" size={22} /> Déconnexion
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-[120] border-t border-lv-line bg-[rgba(20,20,27,.92)] backdrop-blur-xl backdrop-saturate-150"
        style={{ paddingBottom: 'var(--lv-safe-bottom)' }}
      >
        <div className="flex h-[60px] items-stretch justify-around px-1">
          {MOBILE_TABS.map(tab => {
            const active = !open && isActive(pathname, tab.href)
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={clsx('lv-press relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', active ? 'text-lv-text' : 'text-lv-muted')}
              >
                <span className={clsx('relative flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200', active && 'bg-[rgba(51,70,255,.22)]')}>
                  <Papicon name={tab.icon} size={22} className={active ? 'lv-tab-active text-[#8f9bff]' : undefined} />
                  {tab.href === '/messages' && unreadCount > 0 && (
                    <span className="absolute -top-0.5 right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[var(--lv-panel)] bg-[var(--lv-accent)] px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </span>
                {tab.label}
              </Link>
            )
          })}
          <button
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            className={clsx('lv-press flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', open || moreActive ? 'text-lv-text' : 'text-lv-muted')}
          >
            <span className={clsx('flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200', (open || moreActive) && 'bg-[rgba(51,70,255,.22)]')}>
              <Papicon key={open ? 'x' : 'm'} name={open ? 'cross' : 'menu'} size={22} className={clsx('lv-spin-in', (open || moreActive) && 'text-[#8f9bff]')} />
            </span>
            Plus
          </button>
        </div>
      </nav>
    </>
  )
}
