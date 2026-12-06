'use client'

import { useState, useEffect, useRef } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { Spinner } from '@/components/ui/Spinner'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import clsx from 'clsx'

/** 1–10 rating as a row of pressable numbers. */
function Scale({ label, value, onChange }: { label: string; value?: number | null; onChange: (n: number) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">{label}</legend>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-pressed={value === n}
            className={clsx('lv-press h-11 rounded-[10px] text-[14px] font-bold tabular-nums transition-colors',
              value === n ? 'bg-[var(--lv-accent)] text-white' : value != null && n < value ? 'bg-[rgba(51,70,255,.22)] text-lv-text' : 'bg-[var(--lv-active)] text-lv-text-2 hover:text-lv-text')}>
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Two-option toggle. */
function Pick<T>({ label, value, options, onChange }: { label: string; value: T; options: [T, string, React.ReactNode?][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">{label}</legend>
      <div className="grid grid-cols-2 gap-1.5">
        {options.map(([v, text, icon]) => (
          <button key={String(v)} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
            className={clsx('lv-press flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] text-[14px] font-semibold',
              value === v ? 'bg-[var(--lv-accent)] text-white' : 'bg-[var(--lv-active)] text-lv-text-2 hover:text-lv-text')}>
            {icon}{text}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export default function SatisfactionDetailPage() {
  const params = useParams()
  const router = useRouter()
  
  const [form, setForm] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Search states
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)

  const id = params?.id as string

  useEffect(() => {
    fetch(`/api/admin/satisfaction/${id}`)
      .then(res => res.json())
      .then(data => {
        if (data.form) setForm(data.form)
      })
      .finally(() => setLoading(false))
  }, [id])

  const handleSearch = (q: string) => {
    setSearchQuery(q)
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    
    if (q.length < 3) {
      setSearchResults([])
      return
    }
    setSearching(true)
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/discord/members?q=${encodeURIComponent(q)}`)
        const data = await res.json()
        if (!res.ok) {
          console.error("Discord search failed:", data)
        }
        setSearchResults(data.members || [])
      } catch (e) {
        console.error(e)
      } finally {
        setSearching(false)
      }
    }, 1200)
  }

  const selectCandidate = (member: any) => {
    const username = member.user?.global_name || member.user?.username
    setForm((prev: any) => ({
      ...prev,
      target_discord_id: member.user.id,
      target_username: username
    }))
    setSearchQuery(username)
    setSearchResults([])
  }

  const handleSave = async (customUpdates?: any) => {
    setSaving(true)
    const payload = customUpdates ? { ...form, ...customUpdates } : { ...form }
    delete payload.profile
    delete payload.id
    delete payload.created_at
    delete payload.updated_at
    delete payload.target_username
    try {
      const res = await fetch(`/api/admin/satisfaction/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (res.ok) {
        const data = await res.json()
        setForm(data.form)
        if (customUpdates?.status === 'completed') {
           router.push('/admin/satisfaction')
        }
      } else {
        const err = await res.json()
        alert(`Erreur de sauvegarde: ${err.error || 'Erreur inconnue'}`)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce questionnaire ?')) return
    try {
      const res = await fetch(`/api/admin/satisfaction/${id}`, { method: 'DELETE' })
      if (res.ok) router.push('/admin/satisfaction')
    } catch (e) {
      console.error(e)
    }
  }

  if (loading) return (
    <div className="max-w-5xl">
      <Skeleton className="mb-6 h-10 w-72 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]"><Skeleton className="h-60 rounded-[var(--lv-r-card)]" /><Skeleton className="h-[560px] rounded-[var(--lv-r-card)]" /></div>
    </div>
  )
  if (!form) return <EmptyBlock icon="paper" title="Questionnaire introuvable" action={<Link href="/admin/satisfaction" className="btn btn-ghost">Retour à la liste</Link>} />

  const done = form.status === 'completed'

  return (
    <div className="max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link href="/admin/satisfaction" aria-label="Retour aux questionnaires" className="flex h-11 w-11 items-center justify-center rounded-xl bg-lv-card text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text">
          <Papicon name="chevron-left" size={20} />
        </Link>
        <h1 className="mr-auto flex flex-wrap items-center gap-2 text-[28px] font-extrabold tracking-[-.02em] text-lv-text md:text-[32px]">
          Questionnaire <Badge tone={done ? 'positive' : 'neutral'}>{done ? 'Clôturé' : 'Brouillon'}</Badge>
        </h1>
        <button onClick={handleDelete} aria-label="Supprimer le questionnaire" className="flex h-11 w-11 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card hover:text-lv-negative">
          <Papicon name="trash" size={18} />
        </button>
        <button onClick={() => handleSave()} disabled={saving} className="btn btn-ghost disabled:opacity-50">{saving ? <Spinner /> : 'Enregistrer'}</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] lg:items-start">
        <Card index={0} className="lg:sticky lg:top-6">
          <h2 className="mb-3 text-[16px] font-bold text-lv-text">Personne interrogée</h2>
          {form.profile && (
            <div className="mb-4 flex items-center gap-3 rounded-[14px] bg-[var(--lv-active)] p-3">
              {form.profile.avatar_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={form.profile.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" />
                : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-lv-card text-[14px] font-bold uppercase text-lv-text-2">{form.profile.username?.[0] || '?'}</span>}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-lv-text">{form.profile.nickname_rp || form.profile.username}</p>
                <p className="truncate text-[12px] text-lv-muted">@{form.profile.username}</p>
              </div>
            </div>
          )}
          <div className="relative">
            <label htmlFor="sat-search" className="mb-2 block text-[14px] font-semibold text-lv-text-2">{form.profile ? 'Changer de membre' : 'Chercher un membre Discord'}</label>
            <div className="relative">
              <Papicon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lv-muted" />
              <input id="sat-search" type="search" autoComplete="off" className="lv-input !pl-10"
                value={searchQuery || (form.target_discord_id === 'pending_selection' ? '' : form.target_discord_id) || ''}
                onChange={e => handleSearch(e.target.value)} placeholder="3 lettres minimum" />
              {searching && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2" />}
            </div>
            {searchResults.length > 0 && (
              <div className="lv-drop absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-[14px] border border-lv-line bg-lv-card shadow-2xl">
                {searchResults.map((m: any) => (
                  <button key={m.user.id} type="button" onClick={() => selectCandidate(m)} className="flex min-h-[52px] w-full items-center gap-3 px-3 text-left hover:bg-lv-card-hover">
                    {m.user.avatar
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={`https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png`} alt="" className="h-8 w-8 rounded-full" />
                      : <span className="h-8 w-8 rounded-full bg-[var(--lv-active)]" />}
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-lv-text">{m.user.global_name || m.user.username}</p>
                      <p className="truncate text-[12px] text-lv-muted">{m.user.username}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card index={1}>
            <h2 className="mb-4 text-[16px] font-bold text-lv-text"><span className="text-lv-muted">1 ·</span> Inscription et arrivée</h2>
            <div className="space-y-5">
              <Scale label="Simplicité de l’inscription" value={form.q_reg_simplicity} onChange={n => setForm({ ...form, q_reg_simplicity: n })} />
              <Scale label="Accueil sur le serveur Discord" value={form.q_reg_speed} onChange={n => setForm({ ...form, q_reg_speed: n })} />
            </div>
          </Card>

          <Card index={2}>
            <h2 className="mb-4 text-[16px] font-bold text-lv-text"><span className="text-lv-muted">2 ·</span> Pronote</h2>
            <div className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Pick label="Appareil principal" value={form.q_pronote_device} onChange={v => setForm({ ...form, q_pronote_device: v })}
                  options={[['PC', 'Ordinateur', <Papicon key="g" name="grid" size={18} />], ['Mobile', 'Téléphone', <Papicon key="p" name="phone" size={18} />]]} />
                <Pick label="La connexion a marché ?" value={form.q_pronote_worked} onChange={v => setForm({ ...form, q_pronote_worked: v })}
                  options={[[true, 'Oui'], [false, 'Non, ça bloque']]} />
              </div>
              <Field id="q-pronote" label="Bugs ou suggestions">
                <textarea id="q-pronote" value={form.q_pronote_exp || ''} onChange={e => setForm({ ...form, q_pronote_exp: e.target.value })} placeholder="Ressenti, problèmes rencontrés…" className="lv-input min-h-[90px]" />
              </Field>
            </div>
          </Card>

          <Card index={3}>
            <h2 className="mb-4 text-[16px] font-bold text-lv-text"><span className="text-lv-muted">3 ·</span> L’ENT en général</h2>
            <div className="space-y-4">
              <Field id="q-likes" label="Ce qui plaît le plus">
                <textarea id="q-likes" value={form.q_ent_likes || ''} onChange={e => setForm({ ...form, q_ent_likes: e.target.value })} placeholder="Fonctionnalités préférées…" className="lv-input min-h-[90px]" />
              </Field>
              <Field id="q-improve" label="Ce qui manque ou pourrait être mieux">
                <textarea id="q-improve" value={form.q_ent_improvements || ''} onChange={e => setForm({ ...form, q_ent_improvements: e.target.value })} placeholder="Ressenti libre…" className="lv-input min-h-[90px]" />
              </Field>
            </div>
          </Card>

          <div className="flex flex-col-reverse items-stretch gap-3 rounded-[var(--lv-r-card)] bg-lv-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-lv-muted">« Enregistrer » garde le brouillon. Clôturer l’archive dans les résultats.</p>
            <button onClick={() => handleSave({ status: 'completed' })} disabled={saving} className="btn btn-primary disabled:opacity-50">Clôturer le questionnaire</button>
          </div>
        </div>
      </div>
    </div>
  )
}
