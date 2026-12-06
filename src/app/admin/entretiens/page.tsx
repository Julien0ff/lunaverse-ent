'use client'

import { useState, useEffect } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'accepted': return 'text-lv-positive bg-[rgba(126,224,168,.12)] border-transparent'
      case 'refused': return 'text-lv-negative bg-[rgba(255,138,138,.12)] border-transparent'
      case 'scheduled': return 'text-lv-accent bg-[var(--lv-active)] border-lv-line'
      case 'pending': return 'text-[#FEE75C] bg-[rgba(254,231,92,.1)] border-transparent'
      default: return 'text-lv-muted bg-[var(--lv-active)] border-lv-line'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'accepted': return 'Accepté'
      case 'refused': return 'Refusé'
      case 'scheduled': return 'Planifié'
      case 'pending': return 'À analyser'
      default: return 'Brouillon'
    }
  }

  const phase1Interviews = interviews.filter(i => ['pending', 'draft'].includes(i.status))
  const phase2Interviews = interviews.filter(i => ['scheduled', 'accepted', 'refused'].includes(i.status))
  
  const displayedInterviews = activeTab === 'phase1' ? phase1Interviews : phase2Interviews

  return (
    <div className=" px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 lv-rise">
        <div>
          <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Recrutement & Entretiens
          </h1>
          <p className="text-lv-muted mt-2 font-medium">Gérez les candidatures et entretiens des professeurs, surveillants et autres postes.</p>
        </div>
        <button onClick={handleCreate} className="btn btn-primary px-6 hover:-translate-y-1">
          <Papicon name="plus" size={20} />
          Nouvel Entretien
        </button>
      </div>

      <div className="flex gap-4 mb-6">
        <button 
          onClick={() => setActiveTab('phase1')}
          className={clsx(
 "flex-1 py-3 px-4 rounded-xl font-bold text-center border transition-all",
 activeTab === 'phase1' ? "bg-[var(--lv-active)] text-lv-accent border-lv-line " : "bg-[var(--lv-active)] text-lv-muted border-transparent hover:bg-[var(--lv-active)]"
 )}
        >
          Phase 1 : Dossiers à analyser ({phase1Interviews.length})
        </button>
        <button 
          onClick={() => setActiveTab('phase2')}
          className={clsx(
 "flex-1 py-3 px-4 rounded-xl font-bold text-center border transition-all",
 activeTab === 'phase2' ? "bg-[var(--lv-active)] text-lv-accent border-lv-line " : "bg-[var(--lv-active)] text-lv-muted border-transparent hover:bg-[var(--lv-active)]"
 )}
        >
          Phase 2 : Entretiens Oraux ({phase2Interviews.length})
        </button>
      </div>

      <div className="glass-card p-2 lv-rise border border-lv-line ">
        {loading ? (
          <div className="p-8 text-center text-lv-muted animate-pulse font-bold">Chargement...</div>
        ) : displayedInterviews.length === 0 ? (
          <div className="p-16 text-center">
            <Papicon name="user" size={64} className="text-lv-text/10 mx-auto mb-4" />
            <p className="text-lv-text font-bold text-lg">Aucun dossier dans cette phase</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {displayedInterviews.map(inv => {
              const hasPendingReschedule = Array.isArray(inv.reschedule_requests) && inv.reschedule_requests.some((r: any) => r.status === 'pending')

              return (
                <Link 
                  key={inv.id} 
                  href={`/admin/entretiens/${inv.id}`}
                  className="flex items-center justify-between p-4 rounded-xl bg-[var(--lv-active)] hover:bg-[var(--lv-active)] border border-transparent hover:border-lv-line transition-all group"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-3">
                      {inv.profile?.avatar_url ? (
                        <img src={inv.profile.avatar_url} alt="" className="w-8 h-8 rounded-full" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--lv-accent)] flex items-center justify-center text-xs font-bold text-lv-text">
                          {inv.profile?.username?.[0] || inv.rp_firstname?.[0] || '?'}
                        </div>
                      )}
                      <span className="text-lg font-bold text-lv-text">{inv.profile?.nickname_rp || `${inv.rp_firstname} ${inv.rp_lastname}`.trim() || 'Inconnu'}</span>
                      <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--lv-active)] font-bold uppercase tracking-wider text-lv-muted">
                        {inv.target_role}
                      </span>
                      <span className={clsx("text-[10px] px-2 py-0.5 rounded-full border font-bold uppercase tracking-[.06em]", getStatusColor(inv.status))}>
                        {getStatusLabel(inv.status)}
                      </span>
                      {hasPendingReschedule && (
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[rgba(254,231,92,.1)] text-[#FEE75C] border border-transparent font-bold uppercase tracking-wider flex items-center gap-1 animate-pulse">
                          <Papicon name="clock" size={12} /> Report demandé
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-lv-muted flex items-center gap-2">
                      <span>Créé le {new Date(inv.created_at).toLocaleDateString()}</span>
                      {inv.scheduled_at && (
                        <>
                          • <span className="text-lv-accent font-medium">RDV le {new Date(inv.scheduled_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-[var(--lv-active)] flex items-center justify-center group-hover:bg-[var(--lv-accent)] group-hover:text-lv-text transition-colors">
                    <Papicon name="chevron-right" size={16} />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
