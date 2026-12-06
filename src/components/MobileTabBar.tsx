'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'
import { MOBILE_TABS, NAV_GROUPS, SECONDARY_NAV, adminItems, isActive, type NavItem } from '@/lib/nav'
import SettingsModal from './SettingsModal'
import { GroupTitle, NavLink } from './navParts'

const TAB_HREFS = new Set(MOBILE_TABS.map(t => t.href))
const MORE: NavItem[] = [
  ...NAV_GROUPS.flatMap(g => g.items).filter(i => !TAB_HREFS.has(i.href)),
  ...SECONDARY_NAV,
]

/** Bottom tab bar for phones: four tabs plus « Plus », which opens a sheet with everything else. */
export default function MobileTabBar({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname()
  const { roles, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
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

      {open && (
        <div className="md:hidden fixed inset-0 z-[110]" role="dialog" aria-modal="true" aria-label="Plus">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="lv-sheet absolute left-0 right-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[24px] bg-lv-panel border-t border-lv-line px-3 pt-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-lv-line" />
            {MORE.map(item => (
              <NavLink key={item.href} item={item} pathname={pathname} onNavigate={() => setOpen(false)} />
            ))}
            {admin.length > 0 && (
              <>
                <div className="h-4" />
                <GroupTitle>Admin</GroupTitle>
                {admin.map(item => (
                  <NavLink key={item.href} item={item} pathname={pathname} onNavigate={() => setOpen(false)} />
                ))}
              </>
            )}
            <div className="my-3 mx-3 h-px bg-lv-line" />
            <NavLink item={{ href: '/profile', label: 'Profil', icon: 'user' }} pathname={pathname} onNavigate={() => setOpen(false)} />
            <button onClick={() => { setOpen(false); setIsSettingsOpen(true) }} className="lv-press w-full flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-[14px] text-lv-text-2">
              <Papicon name="gears" size={20} className="text-lv-muted" /> Paramètres
            </button>
            <button onClick={() => signOut()} className="lv-press w-full flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-[14px] text-lv-negative">
              <Papicon name="logout" size={20} /> Déconnexion
            </button>
          </div>
        </div>
      )}

      <nav
        aria-label="Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-[100] flex items-start justify-around bg-lv-panel border-t border-lv-line px-1 pt-1.5"
        style={{ height: 'var(--lv-tabbar)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {MOBILE_TABS.map(tab => {
          const active = !open && isActive(pathname, tab.href)
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={clsx('lv-press relative flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold', active ? 'text-white' : 'text-lv-muted')}
            >
              <Papicon name={tab.icon} size={22} className={active ? 'text-lv-accent' : undefined} />
              {tab.label}
              {tab.href === '/messages' && unreadCount > 0 && (
                <span className="absolute top-1 left-1/2 ml-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--lv-accent)] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
          )
        })}
        <button
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          className={clsx('lv-press flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold', open || moreActive ? 'text-white' : 'text-lv-muted')}
        >
          <Papicon name={open ? 'cross' : 'menu'} size={22} className={open || moreActive ? 'text-lv-accent' : undefined} />
          Plus
        </button>
      </nav>
    </>
  )
}
