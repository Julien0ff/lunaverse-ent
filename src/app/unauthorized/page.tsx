'use client'

import Image from 'next/image'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'

export default function UnauthorizedPage() {
  const { signOut, user } = useAuth()
  const name = user?.user_metadata?.custom_claims?.global_name || user?.user_metadata?.full_name || user?.email || 'Inconnu'

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-lv-bg p-4">
      <div className="lv-rise w-full max-w-md rounded-[var(--lv-r-panel)] bg-lv-panel p-6 text-center md:p-8">
        <Image src="/logo.png" alt="LunaVerse" width={48} height={48} className="mx-auto rounded-[14px]" priority />
        <span className="mx-auto mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-[rgba(255,138,138,.12)] text-lv-negative">
          <Papicon name="lock" size={28} />
        </span>
        <h1 className="mt-4 text-[26px] font-extrabold tracking-[-.03em] text-lv-text">Accès refusé</h1>
        <p className="mt-2 text-[15px] text-lv-text-2">Ton compte Discord n’a aucun rôle autorisé à accéder à l’ENT LunaVerse.</p>

        <div className="mt-6 rounded-[16px] bg-lv-card px-4 py-3 text-left">
          <p className="text-[12px] text-lv-muted">Connecté en tant que</p>
          <p className="truncate text-[15px] font-semibold text-lv-text">{name}</p>
        </div>
        <p className="mt-3 text-[13px] text-lv-muted">Si c’est une erreur, demande un rôle à l’administration sur le serveur Discord.</p>

        <button onClick={() => signOut()} className="btn btn-ghost mt-6 w-full">
          <Papicon name="logout" size={18} /> Se déconnecter
        </button>
      </div>
    </main>
  )
}
