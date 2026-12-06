'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Switch'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { formatEuros } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'

interface TaxRecord {
  id: string; user_id: string; reason: string; amount: number; is_preleve: boolean; is_paid: boolean
  target?: { username: string; discord_id: string }
}
interface AdminUser {
  id: string; discord_id: string; username: string; balance: number
}

export default function AdminFinancesPage() {
  const [taxes, setTaxes] = useState<TaxRecord[]>([])
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [newTax, setNewTax] = useState({ reason: '', amount: '', auto_deduct: false })
  const [taxSelectedIds, setTaxSelectedIds] = useState<string[]>([])
  const [taxUserSearch, setTaxUserSearch] = useState('')
  const [taxPickerOpen, setTaxPickerOpen] = useState(false)

  useEffect(() => {
    Promise.all([loadTaxes(), loadUsers()]).finally(() => setLoading(false))
  }, [])

  const loadTaxes = async () => {
    const r = await fetch('/api/admin/taxes')
    if (r.ok) setTaxes((await r.json()).taxes || [])
  }
  const loadUsers = async () => {
    const r = await fetch('/api/admin/users')
    if (r.ok) setUsers((await r.json()).users || [])
  }

  const showMsg = (type: 'success'|'error', text: string) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 3000)
  }

  const createTax = async () => {
    if (!taxSelectedIds.length) { showMsg('error', 'Sélectionnez au moins un utilisateur'); return }
    const r = await fetch('/api/admin/taxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_ids: taxSelectedIds, ...newTax, amount: +newTax.amount })
    })
    const d = await r.json()
    if (r.ok) {
      const partial = d.errors?.length ? ` (${d.errors.length} erreur(s))` : ''
      showMsg('success', `✅ ${d.applied} prélèvement(s) effectués${partial} !`)
      setNewTax({ reason: '', amount: '', auto_deduct: false })
      setTaxSelectedIds([])
      setTaxUserSearch('')
      loadTaxes()
    } else showMsg('error', d.error)
  }

  const deleteTax = async (id: string) => {
    const r = await fetch(`/api/admin/taxes?id=${id}`, { method: 'DELETE' })
    if (r.ok) { showMsg('success', 'Impôt supprimé'); loadTaxes() }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  const shown = taxes.filter(t => Number(t.amount) > 0)
  const found = users.filter(u => !taxUserSearch || u.username.toLowerCase().includes(taxUserSearch.toLowerCase()) || u.discord_id.includes(taxUserSearch))

  return (
    <div>
      <PageHeader title="Finances et impôts" subtitle="Prélèvements et taxes des joueurs." />
      {msg && <Notice tone={msg.type === 'success' ? 'positive' : 'negative'} className="mb-4">{msg.text}</Notice>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <Card index={0}>
          <h2 className="mb-4 text-[16px] font-bold text-lv-text">Saisir un impôt ou un redressement</h2>
          <div className="space-y-4">
            <div className="relative" data-tax-picker>
              <p className="mb-2 text-[14px] font-semibold text-lv-text-2">Joueurs visés</p>
              {taxSelectedIds.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {taxSelectedIds.map(id => {
                    const u = users.find(u => u.id === id)
                    return (
                      <span key={id} className="inline-flex items-center gap-1 rounded-full bg-[var(--lv-active)] py-1 pl-3 pr-1 text-[13px] text-lv-text">
                        {u?.username ?? id}
                        <button onClick={() => setTaxSelectedIds(prev => prev.filter(x => x !== id))} aria-label={`Retirer ${u?.username ?? id}`} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-lv-card-hover"><Papicon name="cross" size={12} /></button>
                      </span>
                    )
                  })}
                  <button onClick={() => setTaxSelectedIds([])} className="px-2 text-[13px] font-semibold text-lv-muted hover:text-lv-text">Tout effacer</button>
                </div>
              )}
              <div className="relative">
                <Papicon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lv-muted" />
                <input type="text" placeholder="Rechercher un joueur…" aria-label="Rechercher un joueur" value={taxUserSearch}
                  onChange={e => { setTaxUserSearch(e.target.value); setTaxPickerOpen(true) }} onFocus={() => setTaxPickerOpen(true)} className="lv-input !pl-10" />
              </div>
              {taxPickerOpen && (
                <div className="lv-drop absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-[14px] border border-lv-line bg-lv-card shadow-2xl">
                  <button onClick={() => { setTaxSelectedIds(users.map(u => u.id)); setTaxPickerOpen(false); setTaxUserSearch('') }}
                    className="flex min-h-[48px] w-full items-center gap-2 border-b border-lv-line px-3 text-left text-[14px] font-semibold text-lv-accent hover:bg-lv-card-hover">
                    <Papicon name="check" size={16} /> Tout le serveur ({users.length})
                  </button>
                  {found.map(u => {
                    const selected = taxSelectedIds.includes(u.id)
                    return (
                      <button key={u.id} onClick={() => setTaxSelectedIds(prev => selected ? prev.filter(x => x !== u.id) : [...prev, u.id])} aria-pressed={selected}
                        className="flex min-h-[48px] w-full items-center gap-3 px-3 text-left hover:bg-lv-card-hover">
                        <span className={clsx('flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[6px] border-2', selected ? 'border-[var(--lv-accent)] bg-[var(--lv-accent)] text-white' : 'border-lv-line')}>
                          {selected && <Papicon name="check" size={12} />}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[14px] text-lv-text">{u.username}</span>
                        <span className="text-[12px] tabular-nums text-lv-muted">{formatEuros(u.balance ?? 0)}</span>
                      </button>
                    )
                  })}
                  {found.length === 0 && <p className="px-3 py-3 text-[14px] text-lv-muted">Aucun résultat</p>}
                  <button onClick={() => setTaxPickerOpen(false)} className="sticky bottom-0 flex min-h-[44px] w-full items-center justify-center border-t border-lv-line bg-lv-card text-[13px] font-semibold text-lv-muted hover:text-lv-text">Fermer</button>
                </div>
              )}
            </div>
            <Field id="tax-reason" label="Motif">
              <input id="tax-reason" placeholder="ex. redressement de juin" value={newTax.reason} onChange={e => setNewTax({ ...newTax, reason: e.target.value })} className="lv-input" />
            </Field>
            <Field id="tax-amount" label="Montant à prélever (€)">
              <input id="tax-amount" type="number" inputMode="decimal" placeholder="0" value={newTax.amount} onChange={e => setNewTax({ ...newTax, amount: e.target.value })} className="lv-input tabular-nums" />
            </Field>
            <Switch checked={newTax.auto_deduct} onChange={v => setNewTax({ ...newTax, auto_deduct: v })}
              label="Prélèvement automatique" description="Activé : l’argent est débité tout de suite. Désactivé : le joueur paie lui-même depuis Impôts." />
            <button onClick={createTax} disabled={!taxSelectedIds.length || !newTax.amount} className="btn btn-primary w-full disabled:opacity-50">
              Appliquer{taxSelectedIds.length > 1 ? ` à ${taxSelectedIds.length} joueurs` : ''}
            </button>
            <p className="text-[13px] text-lv-muted">Ce prélèvement est immédiat. Les impôts récurrents du serveur se règlent dans le bot Discord.</p>
          </div>
        </Card>

        <Card index={1}>
          <h2 className="mb-3 text-[16px] font-bold text-lv-text">Historique · {shown.length}</h2>
          {shown.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-lv-muted">Aucun prélèvement enregistré.</p>
          ) : (
            <ul className="max-h-[640px] space-y-1 overflow-y-auto">
              {shown.map(t => (
                <li key={t.id} className="flex min-h-[60px] items-center gap-3 rounded-[14px] px-2 hover:bg-[var(--lv-active)]">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-lv-text">{t.reason}</p>
                    <p className="truncate text-[12px] text-lv-muted">@{t.target?.username || t.user_id || 'Inconnu'}</p>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-[14px] font-bold tabular-nums text-lv-negative">{formatEuros(-Number(t.amount), { sign: true })}</span>
                    <Badge tone={t.is_preleve ? 'positive' : 'warning'}>{t.is_preleve ? 'Prélevé' : 'En attente'}</Badge>
                  </div>
                  <button onClick={() => deleteTax(t.id)} aria-label="Supprimer ce prélèvement" className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
                    <Papicon name="trash" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
