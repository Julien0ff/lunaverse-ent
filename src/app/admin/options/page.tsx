'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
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

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  return (
    <div className="space-y-6 lv-rise max-w-4xl">
      <div>
        <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">Spécialités & Clubs</h1>
        <p className="text-lv-muted">Gérez les options disponibles lors de l'inscription RP.</p>
      </div>

      {msg && (
        <div className={clsx("p-4 rounded-xl text-sm font-bold flex items-center gap-2", msg.type === 'success' ? "bg-[rgba(126,224,168,.12)] text-lv-positive" : "bg-[rgba(255,138,138,.12)] text-lv-negative")}>
          <Papicon name="alert-circle" size={20} /> {msg.text}
        </div>
      )}

      <div className="p-6 rounded-[32px] bg-white/[0.02] border border-lv-line border-dashed">
        <h3 className="text-lg font-bold text-lv-text mb-4">Ajouter une spécialité</h3>
        <div className="flex gap-2">
          <input 
            type="text" 
            placeholder="Nom de l'option (ex: Physique Chimie)" 
            className="lv-input flex-1 bg-[var(--lv-active)] border-lv-line text-lv-text"
            value={newOption}
            onChange={e => setNewOption(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addOption()}
          />
          <button 
            onClick={addOption} 
            disabled={saving || !newOption.trim()} 
            className="btn bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text flex items-center gap-2 px-6 font-bold"
          >
            {saving ? <Spinner /> : <Papicon name="plus" size={16} />}
            Ajouter
          </button>
        </div>
      </div>

      <div className="p-6 rounded-[32px] bg-white/[0.02] border border-lv-line">
        <h3 className="text-lg font-bold text-lv-text mb-4">Options existantes ({options.length})</h3>
        
        {options.length === 0 ? (
          <p className="text-lv-muted text-center p-4">Aucune option configurée.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {options.map(opt => (
              <div key={opt.id} className="flex items-center justify-between p-4 bg-[var(--lv-active)] border border-lv-line hover:border-lv-line rounded-[18px] transition-all">
                <span className="font-bold text-lv-text text-sm">{opt.name}</span>
                <button 
                  onClick={() => removeOption(opt.id)}
                  disabled={saving}
                  className="p-2 text-lv-negative hover:bg-[rgba(255,138,138,.12)] rounded-xl transition-colors disabled:opacity-50"
                >
                  <Papicon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
