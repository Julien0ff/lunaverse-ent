'use client'

import { useState, useEffect, useRef } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Switch'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'

export default function AdminPrimesPage() {
  const [username, setUsername] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [autoAdd, setAutoAdd] = useState(false)

  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error', text: string } | null>(null)
  
  const [users, setUsers] = useState<any[]>([])
  const [searchFocused, setSearchFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/admin/users').then(r => r.json()).then(d => setUsers(d.users || []))
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username || !amount) return

    setLoading(true)
    setFeedback(null)

    try {
      const res = await fetch('/api/admin/give-money', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: selectedUserId || username,
          amount: Number(amount),
          reason,
          auto_add: autoAdd
        })
      })

      const data = await res.json()

      if (res.ok) {
        setFeedback({ type: 'success', text: data.message || 'Prime envoyée avec succès !' })
        setUsername('')
        setSelectedUserId('')
        setAmount('')
        setReason('')
        setAutoAdd(false)
      } else {
        setFeedback({ type: 'error', text: data.error || 'Erreur lors de l\'envoi de la prime.' })
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erreur réseau.' })
    } finally {
      setLoading(false)
      setTimeout(() => setFeedback(null), 5000)
    }
  }

  const matches = users.filter(u =>
    (u.nickname_rp?.toLowerCase() || '').includes(username.toLowerCase()) ||
    u.username.toLowerCase().includes(username.toLowerCase())
  )

  return (
    <div className="max-w-2xl">
      <PageHeader title="Primes" subtitle="Envoyer de l’argent ou une prime à un membre du serveur." />
      {feedback && <Notice tone={feedback.type === 'success' ? 'positive' : 'negative'} className="mb-4">{feedback.text}</Notice>}
      <Card index={0}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <div className="relative">
              <Field id="prime-user" label="Bénéficiaire">
                <input id="prime-user" ref={inputRef} type="text" value={username} autoComplete="off"
                  onChange={e => { setUsername(e.target.value); setSelectedUserId(''); setSearchFocused(true) }}
                  onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
                  placeholder="Pseudo ou nom RP" required className="lv-input" />
              </Field>
              {searchFocused && username.length > 0 && (
                <div className="lv-drop absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-[14px] border border-lv-line bg-lv-card shadow-2xl">
                  {matches.slice(0, 10).map(u => (
                    <button key={u.id} type="button"
                      onMouseDown={e => { e.preventDefault(); setUsername(u.nickname_rp || u.username); setSelectedUserId(u.discord_id || u.id); setSearchFocused(false) }}
                      className="flex min-h-[48px] w-full items-center gap-3 px-3 text-left hover:bg-lv-card-hover">
                      <span className="truncate text-[14px] font-semibold text-lv-text">{u.nickname_rp || u.username}</span>
                      <span className="ml-auto truncate text-[12px] text-lv-muted">{u.username}</span>
                    </button>
                  ))}
                  {matches.length === 0 && <p className="px-3 py-3 text-[14px] text-lv-muted">Aucun membre trouvé</p>}
                </div>
              )}
            </div>
            <Field id="prime-amount" label="Montant (€)">
              <input id="prime-amount" type="number" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="500" min="1" required className="lv-input tabular-nums" />
            </Field>
          </div>
          <Field id="prime-reason" label="Motif (facultatif)">
            <input id="prime-reason" type="text" value={reason} onChange={e => setReason(e.target.value)} placeholder="ex. récompense d’événement" className="lv-input" />
          </Field>
          <Switch checked={autoAdd} onChange={setAutoAdd} label="Ajout direct"
            description="Activé : l’argent arrive tout de suite sur le solde. Désactivé : le membre doit la réclamer sur l’ENT." />
          <button type="submit" disabled={loading || !username || !amount} className="btn btn-primary w-full disabled:opacity-50">
            {loading ? <Spinner /> : 'Envoyer la prime'}
          </button>
        </form>
      </Card>
    </div>
  )
}
