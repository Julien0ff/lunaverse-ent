'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'
import { NAV_GROUPS, SECONDARY_NAV, adminItems } from '@/lib/nav'
import { formatEuros } from '@/lib/format'
import SettingsModal from './SettingsModal'
import NotificationCenter from './NotificationCenter'
import { GroupTitle, NavLink, statusColor } from './navParts'

/** Desktop sidebar (md and up). On mobile the MobileTabBar takes over. */
export default function Sidebar({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname()
  const { profile, roles, signOut } = useAuth()
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const admin = adminItems(roles.map(r => r.name ?? ''))

  return (
    <>
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-[240px] flex-col z-[100] bg-lv-bg">
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <Image src="/logo.png" alt="" width={34} height={34} className="rounded-[10px] flex-shrink-0" />
            <span className="text-[16px] font-extrabold tracking-[-.02em] text-lv-text truncate">LunaVerse</span>
          </Link>
          <NotificationCenter />
        </div>

        <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto no-scrollbar px-3 pb-3 pt-2 space-y-6">
          {NAV_GROUPS.map(group => (
            <div key={group.title} className="space-y-0.5">
              <GroupTitle>{group.title}</GroupTitle>
              {group.items.map(item => (
                <NavLink key={item.href} item={item} pathname={pathname} badge={item.href === '/messages' ? unreadCount : 0} />
              ))}
            </div>
          ))}
          <div className="space-y-0.5 border-t border-lv-line pt-5">
            {SECONDARY_NAV.map(item => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>
          {admin.length > 0 && (
            <div className="space-y-0.5">
              <GroupTitle>Admin</GroupTitle>
              {admin.map(item => (
                <NavLink key={item.href} item={item} pathname={pathname} />
              ))}
            </div>
          )}
        </nav>

        <div className="px-3 pb-4 pt-2">
          {profile ? (
            <Link href="/profile" className="lv-press flex items-center gap-3 p-3 rounded-2xl bg-lv-card hover:bg-lv-card-hover">
              <div className="relative flex-shrink-0">
                <Image
                  src={profile.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                  alt="" width={36} height={36} className="rounded-full object-cover w-9 h-9"
                />
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--lv-card)]"
                  style={{ background: statusColor((profile as { discord_status?: string }).discord_status) }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-lv-text truncate">{profile.username}</p>
                <p className="text-[12px] text-lv-muted truncate">{formatEuros(profile.balance ?? 0)}</p>
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-3 p-3">
              <div className="lv-skeleton w-9 h-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <div className="lv-skeleton h-3 w-24" />
                <div className="lv-skeleton h-2.5 w-16" />
              </div>
            </div>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => setIsSettingsOpen(true)} className="lv-press min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-[13px] text-lv-text-2 hover:text-lv-text hover:bg-[var(--lv-active)]">
              <Papicon name="gears" size={18} /> Paramètres
            </button>
            <button onClick={() => signOut()} className="lv-press min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-[13px] text-lv-text-2 hover:text-lv-negative hover:bg-[var(--lv-active)]">
              <Papicon name="logout" size={18} /> Quitter
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
