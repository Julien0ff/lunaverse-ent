'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Papicon } from '@/components/icons/Papicon'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { Spinner } from '@/components/ui/Spinner'
import Link from 'next/link'
import clsx from 'clsx'
import { useLanguage } from '@/context/LanguageContext'

export default function EntretienDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { t } = useLanguage()

  const [interview, setInterview] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)

  // Channels for Phase 1 planning
  const [vocalChannels, setVocalChannels] = useState<any[]>([])

  // Reschedule decision states
  const [processingRescheduleId, setProcessingRescheduleId] = useState<string | null>(null)
  const [refusalModalReqId, setRefusalModalReqId] = useState<string | null>(null)
  const [refusalReasonInput, setRefusalReasonInput] = useState('')

  const id = params?.id as string

  useEffect(() => {
    fetch(`/api/admin/interviews/${id}`)
      .then(res => res.json())
      .then(data => {
        if (data.interview) {
          setInterview(data.interview)
        }
      })
      .finally(() => setLoading(false))
      
    // Fetch voice channels for scheduling
    fetch('/api/discord/channels')
      .then(res => res.json())
      .then(data => {
        if (data.channels) {
          setVocalChannels(data.channels)
        }
      })
      .catch(console.error)
  }, [id])

  const handleSearch = async (q: string) => {
    setSearchQuery(q)
    if (q.length < 3) {
      setSearchResults([])
      return
    }
    setSearching(true)
    try {
      const res = await fetch(`/api/discord/members?q=${encodeURIComponent(q)}`)
      const data = await res.json()
      setSearchResults(data.members || [])
    } catch (e) {
      console.error(e)
    } finally {
      setSearching(false)
    }
  }

  const selectCandidate = (member: any) => {
    const username = member.user?.global_name || member.user?.username
    setInterview((prev: any) => ({
      ...prev,
      candidate_discord_id: member.user.id,
      // Just a default split for RP name, can be edited manually
      rp_firstname: username.split(' ')[0] || username,
      rp_lastname: username.split(' ')[1] || ''
    }))
    setSearchQuery('')
    setSearchResults([])
  }

  const handleSave = async (customUpdates?: any) => {
    setSaving(true)
    const payload = { ...interview, ...customUpdates }
    try {
      const res = await fetch(`/api/admin/interviews/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (res.ok) {
        const data = await res.json()
        setInterview(data.interview)
        if (customUpdates?.status && customUpdates.status !== 'draft') {
          router.push('/admin/entretiens')
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cet entretien ?')) return
    try {
      const res = await fetch(`/api/admin/interviews/${id}`, { method: 'DELETE' })
      if (res.ok) router.push('/admin/entretiens')
    } catch (e) {
      console.error(e)
    }
  }

  const handleQuestionChange = (index: number, field: string, value: any) => {
    const updatedQs = [...(interview.questions_data || [])]
    updatedQs[index] = { ...updatedQs[index], [field]: value }

    // Recalculate interview note
    let totalPoints = 0
    updatedQs.forEach(q => {
      if (q.isGraded && q.note !== null && !isNaN(q.note)) {
        totalPoints += parseFloat(q.note)
      }
    })

    setInterview((prev: any) => ({
      ...prev,
      questions_data: updatedQs,
      interview_note: totalPoints
    }))
  }

  const handleRescheduleDecision = async (requestId: string, decision: 'accept' | 'refuse', refusalReason?: string) => {
    setProcessingRescheduleId(requestId)
    try {
      const res = await fetch(`/api/admin/interviews/${id}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          decision,
          refusal_reason: refusalReason,
          vocal_channel_name: interview.vocal_channel_name
        })
      })

      const data = await res.json()
      if (res.ok && data.interview) {
        setInterview(data.interview)
        setRefusalModalReqId(null)
        setRefusalReasonInput('')
      } else {
        alert(data.error || 'Erreur lors du traitement de la demande.')
      }
    } catch (e) {
      console.error(e)
      alert('Erreur réseau lors de la mise à jour.')
    } finally {
      setProcessingRescheduleId(null)
    }
  }

  if (loading) return (
    <div>
      <Skeleton className="mb-6 h-10 w-72 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]"><Skeleton className="h-[480px] rounded-[var(--lv-r-card)]" /><Skeleton className="h-[640px] rounded-[var(--lv-r-card)]" /></div>
    </div>
  )
  if (!interview) return <EmptyBlock icon="user" title="Entretien introuvable" action={<Link href="/admin/entretiens" className="btn btn-ghost">Retour à la liste</Link>} />

  const roleHasQuestions = ['Professeur', 'AED', 'Surveillant'].includes(interview.target_role)
  const STATUS: Record<string, { label: string; tone: 'positive' | 'negative' | 'accent' | 'warning' | 'neutral' }> = {
    accepted: { label: 'Accepté', tone: 'positive' },
    refused: { label: 'Refusé', tone: 'negative' },
    scheduled: { label: 'Oral planifié', tone: 'accent' },
    pending: { label: 'À analyser', tone: 'warning' },
  }
  const st = STATUS[interview.status] ?? { label: 'Brouillon', tone: 'neutral' as const }
  const phase1 = ['draft', 'pending'].includes(interview.status)
  const writtenQs = (interview.questions_data ?? []).filter((q: any) => !q.isOral)
  const oralCount = (interview.questions_data ?? []).filter((q: any) => q.isOral).length
  const requests: any[] = Array.isArray(interview.reschedule_requests) ? interview.reschedule_requests : []
  const pendingCount = requests.filter(r => r.status === 'pending').length
  const fmt = (d: string, style: 'short' | 'full' = 'short') => new Date(d).toLocaleString('fr-FR', { dateStyle: style, timeStyle: 'short' })
  const h2 = 'text-[16px] font-bold text-lv-text'

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link href="/admin/entretiens" aria-label="Retour aux entretiens" className="flex h-11 w-11 items-center justify-center rounded-xl bg-lv-card text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text">
          <Papicon name="chevron-left" size={20} />
        </Link>
        <div className="mr-auto min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-[28px] font-extrabold tracking-[-.02em] text-lv-text md:text-[32px]">
            {`${interview.rp_firstname || ''} ${interview.rp_lastname || ''}`.trim() || 'Entretien'} <Badge tone={st.tone}>{st.label}</Badge>
          </h1>
          <p className="text-[13px] text-lv-muted">{interview.target_role} · créé le {fmt(interview.created_at)}</p>
        </div>
        <button onClick={handleDelete} aria-label="Supprimer l’entretien" className="flex h-11 w-11 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card hover:text-lv-negative">
          <Papicon name="trash" size={18} />
        </button>
        <button onClick={() => handleSave()} disabled={saving} className="btn btn-ghost disabled:opacity-50">{saving ? <Spinner /> : 'Enregistrer'}</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:items-start">
        {/* Candidate & convocation */}
        <Card index={0} className="lg:sticky lg:top-6">
          <h2 className={clsx(h2, 'mb-3')}>Candidat</h2>
          {interview.profile && (
            <div className="mb-4 flex items-center gap-3 rounded-[14px] bg-[var(--lv-active)] p-3">
              {interview.profile.avatar_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={interview.profile.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" />
                : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-lv-card text-[14px] font-bold uppercase text-lv-text-2">{interview.profile.username?.[0] || '?'}</span>}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-lv-text">{interview.profile.nickname_rp || interview.profile.username}</p>
                <p className="truncate text-[12px] text-lv-muted">@{interview.profile.username}</p>
              </div>
            </div>
          )}
          <div className="space-y-4">
            <div className="relative">
              <label htmlFor="iv-search" className="mb-2 block text-[14px] font-semibold text-lv-text-2">{interview.profile ? 'Changer de membre Discord' : 'Membre Discord'}</label>
              <div className="relative">
                <Papicon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lv-muted" />
                <input id="iv-search" type="search" autoComplete="off" value={searchQuery} onChange={e => handleSearch(e.target.value)} placeholder="Nom Discord…" className="lv-input !pl-10" />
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
            <div className="grid grid-cols-2 gap-3">
              <Field id="iv-first" label="Prénom RP"><input id="iv-first" type="text" value={interview.rp_firstname} onChange={e => setInterview({ ...interview, rp_firstname: e.target.value })} className="lv-input" /></Field>
              <Field id="iv-last" label="Nom RP"><input id="iv-last" type="text" value={interview.rp_lastname} onChange={e => setInterview({ ...interview, rp_lastname: e.target.value })} className="lv-input" /></Field>
            </div>
            <Field id="iv-role" label="Poste visé" hint="Changer de poste enregistre et régénère les questions.">
              <select id="iv-role" value={interview.target_role} className="lv-input" onChange={e => {
                const newRole = e.target.value
                setInterview({ ...interview, target_role: newRole })
                handleSave({ target_role: newRole })
              }}>
                <option value="Professeur">Professeur</option>
                <option value="AED">AED (surveillant)</option>
                <option value="Infirmier">Infirmier</option>
                <option value="Psy">Psychologue</option>
              </select>
            </Field>
            <div className="border-t border-lv-line pt-4">
              <p className="mb-3 text-[14px] font-semibold text-lv-text">Convocation à l’oral</p>
              <div className="space-y-3">
                <Field id="iv-when" label="Date et heure">
                  <input id="iv-when" type="datetime-local" className="lv-input"
                    value={interview.scheduled_at ? new Date(new Date(interview.scheduled_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                    onChange={e => setInterview({ ...interview, scheduled_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                </Field>
                <Field id="iv-vocal" label="Salon vocal">
                  <select id="iv-vocal" value={interview.vocal_channel_name || ''} onChange={e => setInterview({ ...interview, vocal_channel_name: e.target.value })} className="lv-input">
                    <option value="">Choisir un salon</option>
                    {vocalChannels.map(ch => <option key={ch.id} value={ch.name}>{ch.name}</option>)}
                  </select>
                </Field>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          {/* Phase 1 — written file */}
          <Card index={1}>
            <div className="mb-4 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--lv-active)] text-[13px] font-bold text-lv-text-2">1</span>
              <h2 className={h2}>Dossier écrit</h2>
            </div>
            {writtenQs.length === 0 ? (
              <p className="py-4 text-center text-[14px] text-lv-muted">Aucune donnée de dossier.</p>
            ) : (
              <dl className="space-y-2">
                {writtenQs.map((q: any, i: number) => (
                  <div key={q.id || i} className="rounded-[14px] bg-[var(--lv-active)] p-4">
                    <dt>
                      <span className="text-[11px] font-semibold uppercase tracking-[.08em] text-lv-muted">{q.category}</span>
                      <p className="text-[14px] font-semibold text-lv-text">{q.question}</p>
                    </dt>
                    <dd className={clsx('mt-1 whitespace-pre-wrap text-[14px] [overflow-wrap:anywhere]', q.response ? 'text-lv-text-2' : 'italic text-lv-muted')}>{q.response || 'Non fourni'}</dd>
                  </div>
                ))}
              </dl>
            )}
            {phase1 && (
              <div className="mt-5 flex flex-col gap-4 border-t border-lv-line pt-5 sm:flex-row sm:items-end">
                <Field id="iv-dossier" label="Note du dossier (/ 20)">
                  <input id="iv-dossier" type="number" min="0" max="20" inputMode="decimal" placeholder="14" value={interview.dossier_note || ''} className="lv-input tabular-nums sm:w-32"
                    onChange={e => {
                      const d = parseFloat(e.target.value) || 0
                      const o = parseFloat(interview.interview_note) || 0
                      const g = ((d + (o * 2)) / 3).toFixed(2)
                      setInterview({ ...interview, dossier_note: e.target.value, global_note: g })
                    }} />
                </Field>
                <div className="flex flex-wrap gap-2 sm:ml-auto">
                  <button onClick={() => handleSave({ status: 'refused' })} className="btn btn-ghost">Refuser le dossier</button>
                  <button onClick={() => {
                    if (!interview.scheduled_at || !interview.vocal_channel_name) {
                      alert('Choisissez une date et un salon vocal avant de planifier l’oral.')
                      return
                    }
                    handleSave({ status: 'scheduled' })
                  }} className="btn btn-primary"><Papicon name="clock" size={18} /> Planifier l’oral</button>
                </div>
              </div>
            )}
          </Card>

          {/* Phase 2 — oral */}
          {!phase1 && (
            <>
              {roleHasQuestions && (
                <Card index={2}>
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--lv-active)] text-[13px] font-bold text-lv-text-2">2</span>
                    <h2 className={clsx(h2, 'mr-auto')}>Questions de l’oral</h2>
                    <Badge tone="accent">Oral {interview.interview_note || 0} / 20</Badge>
                  </div>
                  {oralCount > 0 ? (
                    <ol className="space-y-2">
                      {interview.questions_data.map((q: any, i: number) => q.isOral && (
                        <li key={q.id} className="rounded-[14px] bg-[var(--lv-active)] p-4">
                          <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <span className="text-[11px] font-semibold uppercase tracking-[.08em] text-lv-muted">{q.category}</span>
                              <p className="text-[14px] font-semibold text-lv-text">{q.question}</p>
                            </div>
                            {q.isGraded ? (
                              <div className="flex flex-shrink-0 items-center gap-1 rounded-[10px] bg-lv-bg/60 p-1">
                                <input type="number" min="0" max={q.maxPoints} step="0.5" inputMode="decimal" value={q.note || ''} placeholder="–" aria-label={`Note sur ${q.maxPoints}`}
                                  onChange={e => handleQuestionChange(i, 'note', e.target.value)}
                                  className="h-9 w-14 rounded-[8px] bg-transparent text-center text-[14px] font-bold tabular-nums text-lv-text outline-none focus:bg-[var(--lv-active)]" />
                                <span className="pr-2 text-[13px] text-lv-muted">/ {q.maxPoints}</span>
                              </div>
                            ) : <Badge>Non noté</Badge>}
                          </div>
                          <textarea value={q.response || ''} onChange={e => handleQuestionChange(i, 'response', e.target.value)} aria-label="Notes sur la réponse"
                            placeholder="Notes sur la réponse (facultatif)…" className="lv-input mt-3 min-h-[64px] text-[14px]" />
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="py-4 text-center text-[14px] text-lv-muted">Aucune question pour ce poste. Enregistrez pour les générer.</p>
                  )}
                </Card>
              )}

              <Card index={3}>
                <h2 className={clsx(h2, 'mb-4')}>Bilan et décision</h2>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-[14px] bg-[var(--lv-active)] p-3">
                    <p className="text-[12px] text-lv-muted">Dossier · coef 1</p>
                    <p className="text-[22px] font-extrabold tabular-nums text-lv-text">{interview.dossier_note || 0}</p>
                  </div>
                  <label htmlFor="iv-oral" className="rounded-[14px] bg-[var(--lv-active)] p-3">
                    <span className="block text-[12px] text-lv-muted">Oral · coef 2</span>
                    <input id="iv-oral" type="number" min="0" max="20" step="0.5" inputMode="decimal" value={interview.interview_note || ''}
                      onChange={e => {
                        const o = parseFloat(e.target.value) || 0
                        const d = parseFloat(interview.dossier_note) || 0
                        const g = ((d + (o * 2)) / 3).toFixed(2)
                        setInterview({ ...interview, interview_note: e.target.value, global_note: g })
                      }}
                      className="w-full bg-transparent text-[22px] font-extrabold tabular-nums text-lv-text outline-none" />
                  </label>
                  <div className="rounded-[14px] p-3" style={{ background: 'var(--lv-gradient)' }}>
                    <p className="text-[12px] text-white/70">Moyenne</p>
                    <p className="text-[22px] font-extrabold tabular-nums text-white">{interview.global_note || '—'}<span className="text-[14px] font-semibold text-white/60"> / 20</span></p>
                  </div>
                </div>
                <div className="mt-4"><Field id="iv-obs" label="Observation finale">
                  <textarea id="iv-obs" value={interview.observation || ''} onChange={e => setInterview({ ...interview, observation: e.target.value })} placeholder="Synthèse de l’entretien…" className="lv-input min-h-[110px]" />
                </Field></div>
                {interview.status === 'scheduled' && (
                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-lv-line pt-4">
                    <button onClick={() => handleSave({ status: 'refused' })} className="btn btn-error">Refuser</button>
                    <button onClick={() => handleSave({ status: 'accepted' })} className="btn btn-primary"><Papicon name="check" size={18} /> Accepter</button>
                  </div>
                )}
              </Card>
            </>
          )}

          {/* Reschedule requests */}
          <Card index={4}>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h2 className={clsx(h2, 'mr-auto')}>Demandes de report · {requests.length}</h2>
              {pendingCount > 0 && <Badge tone="warning">{pendingCount} en attente</Badge>}
            </div>
            <p className="mb-4 text-[13px] text-lv-muted">Quand le candidat signale une indisponibilité depuis l’ENT, sa demande arrive ici.</p>
            {requests.length === 0 ? (
              <p className="py-4 text-center text-[14px] text-lv-muted">Aucune demande de report.</p>
            ) : (
              <ul className="space-y-2">
                {requests.slice().reverse().map((req: any, index: number) => {
                  const isPending = req.status === 'pending'
                  const isProcessing = processingRescheduleId === req.id
                  const tone = isPending ? 'warning' : req.status === 'accepted' ? 'positive' : req.status === 'refused' ? 'negative' : 'neutral'
                  const label = isPending ? 'En attente' : req.status === 'accepted' ? 'Acceptée · date appliquée' : req.status === 'refused' ? 'Refusée' : req.status
                  return (
                    <li key={req.id || index} className="rounded-[16px] bg-[var(--lv-active)] p-4">
                      <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-lv-muted">
                        <Badge tone={tone}>{label}</Badge>
                        <span>Demandée le {fmt(req.created_at)}</span>
                        {req.reviewed_at && <span>· traitée le {fmt(req.reviewed_at)}</span>}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-[12px] bg-lv-bg/50 p-3">
                          <p className="text-[12px] text-lv-muted">Date prévue</p>
                          <p className={clsx('text-[14px] font-semibold', isPending ? 'text-lv-text-2 line-through decoration-lv-muted' : 'text-lv-text-2')}>{req.original_date ? fmt(req.original_date, 'full') : 'Non définie'}</p>
                        </div>
                        <div className="rounded-[12px] bg-lv-bg/50 p-3">
                          <p className="text-[12px] text-lv-muted">Date proposée</p>
                          <p className="text-[14px] font-semibold text-lv-text">{fmt(req.proposed_date, 'full')}</p>
                        </div>
                      </div>
                      <p className="mt-3 text-[14px] text-lv-text-2 [overflow-wrap:anywhere]"><span className="text-lv-muted">Motif · </span>« {req.reason} »</p>
                      {req.refusal_reason && <p className="mt-1 text-[13px] text-lv-negative">Refus : {req.refusal_reason}</p>}

                      {isPending && (
                        refusalModalReqId === req.id ? (
                          <div className="mt-3 space-y-2 border-t border-lv-line pt-3">
                            <Field id={`rr-${req.id}`} label="Motif du refus" hint="Envoyé au candidat en message privé Discord.">
                              <input id={`rr-${req.id}`} type="text" autoFocus value={refusalReasonInput} onChange={e => setRefusalReasonInput(e.target.value)}
                                placeholder="ex. créneau indisponible pour le jury, proposez un soir" className="lv-input" />
                            </Field>
                            <div className="flex justify-end gap-2">
                              <button onClick={() => { setRefusalModalReqId(null); setRefusalReasonInput('') }} className="btn btn-ghost">Annuler</button>
                              <button onClick={() => handleRescheduleDecision(req.id, 'refuse', refusalReasonInput)} disabled={isProcessing} className="btn btn-error disabled:opacity-50">{isProcessing ? <Spinner /> : 'Refuser'}</button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-lv-line pt-3">
                            <button onClick={() => { setRefusalModalReqId(req.id); setRefusalReasonInput('') }} disabled={isProcessing} className="btn btn-ghost disabled:opacity-50">Refuser</button>
                            <button onClick={() => handleRescheduleDecision(req.id, 'accept')} disabled={isProcessing} className="btn btn-primary disabled:opacity-50">
                              {isProcessing ? <Spinner /> : <Papicon name="check" size={18} />} Accepter et mettre à jour la convocation
                            </button>
                          </div>
                        )
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
