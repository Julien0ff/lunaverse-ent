'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'

interface RpClass {
  name: string
  roleId: string
  channelId: string
}

export default function AdminClassesPage() {
  const [classes, setClasses] = useState<RpClass[]>([])
  const [loading, setLoading] = useState(true)
  const [newClassName, setNewClassName] = useState('')
  const [newChannelId, setNewChannelId] = useState('')
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadClasses()
  }, [])

  const loadClasses = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/classes')
      if (r.ok) {
        const data = await r.json()
        setClasses(data.classes || [])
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

  const saveClasses = async (newClassesList: RpClass[]) => {
    setSaving(true)
    try {
      const r = await fetch('/api/admin/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classes: newClassesList })
      })
      if (r.ok) {
        setClasses(newClassesList)
        showMsg('success', 'Classes mises à jour avec succès.')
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

  const addClass = async () => {
    const trimmedName = newClassName.trim()
    const trimmedChannel = newChannelId.trim()
    if (!trimmedName || !trimmedChannel) {
      showMsg('error', 'Le nom et le salon sont obligatoires.')
      return
    }
    if (classes.some(c => c.name === trimmedName)) {
      showMsg('error', 'Cette classe existe déjà.')
      return
    }
    setSaving(true)
    try {
      const r = await fetch('/api/admin/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', className: trimmedName, channelId: trimmedChannel })
      })
      if (r.ok) {
        const data = await r.json()
        setClasses(data.classes || [])
        setNewClassName('')
        setNewChannelId('')
        showMsg('success', 'Classe et rôle ajoutés avec succès.')
      } else {
        const err = await r.json()
        showMsg('error', err.error || 'Erreur.')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setSaving(false)
    }
  }

  const removeClass = (classToRemove: string) => {
    saveClasses(classes.filter(c => c.name !== classToRemove))
  }

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  return (
    <div className="space-y-6 lv-rise max-w-4xl mx-auto p-4 md:p-8">
      <div>
        <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">Gestion des Classes</h1>
        <p className="text-lv-muted">Gérez les classes disponibles pour les inscriptions des élèves. La création génère automatiquement un rôle Discord.</p>
      </div>

      {msg && (
        <div className={clsx("p-4 rounded-xl text-sm font-bold flex items-center gap-2", msg.type === 'success' ? "bg-[rgba(126,224,168,.12)] text-lv-positive" : "bg-[rgba(255,138,138,.12)] text-lv-negative")}>
          <Papicon name="alert-circle" size={20} /> {msg.text}
        </div>
      )}

      <div className="p-6 rounded-[32px] bg-white/[0.02] border border-lv-line border-dashed">
        <h3 className="text-lg font-bold text-lv-text mb-4">Ajouter une classe</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-lv-muted uppercase tracking-[.06em] block">Nom de la classe</label>
            <input 
              type="text" 
              placeholder="ex: 3ème A" 
              className="lv-input w-full bg-[var(--lv-active)] border-lv-line text-lv-text"
              value={newClassName}
              onChange={e => setNewClassName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-lv-muted uppercase tracking-[.06em] block">ID du Salon Info-Trafic</label>
            <input 
              type="text" 
              placeholder="ex: 123456789012345678" 
              className="lv-input w-full bg-[var(--lv-active)] border-lv-line text-lv-text font-mono"
              value={newChannelId}
              onChange={e => setNewChannelId(e.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button 
            onClick={addClass} 
            disabled={saving || !newClassName.trim() || !newChannelId.trim()} 
            className="btn bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text flex items-center gap-2 px-6 font-bold"
          >
            {saving ? <Spinner /> : <Papicon name="plus" size={16} />}
            Créer la Classe & le Rôle
          </button>
        </div>
      </div>

      <div className="p-6 rounded-[32px] bg-white/[0.02] border border-lv-line">
        <h3 className="text-lg font-bold text-lv-text mb-4">Classes existantes ({classes.length})</h3>
        
        {classes.length === 0 ? (
          <p className="text-lv-muted text-center p-4">Aucune classe configurée.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {classes.map(c => (
              <div key={c.name} className="flex flex-col justify-between p-5 bg-[var(--lv-active)] border border-lv-line hover:border-lv-line rounded-[18px] transition-all gap-4 group ">
                <div>
                  <span className="font-bold text-lv-text text-xl">{c.name}</span>
                  <div className="flex flex-col gap-2 mt-3">
                    <span className="flex items-center gap-2 text-xs text-lv-muted font-mono bg-lv-bg/60 px-3 py-1.5 rounded-lg border border-lv-line">
                      <Papicon name="list" size={14} /> Salon: {c.channelId || 'Non défini'}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-lv-muted font-mono bg-lv-bg/60 px-3 py-1.5 rounded-lg border border-lv-line">
                      <Papicon name="list" size={14} className="text-lv-accent" /> Rôle: {c.roleId || 'Non défini'}
                    </span>
                  </div>
                </div>
                <button 
                  onClick={() => removeClass(c.name)}
                  disabled={saving}
                  className="w-full mt-2 py-3 bg-[rgba(255,138,138,.12)] text-lv-negative hover:bg-[rgba(255,138,138,.16)] hover:text-lv-text rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2 font-bold"
                  title="Supprimer la classe"
                >
                  <Papicon name="trash" size={16} />
                  Supprimer
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
