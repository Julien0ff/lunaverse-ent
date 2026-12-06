'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'
import Image from 'next/image'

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

  return (
    <div className="space-y-8 lv-rise max-w-6xl">
      <div>
        <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Déclarations Fiscales
        </h1>
        <p className="text-lv-muted mt-2">Gérez les demandes de blanchiment et les déclarations d'argent.</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-lv-accent" /></div>
      ) : (
        <div className="space-y-4">
          {declarations.length > 0 ? declarations.map(dec => (
            <div key={dec.id} className="glass-card p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--lv-active)] border border-lv-line flex-shrink-0">
                  <Image src={dec.profiles?.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'} alt={dec.profiles?.username} width={48} height={48} />
                </div>
                <div>
                  <h3 className="font-bold text-lv-text text-lg">{dec.profiles?.username}</h3>
                  <p className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">{new Date(dec.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              </div>

              <div className="flex-1 md:px-8">
                <p className="text-sm text-lv-text-2 italic">"{dec.reason}"</p>
                <p className="text-lg font-bold text-lv-positive mt-1">{dec.amount.toLocaleString()} €</p>
              </div>

              <div className="flex items-center gap-2">
                {dec.status === 'pending' ? (
                  <>
                    <button 
                      onClick={() => handleAction(dec.id, 'accept')}
                      disabled={processing === dec.id}
                      className="p-3 bg-[rgba(126,224,168,.12)] hover:bg-[rgba(126,224,168,.12)] text-lv-positive rounded-xl transition-colors font-bold flex items-center gap-2"
                    >
                      {processing === dec.id ? <Spinner /> : <Papicon name="check" size={16} />} Accepter
                    </button>
                    <button 
                      onClick={() => handleAction(dec.id, 'refuse', false)}
                      disabled={processing === dec.id}
                      className="p-3 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] text-lv-text-2 rounded-xl transition-colors font-bold"
                    >
                      Refuser
                    </button>
                    <button 
                      onClick={() => handleAction(dec.id, 'refuse', true)}
                      disabled={processing === dec.id}
                      className="p-3 bg-[rgba(255,138,138,.12)] hover:bg-[rgba(255,138,138,.12)] text-lv-negative rounded-xl transition-colors font-bold flex items-center gap-2"
                      title="Refuser et appliquer une amende de 20%"
                    >
                      <Papicon name="alert-circle" size={16} /> Refuser + Amende
                    </button>
                  </>
                ) : (
                  <span className={clsx(
 "px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-[.06em]",
 dec.status === 'accepted' ? "bg-[rgba(126,224,168,.12)] text-lv-positive border border-transparent" : "bg-[rgba(255,138,138,.12)] text-lv-negative border border-transparent"
 )}>
                    {dec.status === 'accepted' ? 'Acceptée' : (dec.has_penalty ? 'Refusée (Amende)' : 'Refusée')}
                  </span>
                )}
              </div>
            </div>
          )) : (
            <div className="p-12 text-center glass-card">
              <p className="text-lv-muted font-medium">Aucune déclaration trouvée.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
