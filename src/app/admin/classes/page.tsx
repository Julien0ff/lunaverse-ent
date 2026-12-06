'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Switch'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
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

  return (
    <div className="max-w-4xl">
      <PageHeader title="Classes" subtitle="Classes proposées à l’inscription. Créer une classe crée aussi son rôle Discord." />
      {msg && <Notice tone={msg.type === 'success' ? 'positive' : 'negative'} className="mb-4">{msg.text}</Notice>}
      <Card index={0} className="mb-4">
        <h2 className="mb-4 text-[16px] font-bold text-lv-text">Ajouter une classe</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cls-name" label="Nom de la classe">
            <input id="cls-name" type="text" placeholder="ex. 3e A" value={newClassName} onChange={e => setNewClassName(e.target.value)} className="lv-input" />
          </Field>
          <Field id="cls-channel" label="ID du salon info-trafic">
            <input id="cls-channel" type="text" inputMode="numeric" placeholder="ex. 123456789012345678" value={newChannelId} onChange={e => setNewChannelId(e.target.value)} className="lv-input font-mono" />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <button onClick={addClass} disabled={saving || !newClassName.trim() || !newChannelId.trim()} className="btn btn-primary disabled:opacity-50">
            {saving ? <Spinner /> : <Papicon name="plus" size={18} />} Créer la classe et le rôle
          </button>
        </div>
      </Card>
      <Card index={1}>
        <h2 className="mb-3 text-[16px] font-bold text-lv-text">Classes existantes · {classes.length}</h2>
        {loading ? (
          <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[64px] rounded-[14px]" />)}</div>
        ) : classes.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-lv-muted">Aucune classe configurée.</p>
        ) : (
          <ul className="space-y-1.5">
            {classes.map(c => (
              <li key={c.name} className="flex min-h-[64px] items-center gap-3 rounded-[14px] bg-[var(--lv-active)] px-4 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-lv-text">{c.name}</p>
                  <p className="flex flex-wrap gap-x-4 font-mono text-[12px] text-lv-muted">
                    <span>Salon {c.channelId || '—'}</span>
                    <span>Rôle {c.roleId || '—'}</span>
                  </p>
                </div>
                <button onClick={() => removeClass(c.name)} disabled={saving} aria-label={`Supprimer la classe ${c.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative disabled:opacity-50">
                  <Papicon name="trash" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
