'use client'

import { useState, useEffect } from 'react'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import clsx from 'clsx'

/** 1–10 scale as a single-choice row. */
function Scale({ label, value, onChange }: { label: string; value?: number | null; onChange: (n: number) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">{label}</legend>
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-pressed={value === n}
            className={clsx('lv-press h-11 rounded-[12px] text-[15px] font-bold tabular-nums',
              value === n ? 'bg-[var(--lv-accent)] text-white' : 'bg-[var(--lv-active)] text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text')}>
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Option({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon?: PapiconName; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={clsx('lv-press flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold',
        active ? 'bg-[var(--lv-accent)] text-white' : 'bg-[var(--lv-active)] text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text')}>
      {icon && <Papicon name={icon} size={18} />} {children}
    </button>
  )
}

export default function PublicSatisfactionPage() {
  const [form, setForm] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/satisfaction')
      .then(res => res.json())
      .then(data => {
        if (data.form) setForm(data.form)
      })
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async (customUpdates?: any) => {
    setSaving(true)
    const payload = customUpdates ? { ...form, ...customUpdates } : { ...form }
    try {
      const res = await fetch(`/api/satisfaction`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (res.ok) {
        const data = await res.json()
        setForm(data.form)
        if (customUpdates?.status === 'completed') {
           alert('Merci beaucoup pour vos retours ! Votre questionnaire a été envoyé.')
        }
      } else {
        const err = await res.json()
        alert(`Erreur: ${err.error}`)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Skeleton className="h-10 w-72 rounded-xl" />
      {[0, 1, 2].map(i => <Skeleton key={i} className="h-48 rounded-[var(--lv-r-card)]" />)}
    </div>
  )
  if (!form) return <p className="py-20 text-center text-[15px] text-lv-negative">Impossible de récupérer le questionnaire.</p>

  if (form.status === 'completed') {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[rgba(126,224,168,.12)] text-lv-positive"><Papicon name="check" size={32} /></span>
        <h1 className="mt-5 text-[28px] font-extrabold tracking-[-.03em] text-lv-text">Merci pour tes retours !</h1>
        <p className="mt-2 text-[15px] text-lv-text-2">Ton questionnaire est bien enregistré. L’équipe va lire tes réponses pour améliorer l’ENT.</p>
      </div>
    )
  }

  const set = (patch: any) => setForm({ ...form, ...patch })

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Ton avis nous intéresse"
        subtitle="Quelques questions pour améliorer le serveur et l’ENT."
        actions={<button onClick={() => handleSave()} disabled={saving} className="btn btn-ghost">{saving ? 'Sauvegarde…' : 'Sauvegarder le brouillon'}</button>}
      />

      <div className="space-y-4">
        <Card index={0}>
          <h2 className="mb-5 text-[17px] font-bold text-lv-text">1. Inscription et arrivée</h2>
          <div className="space-y-6">
            <Scale label="Simplicité de l’inscription" value={form.q_reg_simplicity} onChange={n => set({ q_reg_simplicity: n })} />
            <Scale label="Accueil sur le serveur Discord" value={form.q_reg_speed} onChange={n => set({ q_reg_speed: n })} />
          </div>
        </Card>

        <Card index={1}>
          <h2 className="mb-5 text-[17px] font-bold text-lv-text">2. Pronote</h2>
          <div className="space-y-6">
            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">Appareil principal</legend>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Option active={form.q_pronote_device === 'PC'} onClick={() => set({ q_pronote_device: 'PC' })} icon="grid">Ordinateur</Option>
                <Option active={form.q_pronote_device === 'Mobile'} onClick={() => set({ q_pronote_device: 'Mobile' })} icon="phone">Téléphone</Option>
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">La connexion a-t-elle marché ?</legend>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Option active={form.q_pronote_worked === true} onClick={() => set({ q_pronote_worked: true })} icon="check">Oui, ça marche</Option>
                <Option active={form.q_pronote_worked === false} onClick={() => set({ q_pronote_worked: false })} icon="cross">Non, ça bloque</Option>
              </div>
            </fieldset>
            <Field id="q-pronote" label="Bugs ou suggestions sur Pronote">
              <textarea id="q-pronote" value={form.q_pronote_exp || ''} onChange={e => set({ q_pronote_exp: e.target.value })} className="lv-input min-h-[110px]" placeholder="Ressenti sur l’interface, problèmes rencontrés…" />
            </Field>
          </div>
        </Card>

        <Card index={2}>
          <h2 className="mb-5 text-[17px] font-bold text-lv-text">3. L’ENT en général</h2>
          <div className="space-y-5">
            <Field id="q-likes" label="Ce qui te plaît le plus">
              <textarea id="q-likes" value={form.q_ent_likes || ''} onChange={e => set({ q_ent_likes: e.target.value })} className="lv-input min-h-[110px]" placeholder="Tes fonctionnalités préférées ?" />
            </Field>
            <Field id="q-improve" label="Ce qui manque ou pourrait être mieux">
              <textarea id="q-improve" value={form.q_ent_improvements || ''} onChange={e => set({ q_ent_improvements: e.target.value })} className="lv-input min-h-[110px]" placeholder="Ressenti global libre…" />
            </Field>
          </div>
        </Card>

        <Card index={3} className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-[16px] font-bold text-lv-text">Prêt à envoyer ?</h2>
            <p className="mt-1 text-[14px] text-lv-muted">Tu ne pourras plus modifier tes réponses ensuite.</p>
          </div>
          <button onClick={() => handleSave({ status: 'completed' })} disabled={saving} className="btn btn-primary w-full md:w-auto">
            <Papicon name="check" size={18} /> Envoyer le questionnaire
          </button>
        </Card>
      </div>
    </div>
  )
}
