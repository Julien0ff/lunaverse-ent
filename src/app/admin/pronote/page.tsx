'use client'

import { useCallback, useEffect, useState } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Notice } from '@/components/ui/Notice'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { Switch } from '@/components/ui/Switch'
import { longDate, parisNow } from '@/lib/pronote/time'

interface Account {
  class_name: string
  login: string
  paused: boolean
  last_error: string | null
  warning: string | null
  account_name: string | null
  course_count: number
  homework_count: number
  sync_requested_at: string | null
  last_attempt_at: string | null
  last_synced_at: string | null
}
interface Group { name: string; club: string | null; suggestion: string | null }
interface State { accounts: Account[]; classes: string[]; clubs: string[]; groups: Group[]; noClubSeesAll: boolean }

const API = '/api/admin/pronote/accounts'
const moment = (iso: string) => {
  const at = parisNow(new Date(iso))
  return `${at.date === parisNow().date ? 'aujourd’hui' : longDate(at.date)} à ${at.time.slice(0, 5)}`
}

export default function AdminPronotePage() {
  const [state, setState] = useState<State | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [form, setForm] = useState<{ class_name: string; login: string; password: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(API)
      if (!res.ok) throw new Error()
      setState(await res.json())
    } catch { setMsg({ type: 'error', text: 'Impossible de charger les réglages Pronote.' }) }
  }, [])
  useEffect(() => { load() }, [load])

  // The bot answers within a minute: watch for it while a request is waiting.
  const waiting = !!state?.accounts.some(a => a.sync_requested_at)
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(load, 10_000)
    return () => clearInterval(timer)
  }, [waiting, load])

  const send = async (key: string, method: string, body: unknown, done: string | null, url = API) => {
    setBusy(key); setMsg(null)
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'L’opération a échoué.')
      if (done) setMsg({ type: 'success', text: done })
      await load()
      return true
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message })
      return false
    } finally { setBusy(null) }
  }

  if (!state) return (
    <div className="max-w-4xl">
      <Skeleton className="mb-6 h-10 w-64 rounded-xl" />
      {msg ? <Notice tone="negative">{msg.text}</Notice> : <Skeleton className="h-[320px] rounded-[var(--lv-r-card)]" />}
    </div>
  )

  const freeClasses = state.classes.filter(c => !state.accounts.some(a => a.class_name === c))
  const isNew = !!form && !state.accounts.some(a => a.class_name === form.class_name)
  const accountForm = form && (
    <form
      onSubmit={async e => {
        e.preventDefault()
        if (await send('form', 'PUT', form, 'Compte enregistré. Le bot se connecte à Pronote dans la minute.')) setForm(null)
      }}
      className="mt-5 space-y-4 border-t border-lv-line pt-5"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="pn-class" label="Classe">
          <select id="pn-class" value={form.class_name} disabled={!isNew} onChange={e => setForm({ ...form, class_name: e.target.value })} className="lv-input disabled:opacity-60">
            {(isNew ? freeClasses : [form.class_name]).map(c => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field id="pn-login" label="Identifiant Pronote">
          <input id="pn-login" required autoComplete="off" value={form.login} onChange={e => setForm({ ...form, login: e.target.value })} className="lv-input" />
        </Field>
        <Field id="pn-password" label="Mot de passe">
          <input id="pn-password" required type="password" autoComplete="new-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="lv-input" />
        </Field>
      </div>
      <p className="text-[13px] text-lv-muted">Utilise un élève fictif de la classe, inscrit dans tous les groupes de club. Le mot de passe est chiffré et n’est plus jamais affiché.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setForm(null)} className="btn btn-ghost">Annuler</button>
        <button type="submit" disabled={busy === 'form'} className="btn btn-primary disabled:opacity-50">{busy === 'form' ? <Spinner /> : 'Enregistrer'}</button>
      </div>
    </form>
  )

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Pronote" subtitle="Le bot lit l’emploi du temps et les devoirs toutes les 15 minutes, avec un compte élève par classe." />
      {msg && <Notice tone={msg.type === 'success' ? 'positive' : 'negative'}>{msg.text}</Notice>}

      <Card index={0}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px] font-bold text-lv-text">Comptes de synchro</h2>
          {!form && freeClasses.length > 0 && (
            <button onClick={() => setForm({ class_name: freeClasses.find(c => c === '3GA') || freeClasses[0], login: '', password: '' })} className={state.accounts.length ? 'btn btn-ghost' : 'btn btn-primary'}>
              <Papicon name="add" size={18} /> Ajouter un compte
            </button>
          )}
        </div>
        {!state.accounts.length && !form && <p className="mt-2 text-[14px] text-lv-text-2">Aucun compte pour l’instant : l’emploi du temps et les devoirs ne sont pas synchronisés.</p>}

        <ul className="mt-4 space-y-3">
          {state.accounts.map(a => (
            <li key={a.class_name} className="rounded-[16px] bg-[var(--lv-active)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-bold text-lv-text">{a.class_name}</h3>
                {a.sync_requested_at ? <Badge tone="accent">Synchro demandée</Badge>
                  : a.paused ? <Badge tone="negative">En pause</Badge>
                  : a.last_error ? <Badge tone="warning">Nouvel essai bientôt</Badge>
                  : a.last_synced_at ? <Badge tone="positive">À jour</Badge> : <Badge>Jamais synchronisé</Badge>}
              </div>
              <p className="mt-1 text-[13px] text-lv-text-2 [overflow-wrap:anywhere]">
                {a.account_name || a.login}
                {a.last_synced_at && <> · {a.course_count} cours et {a.homework_count} devoir{a.homework_count > 1 ? 's' : ''} sur 3 semaines · {moment(a.last_synced_at)}</>}
              </p>
              {a.last_error && <Notice tone="negative" className="mt-3">{a.last_error}</Notice>}
              {a.warning && <Notice tone="warning" className="mt-3">{a.warning}</Notice>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => send(a.class_name, 'POST', { class_name: a.class_name }, null)}
                  disabled={busy === a.class_name || !!a.sync_requested_at}
                  className="btn btn-primary disabled:opacity-50"
                >
                  {busy === a.class_name || a.sync_requested_at ? <><Spinner /> En attente du bot</> : a.paused ? 'Réessayer' : 'Synchroniser'}
                </button>
                <button onClick={() => setForm({ class_name: a.class_name, login: a.login, password: '' })} className="btn btn-ghost">Changer le compte</button>
                <button
                  onClick={() => { if (confirm(`Arrêter la synchro de la ${a.class_name} ?`)) send(a.class_name, 'DELETE', null, 'Compte retiré.', `${API}?class=${encodeURIComponent(a.class_name)}`) }}
                  className="btn btn-ghost"
                >Retirer</button>
              </div>
            </li>
          ))}
        </ul>
        {accountForm}
      </Card>

      <Card index={1}>
        <h2 className="text-[17px] font-bold text-lv-text">Groupes et clubs</h2>
        <p className="mt-1 text-[14px] text-lv-text-2">Relie chaque groupe Pronote à un club : seuls ses membres verront ses cours. Un groupe non relié reste visible par toute la classe.</p>
        {!state.groups.length ? (
          <p className="mt-4 text-[14px] text-lv-muted">Les groupes apparaîtront ici après la première synchro.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {state.groups.map((g, i) => (
              <li key={g.name} className="grid items-center gap-2 rounded-[16px] bg-[var(--lv-active)] p-4 sm:grid-cols-[1fr_auto_auto]">
                <label htmlFor={`group-${i}`} className="min-w-0 text-[14px] font-semibold text-lv-text [overflow-wrap:anywhere]">{g.name}</label>
                {!g.club && g.suggestion ? (
                  <button disabled={busy === g.name} onClick={() => send(g.name, 'PATCH', { group: g.name, club: g.suggestion }, null)} className="btn btn-primary disabled:opacity-50">
                    Relier à {g.suggestion}
                  </button>
                ) : <span className="hidden sm:block" />}
                <select id={`group-${i}`} value={g.club || ''} disabled={busy === g.name} onChange={e => send(g.name, 'PATCH', { group: g.name, club: e.target.value || null }, null)} className="lv-input sm:w-56">
                  <option value="">Non relié</option>
                  {Array.from(new Set([...state.clubs, ...(g.club ? [g.club] : [])])).map(c => <option key={c}>{c}</option>)}
                </select>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Switch
        checked={state.noClubSeesAll}
        disabled={busy === 'noclub'}
        onChange={next => send('noclub', 'PATCH', { noClubSeesAll: next }, null)}
        label="Les élèves sans club voient tous les cours de club"
        description="À désactiver quand les clubs de tous les élèves sont renseignés dans Inscriptions."
      />
    </div>
  )
}
