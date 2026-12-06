'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { Tabs } from '@/components/ui/Tabs'
import { formatEuros } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'
import Image from 'next/image'

interface ReviewerProfile {
  id?: string
  username: string
  nickname_rp?: string
  avatar_url?: string
}

interface Absence {
  id: string
  user_id: string
  reason: string
  duration: string
  attachments: string
  status: 'pending' | 'accepted' | 'rejected' | 'refused'
  created_at: string
  processed_at?: string | null
  processed_by?: string | null
  profile?: {
    username: string
    nickname_rp: string
    avatar_url: string
  }
  reviewer?: ReviewerProfile | null
}

export default function AdminAbsencesPage() {
  const [absences, setAbsences] = useState<Absence[]>([])
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    fetchAbsences()
  }, [])

  const fetchAbsences = async () => {
    try {
      const res = await fetch('/api/absences')
      if (res.ok) {
        const data = await res.json()
        setAbsences(data.items || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleUpdate = async (id: string, status: 'accepted' | 'rejected') => {
    setProcessingId(id)
    try {
      const res = await fetch('/api/absences/update', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status })
      })
      if (res.ok) {
        fetchAbsences()
      } else {
        alert('Erreur lors de la mise à jour.')
      }
    } catch (e) {
      alert('Erreur réseau.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleClaim = async (id: string, currentStatus: string) => {
    setProcessingId(id)
    try {
      const normalizedStatus = (currentStatus === 'refused' || currentStatus === 'rejected') ? 'rejected' : 'accepted'
      const res = await fetch('/api/absences/update', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: normalizedStatus })
      })
      if (res.ok) {
        fetchAbsences()
      } else {
        alert("Erreur lors de l'attribution.")
      }
    } catch (e) {
      alert('Erreur réseau.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Voulez-vous vraiment supprimer cette absence ?')) return
    setProcessingId(id)
    try {
      const res = await fetch('/api/absences/update', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      if (res.ok) {
        fetchAbsences()
      } else {
        alert('Erreur lors de la suppression.')
      }
    } catch (e) {
      alert('Erreur réseau.')
    } finally {
      setProcessingId(null)
    }
  }

  const filtered = absences.filter(a => 
    a.profile?.nickname_rp?.toLowerCase().includes(search.toLowerCase()) || 
    a.profile?.username?.toLowerCase().includes(search.toLowerCase()) ||
    a.reason.toLowerCase().includes(search.toLowerCase()) ||
    a.reviewer?.nickname_rp?.toLowerCase().includes(search.toLowerCase()) ||
    a.reviewer?.username?.toLowerCase().includes(search.toLowerCase())
  )

  const pending = filtered.filter(a => a.status === 'pending')
  const done = filtered.filter(a => a.status !== 'pending')
  const when = (d: string) => `${new Date(d).toLocaleDateString('fr-FR')} à ${new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`

  const row = (absence: Absence, i: number) => {
    const isAccepted = absence.status === 'accepted'
    const reviewerName = absence.reviewer?.nickname_rp || absence.reviewer?.username
    const busy = processingId === absence.id
    return (
      <li key={absence.id} className="lv-rise flex flex-col gap-4 rounded-[var(--lv-r-card)] bg-lv-card p-4 md:flex-row md:items-start md:p-5" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
        <div className="flex min-w-0 items-center gap-3 md:w-56">
          {absence.profile?.avatar_url
            ? <Image src={absence.profile.avatar_url} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
            : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--lv-active)] text-[14px] font-bold text-lv-text-2">{absence.profile?.nickname_rp?.[0] || '?'}</span>}
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-lv-text">{absence.profile?.nickname_rp || absence.profile?.username || 'Utilisateur inconnu'}</p>
            <p className="text-[12px] text-lv-muted">{when(absence.created_at)}</p>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-lv-text [overflow-wrap:anywhere]">« {absence.reason} »</p>
          <p className="mt-1 flex flex-wrap gap-x-4 text-[13px] text-lv-muted">
            <span className="inline-flex items-center gap-1.5"><Papicon name="clock" size={14} /> {absence.duration}</span>
            {absence.attachments && (
              <a href={absence.attachments} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-lv-accent hover:underline"><Papicon name="link" size={14} /> Justificatif</a>
            )}
          </p>
        </div>
        <div className="flex flex-col gap-2 md:items-end">
          {absence.status === 'pending' ? (
            <div className="flex gap-2">
              <button onClick={() => handleUpdate(absence.id, 'rejected')} disabled={busy} className="btn btn-ghost disabled:opacity-50">Refuser</button>
              <button onClick={() => handleUpdate(absence.id, 'accepted')} disabled={busy} className="btn btn-primary disabled:opacity-50">{busy ? <Spinner /> : <Papicon name="check" size={18} />} Valider</button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1">
                <Badge tone={isAccepted ? 'positive' : 'negative'}>{isAccepted ? 'Validée' : 'Refusée'}</Badge>
                <button onClick={() => handleDelete(absence.id)} disabled={busy} aria-label="Supprimer l’absence" className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative disabled:opacity-50">
                  {busy ? <Spinner /> : <Papicon name="trash" size={16} />}
                </button>
              </div>
              <p className="text-[12px] text-lv-muted md:text-right">
                Par <strong className="text-lv-text-2">{reviewerName || 'l’administration'}</strong>{absence.processed_at && <> · {when(absence.processed_at)}</>}
              </p>
              {!absence.reviewer && (
                <button onClick={() => handleClaim(absence.id, absence.status)} disabled={busy} className="text-[12px] font-semibold text-lv-accent hover:underline disabled:opacity-50" title="Signer cette absence à mon nom">
                  M’attribuer
                </button>
              )}
            </>
          )}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader title="Absences" subtitle="Valider ou refuser les absences déclarées." />
      <div className="relative mb-5 max-w-md">
        <Papicon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lv-muted" />
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Élève, motif ou validateur…" aria-label="Rechercher une absence" className="lv-input !pl-10" />
      </div>
      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[96px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyBlock icon="clock" title="Aucune absence trouvée" />
      ) : (
        <div className="space-y-6">
          {pending.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">À traiter · {pending.length}</h2>
              <ul className="space-y-2">{pending.map(row)}</ul>
            </section>
          )}
          {done.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">Traitées · {done.length}</h2>
              <ul className="space-y-2">{done.map(row)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
