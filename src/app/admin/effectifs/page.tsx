'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import clsx from 'clsx'

interface Effectif {
  id: string;
  name: string;
  capacity: number;
  total?: number;
}

/** Free / total seats editor for one line. */
function Seats({ label, free, total, onFree, onTotal }: { label: string; free: number; total?: number; onFree: (n: number) => void; onTotal: (n: number) => void }) {
  return (
    <div className="flex flex-shrink-0 items-center gap-1 rounded-[12px] bg-lv-bg/60 p-1" role="group" aria-label={`Places pour ${label}`}>
      <input type="number" min="0" inputMode="numeric" value={free} onChange={e => onFree(parseInt(e.target.value) || 0)} aria-label="Places libres" title="Places libres"
        className="h-9 w-14 rounded-[9px] bg-transparent text-center text-[14px] font-bold tabular-nums text-lv-text outline-none focus:bg-[var(--lv-active)]" />
      <span className="text-lv-muted">/</span>
      <input type="number" min="0" inputMode="numeric" value={total ?? 0} onChange={e => onTotal(parseInt(e.target.value) || 0)} aria-label="Places totales" title="Places totales"
        className="h-9 w-14 rounded-[9px] bg-transparent text-center text-[14px] tabular-nums text-lv-text-2 outline-none focus:bg-[var(--lv-active)]" />
    </div>
  )
}

