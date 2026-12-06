'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import type { CSSProperties } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'
import { formatEuros } from '@/lib/format'

const DiscordIcon = () => (
  <svg viewBox="0 0 127.14 96.36" fill="currentColor" className="w-5 h-5" aria-hidden="true">
    <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.71,32.65-1.82,56.6.48,80.1a105.73,105.73,0,0,0,32.22,16.15,77.7,77.7,0,0,0,6.89-11.11,68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1,105.25,105.25,0,0,0,32.24-16.14C129.38,52.28,124.81,28.53,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z" />
  </svg>
)

const FEATURES: { icon: PapiconName; title: string; text: string }[] = [
  { icon: 'calendar', title: 'Scolarité', text: 'Emploi du temps, devoirs, cantine et absences, synchronisés avec Pronote.' },
  { icon: 'piggy-bank', title: 'Banque', text: 'Ton solde, tes virements, ton salaire et ton daily, en un coup d’œil.' },
  { icon: 'home', title: 'Maison', text: 'Achète, aménage et partage ta maison avec tes colocataires.' },
  { icon: 'sparkles', title: 'Casino', text: 'Tente ta chance avec tes euros LunaVerse. Avec modération.' },
  { icon: 'text-bubble', title: 'Messages et réseau', text: 'Discute en privé, publie et suis la vie du serveur.' },
  { icon: 'card', title: 'Boutique', text: 'Snacks, boissons et objets exclusifs, payés avec ton compte.' },
]

const ERRORS: Record<string, string> = {
  unauthenticated: 'Tu dois être connecté pour accéder à cette page.',
  auth_failed: 'Échec de la connexion. Réessaie.',
}

const rise = (i: number) => ({ '--i': i }) as CSSProperties

