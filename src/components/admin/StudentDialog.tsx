'use client'

import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Notice } from '@/components/ui/Notice'
import { Spinner } from '@/components/ui/Spinner'

export interface StudentDraft {
  id?: string
  discord_id: string
  prenom: string
  nom: string
  dob: string
  classe: string
  options: string[]
}
export const EMPTY_STUDENT: StudentDraft = { discord_id: '', prenom: '', nom: '', dob: '', classe: '', options: [] }

interface Member { id: string; name: string; username: string }

/** Adds a student enrolled by ticket (no id), or edits the class and clubs of one. */
export function StudentDialog({ draft, classes, clubs, onClose, onSaved }: {
  draft: StudentDraft | null
  classes: string[]
  clubs: string[]
  onClose: () => void
  onSaved: (warning: string | null) => void
}) {
  const [form, setForm] = useState<StudentDraft>(EMPTY_STUDENT)
  const [query, setQuery] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [member, setMember] = useState<Member | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const adding = !form.id

  useEffect(() => {
    if (!draft) return
    setForm(draft); setQuery(''); setMembers([]); setMember(null); setError('')
  }, [draft])

  // Search Discord members while typing
  useEffect(() => {
    if (!draft || query.trim().length < 2) { setMembers([]); return }
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/discord/members?q=${encodeURIComponent(query.trim())}`)
        if (!res.ok || stale) return
        const data = await res.json()
        if (!stale) setMembers((data.members || []).map((m: any) => ({ id: m.user.id, name: m.nick || m.user.global_name || m.user.username, username: m.user.username })))
      } catch { /* the list just stays empty */ }
    }, 300)
    return () => { stale = true; clearTimeout(timer) }
  }, [query, draft])

  const set = (patch: Partial<StudentDraft>) => setForm(f => ({ ...f, ...patch }))
  const toggleClub = (c: string) => set({ options: form.options.includes(c) ? form.options.filter(o => o !== c) : [...form.options, c] })
  // A club removed from the list stays visible for a student who has it
  const shownClubs = Array.from(new Set([...clubs, ...(draft?.options || [])]))
  const ready = form.classe && (!adding || (form.discord_id && form.prenom.trim() && form.nom.trim()))

  const save = async () => {
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/admin/inscriptions', {
        method: adding ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'L’enregistrement a échoué.'); return }
      onSaved(data.warning || null)
    } catch {
      setError('Connexion impossible. Réessaie.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={draft !== null}
      onClose={onClose}
      title={adding ? 'Ajouter un élève' : `Modifier ${form.prenom} ${form.nom.toUpperCase()}`}
      footer={<>
        <button onClick={onClose} className="btn btn-ghost">Annuler</button>
        <button onClick={save} disabled={!ready || saving} className="btn btn-primary disabled:opacity-50">{saving ? <Spinner /> : adding ? 'Ajouter l’élève' : 'Enregistrer'}</button>
      </>}
    >
      <div className="space-y-5">
        {error && <Notice tone="negative">{error}</Notice>}
        {adding && <>
          {member ? (
            <div className="flex items-center justify-between gap-3 rounded-[16px] bg-lv-card px-4 py-3">
              <p className="min-w-0 truncate text-[15px] font-semibold text-lv-text">{member.name} <span className="font-normal text-lv-muted">@{member.username}</span></p>
              <button onClick={() => { setMember(null); set({ discord_id: '' }) }} className="btn btn-ghost">Changer</button>
            </div>
          ) : (
            <Field id="st-member" label="Membre Discord" hint="Tape au moins 2 lettres de son pseudo.">
              <input id="st-member" value={query} onChange={e => setQuery(e.target.value)} autoComplete="off" className="lv-input" />
              {members.length > 0 && (
                <ul className="mt-2 max-h-[220px] overflow-y-auto rounded-[16px] bg-lv-card p-1">
                  {members.map(m => (
                    <li key={m.id}>
                      <button onClick={() => { setMember(m); set({ discord_id: m.id }) }} className="flex min-h-[44px] w-full items-center gap-2 rounded-[12px] px-3 text-left text-[14px] font-semibold text-lv-text hover:bg-lv-card-hover">
                        {m.name} <span className="font-normal text-lv-muted">@{m.username}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="st-prenom" label="Prénom RP"><input id="st-prenom" maxLength={60} value={form.prenom} onChange={e => set({ prenom: e.target.value })} className="lv-input" /></Field>
            <Field id="st-nom" label="Nom RP"><input id="st-nom" maxLength={60} value={form.nom} onChange={e => set({ nom: e.target.value })} className="lv-input" /></Field>
          </div>
          <Field id="st-dob" label="Date de naissance RP (facultatif)"><input id="st-dob" maxLength={60} placeholder="01/01/2010" value={form.dob} onChange={e => set({ dob: e.target.value })} className="lv-input" /></Field>
        </>}
        <Field id="st-classe" label="Classe">
          <select id="st-classe" value={form.classe} onChange={e => set({ classe: e.target.value })} className="lv-input">
            <option value="" disabled>Choisir une classe</option>
            {classes.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold text-lv-text-2">Clubs et spécialités</legend>
          {shownClubs.length === 0 ? <p className="text-[14px] text-lv-muted">Aucun club. Ajoute-les dans « Spécialités & Clubs ».</p> : (
            <div className="flex flex-wrap gap-2">
              {shownClubs.map(c => {
                const on = form.options.includes(c)
                return (
                  <button key={c} type="button" aria-pressed={on} onClick={() => toggleClub(c)}
                    className={clsx('lv-press min-h-[44px] rounded-full px-4 text-[14px] font-semibold', on ? 'bg-[var(--lv-accent)] text-white' : 'bg-lv-card text-lv-text-2 hover:bg-lv-card-hover')}>
                    {c}
                  </button>
                )
              })}
            </div>
          )}
        </fieldset>
        {!adding && <p className="text-[13px] text-lv-muted">Le pseudo et les rôles Discord de l’élève suivent. Ses autres rôles ne changent pas.</p>}
      </div>
    </Modal>
  )
}