export default function AdminEffectifsPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [feedback, setFeedback] = useState('')

  const [salonDiscord, setSalonDiscord] = useState('')
  const [classiques, setClassiques] = useState<Effectif[]>([])
  const [personnel, setPersonnel] = useState<Effectif[]>([])
  const [specialites, setSpecialites] = useState<Effectif[]>([]) // Loaded from rp_options

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const res = await fetch('/api/admin/effectifs')
      if (res.ok) {
        const data = await res.json()
        setSalonDiscord(data.salon_effectifs || '')
        
        // Ensure options have a capacity field mapped
        const optionsList = (data.options || []).map((o: any) => ({
          id: o.id || Math.random().toString(),
          name: o.name || o,
          capacity: o.capacity || 0,
          total: o.total || o.capacity || 0
        }))
        setSpecialites(optionsList)
        
        const loadEffectifItems = (items: any[]) => items.map(item => ({...item, id: item.id || Math.random().toString(), total: item.total || item.capacity || 0}))

        setClassiques(loadEffectifItems(data.effectifs.classiques || []))
        setPersonnel(loadEffectifItems(data.effectifs.personnel || [
          { name: 'Infirmier(e)', capacity: 1 },
          { name: 'Psychologue', capacity: 1 },
          { name: 'Conseiller d\'orientation', capacity: 1 }
        ]))
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const showFeedback = (msg: string) => {
    setFeedback(msg)
    setTimeout(() => setFeedback(''), 4000)
  }

  const handleSave = async () => {
    setSaving(true)
    showFeedback('')
    try {
      const effectifsData = { classiques, personnel }
      const res = await fetch('/api/admin/effectifs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          effectifs: effectifsData,
          options: specialites,
          salon_effectifs: salonDiscord
        })
      })
      if (res.ok) {
        showFeedback('✅ Données sauvegardées !')
      } else {
        showFeedback('❌ Erreur de sauvegarde.')
      }
    } catch (e) {
      showFeedback('❌ Erreur de connexion.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeploy = async () => {
    if (!salonDiscord) {
      showFeedback('❌ Veuillez renseigner l\'ID du salon Discord.')
      return
    }
    setDeploying(true)
    showFeedback('⏳ Déploiement en cours...')
    try {
      // First save the latest changes implicitly
      await handleSave()

      const res = await fetch('/api/admin/effectifs/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          effectifs: { classiques, personnel },
          options: specialites,
          salon_effectifs: salonDiscord
        })
      })
      if (res.ok) {
        showFeedback('✨ Message Discord déployé avec succès !')
      } else {
        showFeedback('❌ Erreur lors du déploiement Discord.')
      }
    } catch (e) {
      showFeedback('❌ Erreur réseau.')
    } finally {
      setDeploying(false)
    }
  }

  const addClassique = () => {
    setClassiques([...classiques, { id: Math.random().toString(), name: 'Nouvelle Matière', capacity: 0, total: 0 }])
  }
  const removeClassique = (id: string) => {
    setClassiques(classiques.filter(c => c.id !== id))
  }
  const updateClassique = (id: string, field: 'name' | 'capacity' | 'total', value: any) => {
    setClassiques(classiques.map(c => c.id === id ? { ...c, [field]: value } : c))
  }

  const updatePersonnel = (id: string, field: 'name' | 'capacity' | 'total', value: any) => {
    setPersonnel(personnel.map(c => c.id === id ? { ...c, [field]: value } : c))
  }
  const addPersonnel = () => {
    setPersonnel([...personnel, { id: Math.random().toString(), name: 'Nouveau Personnel', capacity: 0, total: 0 }])
  }
  const removePersonnel = (id: string) => {
    setPersonnel(personnel.filter(c => c.id !== id))
  }

  const updateSpecialite = (id: string, field: 'capacity' | 'total', value: number) => {
    setSpecialites(specialites.map(c => c.id === id ? { ...c, [field]: value } : c))
  }

  const tone = feedback.startsWith('✅') || feedback.startsWith('✨') ? 'positive' : feedback.startsWith('❌') ? 'negative' : 'info'
  const feedbackText = feedback.replace(/^(✅|✨|❌|⏳)\s*/, '')

  const editableList = (title: string, items: Effectif[], add: () => void, update: (id: string, f: 'name' | 'capacity' | 'total', v: any) => void, remove: (id: string) => void, empty: string, index: number) => (
    <Card index={index}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[16px] font-bold text-lv-text">{title} · {items.length}</h2>
        <button onClick={add} aria-label={`Ajouter à ${title}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-accent hover:bg-[var(--lv-active)]"><Papicon name="plus" size={20} /></button>
      </div>
      {items.length === 0 ? <p className="py-4 text-center text-[14px] text-lv-muted">{empty}</p> : (
        <ul className="space-y-1.5">
          {items.map(it => (
            <li key={it.id} className="flex items-center gap-2 rounded-[14px] bg-[var(--lv-active)] p-1.5 pl-2">
              <input type="text" value={it.name} onChange={e => update(it.id, 'name', e.target.value)} aria-label="Nom" className="h-10 min-w-0 flex-1 rounded-[10px] bg-transparent px-2 text-[14px] font-semibold text-lv-text outline-none focus:bg-lv-bg/60" />
              <Seats label={it.name} free={it.capacity} total={it.total} onFree={n => update(it.id, 'capacity', n)} onTotal={n => update(it.id, 'total', n)} />
              <button onClick={() => remove(it.id)} aria-label={`Supprimer ${it.name}`} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative"><Papicon name="trash" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )

  if (loading) return (
    <div>
      <Skeleton className="mb-6 h-10 w-64 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-64 rounded-[var(--lv-r-card)]" />)}</div>
    </div>
  )

  return (
    <div>
      <PageHeader
        title="Effectifs"
        subtitle="Places disponibles par matière et par poste, publiées sur Discord. Les nombres se lisent « libres / totales »."
        actions={<>
          <button onClick={handleSave} disabled={saving} className="btn btn-ghost disabled:opacity-50">{saving ? <Spinner /> : 'Enregistrer'}</button>
          <button onClick={handleDeploy} disabled={deploying} className="btn btn-primary disabled:opacity-50">{deploying ? <Spinner /> : <Papicon name="arrow-right-up" size={18} />} Publier sur Discord</button>
        </>}
      />
      {feedback && <Notice tone={tone} className="mb-4">{feedbackText}</Notice>}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card index={0}>
          <Field id="eff-channel" label="Salon Discord des effectifs" hint="Publier enregistre d’abord, puis envoie ou met à jour le message dans ce salon.">
            <input id="eff-channel" type="text" inputMode="numeric" value={salonDiscord} onChange={e => setSalonDiscord(e.target.value)} placeholder="123456789012345678" className="lv-input font-mono" />
          </Field>
        </Card>
        {editableList('Personnel', personnel, addPersonnel, updatePersonnel, removePersonnel, 'Aucun poste enregistré.', 1)}
        {editableList('Matières', classiques, addClassique, updateClassique, removeClassique, 'Aucune matière enregistrée.', 2)}
        <Card index={3}>
          <h2 className="text-[16px] font-bold text-lv-text">Spécialités · {specialites.length}</h2>
          <p className="mb-3 text-[13px] text-lv-muted">La liste vient de la page Options ; seules les places se règlent ici.</p>
          {specialites.length === 0 ? <p className="py-4 text-center text-[14px] text-lv-muted">Aucune spécialité.</p> : (
            <ul className="space-y-1.5">
              {specialites.map(sp => (
                <li key={sp.id} className="flex items-center gap-2 rounded-[14px] bg-[var(--lv-active)] p-1.5 pl-4">
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-lv-text">{sp.name}</span>
                  <Seats label={sp.name} free={sp.capacity} total={sp.total} onFree={n => updateSpecialite(sp.id, 'capacity', n)} onTotal={n => updateSpecialite(sp.id, 'total', n)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
