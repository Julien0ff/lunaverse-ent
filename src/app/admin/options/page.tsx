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

export default function AdminOptionsPage() {
  const [options, setOptions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [newOption, setNewOption] = useState('')
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadOptions()
  }, [])

  const loadOptions = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/options')
      if (r.ok) {
        const data = await r.json()
        const normalizedOptions = (data.options || []).map((o: any) => {
          if (typeof o === 'string') return { id: Math.random().toString(), name: o, capacity: 0 }
          return o
        })
        setOptions(normalizedOptions)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const showMsg = (type: 'success'|'error', text: string) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 3000)
  }

  const saveOptions = async (newOptionsList: any[]) => {
    setSaving(true)
    try {
      const r = await fetch('/api/admin/options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ options: newOptionsList })
      })
      if (r.ok) {
        setOptions(newOptionsList)
        setNewOption('')
        showMsg('success', 'Options mises à jour avec succès.')
      } else {
        const err = await r.json()
        showMsg('error', err.error || 'Erreur lors de la sauvegarde.')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setSaving(false)
    }
  }

  const addOption = () => {
    const trimmed = newOption.trim()
    if (!trimmed) return
    if (options.some(o => o.name.toLowerCase() === trimmed.toLowerCase())) {
      showMsg('error', 'Cette option existe déjà.')
      return
    }
    const newOptObj = { id: Math.random().toString(), name: trimmed, capacity: 0 }
    saveOptions([...options, newOptObj])
  }

  const removeOption = (idToRemove: string) => {
    saveOptions(options.filter(o => o.id !== idToRemove))
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Spécialités et clubs" subtitle="Options proposées lors de l’inscription RP." />
      {msg && <Notice tone={msg.type === 'success' ? 'positive' : 'negative'} className="mb-4">{msg.text}</Notice>}
      <Card index={0} className="mb-4">
        <label htmlFor="new-option" className="mb-2 block text-[14px] font-semibold text-lv-text-2">Ajouter une spécialité</label>
        <div className="flex gap-2">
          <input id="new-option" type="text" placeholder="ex. Physique-chimie" value={newOption}
            onChange={e => setNewOption(e.target.value)} onKeyDown={e => e.key === 'Enter' && addOption()} className="lv-input" />
          <button onClick={addOption} disabled={saving || !newOption.trim()} className="btn btn-primary disabled:opacity-50">
            {saving ? <Spinner /> : <Papicon name="plus" size={18} />} Ajouter
          </button>
        </div>
      </Card>
      <Card index={1}>
        <h2 className="mb-3 text-[16px] font-bold text-lv-text">Options existantes · {options.length}</h2>
        {loading ? (
          <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-12 rounded-[14px]" />)}</div>
        ) : options.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-lv-muted">Aucune option configurée.</p>
        ) : (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {options.map(opt => (
              <li key={opt.id} className="flex min-h-[52px] items-center gap-2 rounded-[14px] bg-[var(--lv-active)] pl-4 pr-1">
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-lv-text">{opt.name}</span>
                <button onClick={() => removeOption(opt.id)} disabled={saving} aria-label={`Supprimer ${opt.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative disabled:opacity-50">
                  <Papicon name="trash" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
