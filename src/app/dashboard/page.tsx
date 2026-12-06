'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/context/AuthContext'
import { Card } from '@/components/ui/Card'
import { MoneyCard } from '@/components/ui/MoneyCard'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { Amount } from '@/components/ui/Amount'
import { Papicon } from '@/components/icons/Papicon'
import {
  forStudentClass, greeting, homeworkSubtitle, nextLesson, pickMenu, upcomingHomework,
  type Course, type Homework, type MenuItem,
} from '@/lib/dashboard-data'

interface Transaction {
  id: string
  amount: number
  description: string
  created: string
  type: string
}

const DAILY_AMOUNT = 50
const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']

const plain = (s: string) => s.replace(/\*\*/g, '')
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })

function CardTitle({ icon, title, href }: { icon: Parameters<typeof Papicon>[0]['name']; title: string; href?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-lv-text">
        <Papicon name={icon} size={18} className="text-lv-accent" /> {title}
      </h2>
      {href && (
        <Link href={href} aria-label={`Voir ${title}`} className="lv-press -m-2 p-2 text-lv-muted hover:text-lv-text">
          <Papicon name="chevron-right" size={18} />
        </Link>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { profile, refreshProfile } = useAuth()
  const [now] = useState(() => new Date())
  const [transactions, setTransactions] = useState<Transaction[] | null>(null)
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [homeworks, setHomeworks] = useState<Homework[] | null>(null)
  const [menu, setMenu] = useState<{ items: MenuItem[] } | null | undefined>(undefined)
  const [claiming, setClaiming] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadTransactions = async () => {
    try {
      const r = await fetch('/api/bank/transactions')
      const d = r.ok ? await r.json() : { items: [] }
      setTransactions((d.items ?? []).slice(0, 3))
    } catch {
      setTransactions([])
    }
  }

  useEffect(() => {
    if (!profile?.id) return
    const json = (url: string) => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null)
    loadTransactions()
    json('/api/edt').then(d => setCourses(forStudentClass<Course>(d?.courses ?? [], d?.studentClass)))
    json('/api/devoirs').then(d => setHomeworks(forStudentClass<Homework>(d?.homeworks ?? [], d?.studentClass)))
    json('/api/cantine/menu').then(d => setMenu(pickMenu(d, now)))
  }, [profile?.id, now])

  const canClaimDaily = () => {
    if (!profile?.last_daily) return true
    return Date.now() - new Date(profile.last_daily).getTime() >= 24 * 60 * 60 * 1000
  }

  const handleClaimDaily = async () => {
    setClaiming(true)
    setMessage(null)
    try {
      const response = await fetch('/api/bank/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'daily' }),
      })
      const data = await response.json()
      if (response.ok) {
        setMessage({ type: 'success', text: 'Récompense récupérée ! (+50 €)' })
        await refreshProfile()
        await loadTransactions()
      } else {
        setMessage({ type: 'error', text: data.error || 'Une erreur est survenue' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Erreur de connexion' })
    } finally {
      setClaiming(false)
      setTimeout(() => setMessage(null), 4000)
    }
  }

  const lesson = useMemo(() => (courses ? nextLesson(courses, now) : null), [courses, now])
  const allUpcoming = useMemo(() => (homeworks ? upcomingHomework(homeworks, now, Infinity) : []), [homeworks, now])
  const name = profile?.nickname_rp || profile?.username || ''
  const dateLabel = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const daily = canClaimDaily()

  return (
    <div>
      <PageHeader
        title={`${greeting(now)}${name ? `, ${name}` : ''}`}
        subtitle={
          <>
            <span className="capitalize">{dateLabel}</span>
            {homeworks && <> · {homeworkSubtitle(allUpcoming.length)}</>}
          </>
        }
      />

      {message && (
        <p
          role="status"
          className={`mb-4 rounded-[14px] px-4 py-3 text-[14px] font-semibold ${message.type === 'success' ? 'bg-[rgba(126,224,168,.12)] text-lv-positive' : 'bg-[rgba(255,138,138,.12)] text-lv-negative'}`}
        >
          {message.text}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MoneyCard
          className="lg:col-span-2"
          index={0}
          href="/bank"
          label="Solde"
          amount={profile?.balance ?? 0}
          chips={daily ? ['Daily disponible'] : []}
          actions={
            daily ? (
              <button
                onClick={handleClaimDaily}
                disabled={claiming}
                className="lv-press min-h-[44px] rounded-[14px] bg-white px-5 text-[14px] font-bold text-[#000044] disabled:opacity-60"
              >
                {claiming ? 'Récupération…' : `Récupérer le daily · ${DAILY_AMOUNT} €`}
              </button>
            ) : (
              <span className="text-[13px] text-white/75">Daily déjà récupéré aujourd’hui</span>
            )
          }
        />

        <Card index={1} href="/edt">
          <CardTitle icon="calendar" title="Prochain cours" />
          {courses === null ? (
            <div className="space-y-2"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
          ) : lesson ? (
            <div className="min-w-0">
              <p className="text-[22px] font-extrabold tracking-[-.02em] text-lv-text [overflow-wrap:anywhere]">{lesson.subject}</p>
              <p className="mt-1 text-[14px] text-lv-text-2">
                {lesson.day_of_week !== now.getDay() && `${DAYS[lesson.day_of_week]} · `}
                {lesson.start_time.slice(0, 5)} – {lesson.end_time.slice(0, 5)}
              </p>
              <p className="mt-1 text-[13px] text-lv-muted truncate">
                {[lesson.room && `Salle ${lesson.room}`, lesson.teacher_name].filter(Boolean).join(' · ')}
              </p>
            </div>
          ) : (
            <EmptyState icon="calendar" text="Aucun cours prévu cette semaine" />
          )}
        </Card>

        <Card index={2}>
          <CardTitle icon="tasks" title="Devoirs" href="/devoirs" />
          {homeworks === null ? (
            <div className="space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          ) : allUpcoming.length ? (
            <ul className="space-y-3">
              {allUpcoming.slice(0, 2).map((h, i) => (
                <li key={i} className="min-w-0">
                  <p className="text-[14px] font-semibold text-lv-text truncate">{h.subject}</p>
                  <p className="text-[13px] text-lv-muted truncate">
                    {h.title ? `${h.title} · ` : ''}pour {dayLabel(h.due_date)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="check" text="Aucun devoir à venir" />
          )}
        </Card>

        <Card index={3}>
          <CardTitle icon="cutlery" title="Menu du jour" href="/cantine" />
          {menu === undefined ? (
            <div className="space-y-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>
          ) : menu ? (
            <ul className="space-y-2">
              {menu.items.map(item => (
                <li key={item.kind} className="flex gap-3 text-[14px] min-w-0">
                  <span className="w-16 flex-shrink-0 text-lv-muted">{item.kind}</span>
                  <span className="text-lv-text [overflow-wrap:anywhere]">{item.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="cutlery" text="Pas de menu aujourd’hui" />
          )}
        </Card>

        <Card index={4}>
          <CardTitle icon="piggy-bank" title="Activité" href="/bank" />
          {transactions === null ? (
            <div className="space-y-3"><Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
          ) : transactions.length ? (
            <ul className="space-y-3">
              {transactions.map(tx => (
                <li key={tx.id} className="flex items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0">
                    <p className="text-[14px] text-lv-text truncate">{plain(tx.description)}</p>
                    <p className="text-[12px] text-lv-muted">{dayLabel(tx.created)}</p>
                  </div>
                  <Amount
                    value={tx.amount}
                    sign
                    className={`flex-shrink-0 text-[14px] font-bold ${tx.amount > 0 ? 'text-lv-positive' : 'text-lv-text'}`}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="piggy-bank" text="Aucune transaction pour l’instant" />
          )}
        </Card>
      </div>
    </div>
  )
}
