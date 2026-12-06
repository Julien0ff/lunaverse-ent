'use client'

import Image from 'next/image'
import { useAuth } from '@/context/AuthContext'

/** Full-screen cover while auth resolves. Redirects are handled by middleware.ts and AppShell. */
export default function LoadingScreen() {
  const { loading } = useAuth()
  if (!loading) return null

  return (
    <div
      className="fixed inset-0 z-[999] flex flex-col items-center justify-center gap-6 bg-lv-bg"
      role="status"
      aria-live="polite"
    >
      <div className="lv-loader-logo relative">
        <div className="absolute -inset-6 rounded-full opacity-60 blur-2xl" style={{ background: 'var(--lv-gradient)' }} aria-hidden="true" />
        <Image src="/logo.png" alt="" width={72} height={72} priority className="relative rounded-[20px]" />
      </div>
      <div className="text-center">
        <p className="text-[20px] font-extrabold tracking-[-.02em] text-lv-text">LunaVerse</p>
        <p className="mt-1 text-[13px] text-lv-muted">Chargement de ton espace…</p>
      </div>
      <div className="h-1 w-40 overflow-hidden rounded-full bg-lv-card" aria-hidden="true">
        <div className="lv-loader-bar h-full w-1/3 rounded-full" style={{ background: 'var(--lv-gradient)' }} />
      </div>
    </div>
  )
}
