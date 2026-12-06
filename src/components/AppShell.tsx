'use client'

import { usePathname, useRouter } from 'next/navigation'
import clsx from 'clsx'
import Sidebar from '@/components/Sidebar'
import NotificationCenter from '@/components/NotificationCenter'
import MobileTabBar from '@/components/MobileTabBar'
import LoadingScreen from '@/components/LoadingScreen'
import { useAuth } from '@/context/AuthContext'
import { useEffect, useState, useCallback } from 'react'
import NotificationToast from '@/components/NotificationToast'
import OnboardingTutorial from '@/components/OnboardingTutorial'
import { supabase } from '@/lib/supabase'

const PUBLIC_PATHS = ['/', '/unauthorized', '/recrutement']

export default function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname()
    const router = useRouter()
    const isPublic = PUBLIC_PATHS.includes(pathname)
    const { profile, roles, loading, ready } = useAuth()
    const [notif, setNotif] = useState<{ senderName: string; message: string; avatarUrl?: string } | null>(null)
    const [showOnboarding, setShowOnboarding] = useState(false)
    const [unreadCount, setUnreadCount] = useState(0)

    // Unread messages badge (sidebar + mobile tab bar), polled every 30 s.
    useEffect(() => {
        if (isPublic || !profile?.id) return
        const checkUnread = async () => {
            try {
                const res = await fetch('/api/messages/unread')
                if (!res.ok) {
                    console.error('[Unread API Error]', await res.text())
                } else {
                    const data = await res.json()
                    setUnreadCount(data.count || 0)
                }
            } catch (e) {
                console.error('[Unread Fetch Error]', e)
            }
        }
        checkUnread()
        const int = setInterval(checkUnread, 30000)
        return () => clearInterval(int)
    }, [isPublic, profile?.id])

    // Show onboarding when profile has first_connection = true
    useEffect(() => {
        if (ready && profile?.first_connection === true && !isPublic) {
            setShowOnboarding(true)
        }
    }, [ready, profile?.first_connection, isPublic])

    const handleOnboardingComplete = useCallback(() => {
        setShowOnboarding(false)
    }, [])

    useEffect(() => {
        // Wait until AuthContext has fully loaded both profile and roles
        if (!ready || isPublic) return

        const superAdminId = process.env.NEXT_PUBLIC_ADMIN_DISCORD_ID
        const isSuperAdmin = !!superAdminId && profile?.discord_id === superAdminId
        const isAdminByRole = roles.some(r => r.name === 'admin')
        const hasAccess = isSuperAdmin || isAdminByRole || roles.some(r => r.can_connect)

        console.log(`[AppShell] discord_id=${profile?.discord_id} roles=[${roles.map(r => r.name).join(',')}] hasAccess=${hasAccess}`)

        if (!hasAccess && profile) {
            router.replace('/unauthorized')
        }
    }, [pathname, isPublic, ready, profile, roles, router])

    // Global heartbeat
    useEffect(() => {
        if (!profile?.id) return

        const heartbeat = async () => {
            await fetch('/api/profile/update', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ last_seen_at: new Date().toISOString() })
            })
        }

        heartbeat()
        const interval = setInterval(heartbeat, 2 * 60 * 1000) // Every 2 mins
        return () => clearInterval(interval)
    }, [profile?.id])

    // Real-time PM listener
    useEffect(() => {
        if (!profile?.id) return

        const channel = supabase
            .channel(`pm-notifications-${profile.id}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'messages',
                    filter: `receiver_id=eq.${profile.id}`
                },
                async (payload) => {
                    // Don't show if on the message page for THAT friend
                    if (pathname === '/messages') return

                    const { data: sender } = await supabase
                        .from('profiles')
                        .select('username, avatar_url')
                        .eq('id', payload.new.sender_id)
                        .single()
                    
                    if (sender) {
                        setNotif({
                            senderName: sender.username,
                            message: payload.new.content,
                            avatarUrl: sender.avatar_url
                        })
                    }
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [profile?.id, pathname])

    const isMessages = pathname === '/messages'
    const isBleed = ['/impots', '/casino'].some(p => pathname.startsWith(p))

    // Show loading screen until auth is fully ready
    if (isPublic || loading || !ready) {
        return (
            <>
                <LoadingScreen />
                {children}
            </>
        )
    }

    return (
        <>
            <LoadingScreen />
            {/* Layout: fixed sidebar on desktop, page panel, tab bar on mobile */}
            <div className="min-h-screen bg-lv-bg">
                <Sidebar unreadCount={unreadCount} />

                <main
                    className={clsx(
                        "md:ml-[240px] md:p-3 min-w-0 overflow-x-hidden",
                        isMessages ? "h-[calc(100dvh-var(--lv-tabbar))] md:h-screen" : "min-h-[100dvh] pb-[var(--lv-tabbar)] md:pb-3"
                    )}
                >
                    <div className={clsx(
                        "relative bg-lv-panel md:rounded-[var(--lv-r-panel)] min-w-0",
                        isMessages ? "h-full overflow-hidden" : "min-h-[calc(100dvh-var(--lv-tabbar))] md:min-h-[calc(100dvh-24px)]",
                        isMessages ? "" : isBleed ? "px-0 sm:px-4 md:px-10 pt-16 pb-0 md:py-9" : "px-4 pt-16 pb-8 md:px-10 md:py-9"
                    )}>
                        {/* Mobile: the bell sits at the top-right of the page panel (no header bar). */}
                        {!isMessages && (
                            <div className="md:hidden absolute top-3 right-3 z-[80]">
                                <NotificationCenter />
                            </div>
                        )}
                        <div className={clsx(isMessages ? "w-full h-full" : "max-w-6xl mx-auto")}>
                            {children}
                        </div>
                    </div>
                </main>

                <MobileTabBar unreadCount={unreadCount} />
                {notif && (
                  <NotificationToast 
                    {...notif} 
                    onClose={() => setNotif(null)} 
                  />
                )}
                {showOnboarding && (
                  <OnboardingTutorial onComplete={handleOnboardingComplete} />
                )}
            </div>
        </>
    )
}
