'use client'

import { useState, useEffect } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import Link from 'next/link'
import clsx from 'clsx'

export default function EntretiensListPage() {
  const { t } = useLanguage()
  const [interviews, setInterviews] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'phase1' | 'phase2'>('phase1')

  const fetchInterviews = async () => {
    try {
      const res = await fetch('/api/admin/interviews')
      if (res.ok) {
        const data = await res.json()
        setInterviews(data.interviews || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInterviews()
  }, [])

  const handleCreate = async () => {
    // We could open a modal here, but for now let's just create a draft and redirect to it
    try {
      const res = await fetch('/api/admin/interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate_discord_id: '',
          rp_firstname: '',
          rp_lastname: '',
          target_role: 'Professeur' // default
        })
      })
      if (res.ok) {
        const data = await res.json()
        window.location.href = `/admin/entretiens/${data.interview.id}`
      } else {
        const errText = await res.text()
        console.error('[Interviews POST 500 Error]', errText)
        alert('Erreur: ' + errText)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const STATUS: Record<string, { label: string; tone: 'positive' | 'negative' | 'accent' | 'warning' | 'neutral' }> = {
    accepted: { label: 'Accepté', tone: 'positive' },
    refused: { label: 'Refusé', tone: 'negative' },
    scheduled: { label: 'Planifié', tone: 'accent' },
    pending: { label: 'À analyser', tone: 'warning' },
  }
  const phase1Interviews = interviews.filter(i => ['pending', 'draft'].includes(i.status))
  const phase2Interviews = interviews.filter(i => ['scheduled', 'accepted', 'refused'].includes(i.status))
  const displayedInterviews = activeTab === 'phase1' ? phase1Interviews : phase2Interviews

  return (
    <div>
      <PageHeader
        title="Entretiens"
        subtitle="Candidatures et entretiens des professeurs, surveillants et autres postes."
        actions={<button onClick={handleCreate} className="btn btn-primary"><Papicon name="plus" size={18} /> Nouvel entretien</button>}
      />
      <Tabs
        label="Phase"
        className="mb-5"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'phase1', label: 'Dossiers à analyser', count: phase1Interviews.length },
          { id: 'phase2', label: 'Entretiens oraux', count: phase2Interviews.length },
        ]}
      />
      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[72px] rounded-[18px]" />)}</div>
      ) : displayedInterviews.length === 0 ? (
        <EmptyBlock icon="user" title="Aucun dossier dans cette phase" />
      ) : (
        <ul className="space-y-2">
          {displayedInterviews.map((inv, i) => {
            const hasPendingReschedule = Array.isArray(inv.reschedule_requests) && inv.reschedule_requests.some((r: any) => r.status === 'pending')
            const st = STATUS[inv.status] ?? { label: 'Brouillon', tone: 'neutral' as const }
            const name = inv.profile?.nickname_rp || `${inv.rp_firstname} ${inv.rp_lastname}`.trim() || 'Inconnu'
            return (
              <li key={inv.id} className="lv-rise" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
                <Link href={`/admin/entretiens/${inv.id}`} className="lv-press flex min-h-[72px] items-center gap-3 rounded-[18px] bg-lv-card px-4 py-3 hover:bg-lv-card-hover">
                  {inv.profile?.avatar_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={inv.profile.avatar_url} alt="" className="h-10 w-10 flex-shrink-0 rounded-full object-cover" />
                    : <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--lv-active)] text-[14px] font-bold text-lv-text-2">{(inv.profile?.username?.[0] || inv.rp_firstname?.[0] || '?').toUpperCase()}</span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-lv-text">{name}</span>
                      <Badge>{inv.target_role}</Badge>
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {hasPendingReschedule && <Badge tone="warning"><Papicon name="clock" size={12} /> Report demandé</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] text-lv-muted">
                      Créé le {new Date(inv.created_at).toLocaleDateString('fr-FR')}
                      {inv.scheduled_at && <> · <span className="text-lv-text-2">RDV le {new Date(inv.scheduled_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span></>}
                    </p>
                  </div>
                  <Papicon name="chevron-right" size={18} className="text-lv-muted" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
