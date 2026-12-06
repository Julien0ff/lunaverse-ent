'use client'

import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { formatEuros } from '@/lib/format'
import { useState, useEffect } from 'react'
import clsx from 'clsx'

const COURSES = [
  { key: 'starter', label: 'Entrée' },
  { key: 'main', label: 'Plat' },
  { key: 'side', label: 'Accompagnement' },
  { key: 'dessert', label: 'Dessert' },
  { key: 'drink', label: 'Boisson' },
] as const

const lines = (text: string) =>
  text.split('\n').map(l => l.trim()).filter(Boolean).map(l => (l.startsWith('-') ? l.slice(1).trim() : l))

/** The dishes of one menu as label → lines. */
function MenuCourses({ menu, large }: { menu: any; large?: boolean }) {
  return (
    <dl className={clsx('grid gap-x-6 gap-y-4', large ? 'sm:grid-cols-2 xl:grid-cols-3' : 'sm:grid-cols-2')}>
      {COURSES.filter(c => menu[c.key]).map(c => (
        <div key={c.key} className="min-w-0">
          <dt className="text-[12px] font-semibold uppercase tracking-[.08em] text-lv-muted">{c.label}</dt>
          <dd className={clsx('mt-1 space-y-0.5 [overflow-wrap:anywhere]', c.key === 'main' ? 'font-bold text-lv-text' : 'font-semibold text-lv-text-2', large && c.key === 'main' ? 'text-[20px]' : 'text-[15px]')}>
            {lines(menu[c.key]).map((l, i) => <p key={i}>{l}</p>)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export default function Cantine() {
  const { profile, roles, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const [loading, setLoading] = useState(false)
  const [purchasing, setPurchasing] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activeMenu, setActiveMenu] = useState<any>(null)
  const [upcomingMenus, setUpcomingMenus] = useState<any[]>([])
  
  const fetchMenu = async () => {
    try {
      const r = await fetch('/api/cantine/menu')
      if (r.ok) {
        const data = await r.json()
        setActiveMenu(data.active)
        setUpcomingMenus(data.menus.filter((m: any) => m.id !== data.active?.id))
      }
    } catch(e) {}
  }

  useEffect(() => {
    fetchMenu()
    const int = setInterval(fetchMenu, 30000)
    return () => clearInterval(int)
  }, [])
  
  const hasSubscription = profile?.canteen_subscription === 'weekly' || profile?.canteen_subscription === 'monthly'

  const mainRoleName = roles?.find(r => r.name.toLowerCase() !== 'admin')?.name || 'Étudiant'
  
  const handleSubscribe = async (type: 'weekly' | 'monthly') => {
    if (!profile?.id || purchasing) return
    setPurchasing(true)
    setErrorMsg(null)

    try {
      const response = await fetch('/api/cantine/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type })
      })
      const data = await response.json()
      if (response.ok) {
        await refreshProfile()
      } else {
        setErrorMsg(data.error || t('cantine_page.sub_error'))
        setTimeout(() => setErrorMsg(null), 4000)
      }
    } catch (e) {
      setErrorMsg(t('cantine_page.connection_error'))
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setPurchasing(false)
    }
  }

  const isCurrentlyServing = () => {
    if (!activeMenu) return false
    const now = new Date()
    // Compare only if it's the right day
    const menuDate = new Date(activeMenu.menu_date)
    if (menuDate.toDateString() !== now.toDateString()) return false

    const [hStart, mStart] = activeMenu.time_start.split(':').map(Number)
    const [hEnd, mEnd] = activeMenu.time_end.split(':').map(Number)
    
    const start = new Date(now)
    start.setHours(hStart, mStart, 0)
    
    const end = new Date(now)
    end.setHours(hEnd, mEnd, 0)
    
    return now >= start && now <= end
  }

  const handleUnsubscribe = async () => {
    if (!profile?.id || purchasing) return
    setPurchasing(true)
    setErrorMsg(null)

    try {
      const response = await fetch('/api/cantine/unsubscribe', {
        method: 'POST',
      })
      const data = await response.json()
      if (response.ok) {
        await refreshProfile()
      } else {
        setErrorMsg(data.error || t('cantine_page.unsub_error'))
        setTimeout(() => setErrorMsg(null), 4000)
      }
    } catch (e) {
      setErrorMsg(t('cantine_page.connection_error'))
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setPurchasing(false)
    }
  }

  const PLANS = [
    { id: 'weekly' as const, name: t('cantine_page.weekly_pass'), desc: t('cantine_page.weekly_desc'), price: 45 },
    { id: 'monthly' as const, name: t('cantine_page.monthly_pass'), desc: t('cantine_page.monthly_desc'), price: 140 },
  ]
  const serving = isCurrentlyServing()

  return (
    <div>
      <PageHeader
        title={t('cantine_page.title')}
        subtitle={t('cantine_page.subtitle')}
        actions={hasSubscription ? <Badge tone="positive"><Papicon name="check" size={14} /> {t('cantine_page.active_sub')}</Badge> : undefined}
      />

      {errorMsg && (
        <p role="alert" className="mb-4 rounded-[14px] bg-[rgba(255,138,138,.12)] px-4 py-3 text-[14px] font-semibold text-lv-negative">{errorMsg}</p>
      )}

      {activeMenu ? (
        <Card index={0} className="mb-4 md:p-7">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex flex-wrap gap-2">
                <Badge tone={serving ? 'positive' : 'neutral'}>
                  {serving && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  {serving ? t('cantine_page.service_ongoing') : t('cantine_page.service_ended')}
                </Badge>
              </div>
              <h2 className="text-[24px] font-extrabold tracking-[-.03em] text-lv-text">{t('cantine_page.daily_menu')}</h2>
            </div>
            <p className="inline-flex items-center gap-2 rounded-[14px] bg-[var(--lv-active)] px-3 py-2 text-[14px] font-semibold text-lv-text">
              <Papicon name="clock" size={16} className="text-lv-accent" />
              {activeMenu.time_start.slice(0, 5)} – {activeMenu.time_end.slice(0, 5)}
            </p>
          </div>
          <MenuCourses menu={activeMenu} large />
          {activeMenu.note && (
            <p className="mt-5 flex items-start gap-2 border-t border-lv-line pt-4 text-[14px] text-lv-text-2">
              <Papicon name="info" size={16} className="mt-0.5 flex-shrink-0 text-lv-muted" /> {activeMenu.note}
            </p>
          )}
        </Card>
      ) : (
        <Card index={0} className="mb-4">
          <p className="flex items-center gap-3 text-[14px] text-lv-muted"><Papicon name="cutlery" size={20} /> Pas de service en ce moment.</p>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
        {/* Meal pass */}
        <section className="lv-rise lv-money flex flex-col gap-4" style={{ '--i': 1 } as React.CSSProperties}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-white/75">Carte de cantine</p>
              <p className="text-[20px] font-extrabold tracking-[-.02em] [overflow-wrap:anywhere]">{t('cantine_page.card').replace('{role}', mainRoleName)}</p>
            </div>
            <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-[14px] bg-white text-[#000044]">
              <Papicon name="qr-code" size={36} />
            </span>
          </div>
          <p className="font-mono text-[14px] tracking-[.18em] text-white/85">{profile?.discord_id || '0000000000'}</p>
          <div className="mt-auto">
            {hasSubscription ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="lv-chip"><Papicon name="check" size={14} /> {t('cantine_page.meal_pass_active')}</span>
                <button onClick={handleUnsubscribe} disabled={purchasing} className="min-h-[44px] text-[13px] font-semibold text-white/80 underline underline-offset-4 hover:text-white">
                  {t('cantine_page.cancel_sub')}
                </button>
              </div>
            ) : (
              <span className="lv-chip">{t('cantine_page.no_sub')}</span>
            )}
          </div>
        </section>

        {/* Plans */}
        <div className="space-y-3">
          <h2 className="px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">{t('cantine_page.sub_options')}</h2>
          {PLANS.map((plan, i) => {
            const current = profile?.canteen_subscription === plan.id
            return (
              <Card key={plan.id} index={2 + i} className={clsx('flex flex-wrap items-center gap-4', current && 'ring-2 ring-[var(--lv-accent)]')}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[16px] font-bold text-lv-text">{plan.name}</h3>
                    {current && <Badge tone="accent">{t('cantine_page.current')}</Badge>}
                  </div>
                  <p className="mt-0.5 text-[13px] text-lv-muted">{plan.desc}</p>
                </div>
                <p className="text-[22px] font-extrabold tracking-[-.03em] text-lv-text">{formatEuros(plan.price)}</p>
                {!hasSubscription ? (
                  <button onClick={() => handleSubscribe(plan.id)} disabled={purchasing} className="btn btn-primary">
                    {purchasing ? t('cantine_page.loading') : t('cantine_page.subscribe')}
                  </button>
                ) : !current ? (
                  <button onClick={() => handleSubscribe(plan.id)} disabled={purchasing} className="btn btn-ghost">
                    {t('cantine_page.change')}
                  </button>
                ) : null}
              </Card>
            )
          })}
          <p className="flex items-start gap-2 px-1 text-[13px] text-lv-muted">
            <Papicon name="info" size={16} className="mt-0.5 flex-shrink-0" /> {t('cantine_page.qr_tip')}
          </p>
        </div>
      </div>

      {upcomingMenus.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">{t('cantine_page.upcoming_menus')}</h2>
          <ul className="space-y-3">
            {upcomingMenus.map((m: any, i: number) => {
              const d = new Date(m.menu_date)
              return (
                <li key={m.id} className="lv-rise flex flex-col gap-4 rounded-[var(--lv-r-card)] bg-lv-card p-5 sm:flex-row" style={{ '--i': i } as React.CSSProperties}>
                  <div className="flex items-center gap-3 sm:w-36 sm:flex-shrink-0 sm:flex-col sm:items-start sm:gap-0">
                    <p className="text-[12px] font-semibold uppercase tracking-[.08em] text-lv-accent">{d.toLocaleDateString('fr-FR', { weekday: 'long' })}</p>
                    <p className="text-[32px] font-extrabold leading-none tracking-[-.04em] text-lv-text">{d.getDate()}</p>
                    <p className="text-[13px] capitalize text-lv-muted">{d.toLocaleDateString('fr-FR', { month: 'long' })}</p>
                    <p className="ml-auto text-[13px] text-lv-text-2 sm:ml-0 sm:mt-2">{m.time_start.slice(0, 5)} – {m.time_end.slice(0, 5)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <MenuCourses menu={m} />
                    {m.note && <p className="mt-3 text-[13px] text-lv-muted">{m.note}</p>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
