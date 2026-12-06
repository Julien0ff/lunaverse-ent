'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'
import Image from 'next/image'
import { formatEuros } from '@/lib/format'

interface Declaration {
  id: string
  amount: number
  reason: string
  status: 'pending' | 'accepted' | 'refused'
  has_penalty: boolean
  created_at: string
  profiles: {
    username: string
    avatar_url: string
    balance: number
  }
}

export default function AdminDeclarationsPage() {
  const [declarations, setDeclarations] = useState<Declaration[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)

  useEffect(() => {
    fetchDeclarations()
  }, [])

  const fetchDeclarations = async () => {
    try {
      const res = await fetch('/api/admin/declarations')
      if (res.ok) {
        const data = await res.json()
        setDeclarations(data.declarations)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleAction = async (declarationId: string, action: 'accept' | 'refuse', hasPenalty: boolean = false) => {
    if (action === 'refuse' && hasPenalty) {
      if (!confirm('Voulez-vous vraiment refuser ET appliquer une amende de 20% ?')) return
    } else if (action === 'refuse') {
      if (!confirm('Voulez-vous vraiment refuser cette déclaration (sans amende) ?')) return
    }

    setProcessing(declarationId)
    try {
      const res = await fetch('/api/admin/declarations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ declarationId, action, hasPenalty })
      })

      if (res.ok) {
        fetchDeclarations()
      } else {
        const err = await res.json()
        alert(err.error || 'Erreur lors du traitement.')
      }
    } catch (e) {
      alert('Erreur réseau.')
    } finally {
      setProcessing(null)
    }
  }

  const pending = declarations.filter(d => d.status === 'pending')
  const done = declarations.filter(d => d.status !== 'pending')

  const row = (dec: Declaration, i: number) => (
    <li key={dec.id} className="lv-rise flex flex-col gap-4 rounded-[var(--lv-r-card)] bg-lv-card p-4 md:flex-row md:items-center md:p-5" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
      <div className="flex min-w-0 items-center gap-3 md:w-56">
        <Image src={dec.profiles?.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-lv-text">{dec.profiles?.username}</p>
          <p className="text-[12px] text-lv-muted">{new Date(dec.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[20px] font-extrabold tabular-nums tracking-[-.02em] text-lv-text">{formatEuros(dec.amount)}</p>
        <p className="text-[14px] text-lv-text-2 [overflow-wrap:anywhere]">« {dec.reason} »</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {dec.status === 'pending' ? (
          <>
            <button onClick={() => handleAction(dec.id, 'refuse', true)} disabled={processing === dec.id} className="btn btn-error disabled:opacity-50" title="Refuser et appliquer une amende de 20 %">Refuser + amende</button>
            <button onClick={() => handleAction(dec.id, 'refuse', false)} disabled={processing === dec.id} className="btn btn-ghost disabled:opacity-50">Refuser</button>
            <button onClick={() => handleAction(dec.id, 'accept')} disabled={processing === dec.id} className="btn btn-primary disabled:opacity-50">
              {processing === dec.id ? <Spinner /> : <Papicon name="check" size={18} />} Accepter
            </button>
          </>
        ) : (
          <Badge tone={dec.status === 'accepted' ? 'positive' : 'negative'}>
            {dec.status === 'accepted' ? 'Acceptée' : (dec.has_penalty ? 'Refusée · amende' : 'Refusée')}
          </Badge>
        )}
      </div>
    </li>
  )

  return (
    <div>
      <PageHeader title="Déclarations" subtitle="Demandes de blanchiment et déclarations d’argent." />
      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[96px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : declarations.length === 0 ? (
        <EmptyBlock icon="paper" title="Aucune déclaration" />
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