export default function LandingPage() {
  const { user, loading, signIn } = useAuth()
  const router = useRouter()
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get('error')
    if (err) setErrorMessage(ERRORS[err] ?? 'Une erreur est survenue lors de la connexion.')
  }, [])

  useEffect(() => {
    if (!loading && user) router.push('/dashboard')
  }, [user, loading, router])

  const handleSignIn = async () => {
    setIsSigningIn(true)
    try {
      await signIn()
    } catch {
      setIsSigningIn(false)
      setErrorMessage('Échec de la connexion. Réessaie.')
    }
  }

  // The global LoadingScreen covers the page while auth resolves.
  if (loading) return <div className="min-h-screen bg-lv-bg" />

  const cta = (
    <button
      onClick={handleSignIn}
      disabled={isSigningIn}
      className="lv-press inline-flex min-h-[52px] items-center justify-center gap-3 rounded-[16px] px-6 text-[16px] font-bold text-white disabled:opacity-70"
      style={{ background: 'var(--lv-gradient)' }}
      id="discord-login-btn"
    >
      {isSigningIn ? (
        <>
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
          Connexion…
        </>
      ) : (
        <>
          <DiscordIcon /> Se connecter avec Discord
        </>
      )}
    </button>
  )

  return (
    <div className="min-h-screen bg-lv-bg text-lv-text">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
        <div className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="" width={36} height={36} className="rounded-[10px]" priority />
          <span className="text-[17px] font-extrabold tracking-[-.02em]">LunaVerse</span>
        </div>
        <button
          onClick={handleSignIn}
          disabled={isSigningIn}
          className="lv-press min-h-[44px] rounded-[14px] bg-lv-card px-4 text-[14px] font-semibold text-lv-text hover:bg-lv-card-hover"
        >
          Connexion
        </button>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 md:px-8 md:pt-16 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <p className="lv-rise inline-flex items-center gap-2 rounded-full bg-lv-card px-3 py-1.5 text-[13px] font-semibold text-lv-accent" style={rise(0)}>
              <Papicon name="sparkles" size={16} /> ENT officiel du serveur RP LunaVerse
            </p>
            <h1 className="lv-rise mt-5 text-[40px] font-extrabold leading-[1.02] tracking-[-.045em] md:text-[64px]" style={rise(1)}>
              Ta vie à LunaVerse,
              <br />
              <span className="text-lv-accent">au même endroit.</span>
            </h1>
            <p className="lv-rise mt-5 max-w-[34rem] text-[17px] leading-relaxed text-lv-text-2" style={rise(2)}>
              Cours, devoirs, cantine, banque, maison et messages : tout ce qui compte sur le serveur, dans un espace simple et rapide.
            </p>

            <div className="lv-rise mt-8 flex flex-col items-start gap-3" style={rise(3)}>
              {errorMessage && (
                <p role="alert" className="flex items-center gap-2 rounded-[14px] bg-[rgba(255,138,138,.12)] px-4 py-3 text-[14px] font-semibold text-lv-negative">
                  <Papicon name="cross" size={16} /> {errorMessage}
                </p>
              )}
              {cta}
              <p className="flex items-center gap-2 text-[13px] text-lv-muted">
                <Papicon name="user" size={16} /> Réservé aux membres avec un rôle RP autorisé
              </p>
            </div>
          </div>

          {/* Product preview, decorative */}
          <div aria-hidden="true" className="relative mx-auto w-full max-w-[440px]">
            <div className="lv-rise rounded-[var(--lv-r-card)] p-6 text-white shadow-[0_30px_80px_-20px_rgba(51,70,255,.45)]" style={{ ...rise(2), background: 'var(--lv-gradient)' }}>
              <p className="text-[14px] font-semibold text-white/80">Solde</p>
              <p className="mt-1 text-[44px] font-extrabold tracking-[-.04em]">{formatEuros(28030)}</p>
              <div className="mt-4 flex gap-2">
                <span className="lv-chip">Daily disponible</span>
                <span className="lv-chip">{formatEuros(50, { sign: true })}</span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="lv-card lv-rise" style={rise(3)}>
                <p className="flex items-center gap-2 text-[13px] font-semibold text-lv-text-2"><Papicon name="calendar" size={16} className="text-lv-accent" /> Prochain cours</p>
                <p className="mt-2 text-[20px] font-extrabold tracking-[-.02em]">Histoire</p>
                <p className="text-[13px] text-lv-muted">14:00 – 15:00</p>
              </div>
              <div className="lv-card lv-rise" style={rise(4)}>
                <p className="flex items-center gap-2 text-[13px] font-semibold text-lv-text-2"><Papicon name="cutlery" size={16} className="text-lv-accent" /> Menu</p>
                <p className="mt-2 text-[15px] font-semibold">Lasagnes</p>
                <p className="text-[13px] text-lv-muted">Tarte aux pommes</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20 md:px-8" aria-labelledby="features-title">
          <h2 id="features-title" className="mb-6 text-[24px] font-extrabold tracking-[-.03em] md:text-[28px]">
            Tout l’ENT, sans détour
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <div key={f.title} className="lv-card lv-rise" style={rise(i)}>
                <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--lv-active)] text-lv-accent">
                  <Papicon name={f.icon} size={22} />
                </div>
                <h3 className="mt-4 text-[16px] font-bold">{f.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-lv-muted">{f.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-col items-start gap-4 rounded-[var(--lv-r-panel)] bg-lv-panel p-6 md:flex-row md:items-center md:justify-between md:p-8">
            <div>
              <p className="text-[20px] font-extrabold tracking-[-.02em]">Prêt à entrer ?</p>
              <p className="mt-1 text-[14px] text-lv-muted">Connecte ton compte Discord du serveur, on s’occupe du reste.</p>
            </div>
            {cta}
          </div>
        </section>
      </main>

      <footer className="border-t border-lv-line py-6 text-center text-[13px] text-lv-muted">
        © {new Date().getFullYear()} LunaVerse ENT · Serveur RP Discord
      </footer>
    </div>
  )
}
