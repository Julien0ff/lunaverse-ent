'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Papicon } from '@/components/icons/Papicon'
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

  if (loading) return <div className="p-20 text-center animate-pulse">Chargement...</div>
  if (!interview) return <div className="p-20 text-center text-lv-negative">Entretien introuvable</div>

  const roleHasQuestions = ['Professeur', 'AED', 'Surveillant'].includes(interview.target_role)

  return (
    <div className=" max-w-5xl mx-auto pb-32 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 lv-rise">
        <div className="flex items-center gap-4">
          <Link href="/admin/entretiens" className="w-10 h-10 rounded-xl bg-[var(--lv-active)] flex items-center justify-center hover:bg-[var(--lv-active)] transition-colors">
            <Papicon name="chevron-left" size={20} className="text-lv-text" />
          </Link>
          <div>
            <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text flex items-center gap-3">
              Fiche d'Entretien
              <span className={clsx("text-sm px-3 py-1 rounded-full border uppercase tracking-[.06em]", {
 'text-lv-positive border-transparent bg-[rgba(126,224,168,.12)]': interview.status === 'accepted',
 'text-lv-negative border-transparent bg-[rgba(255,138,138,.12)]': interview.status === 'refused',
 'text-[#FEE75C] border-transparent bg-[rgba(254,231,92,.1)]': interview.status === 'pending',
 'text-lv-muted border-lv-line bg-[var(--lv-active)]': interview.status === 'draft'
 })}>
                {interview.status}
              </span>
            </h1>
            <p className="text-lv-muted mt-1 font-medium">Créé le {new Date(interview.created_at).toLocaleString()}</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={handleDelete} className="btn bg-[rgba(255,138,138,.12)] text-lv-negative hover:bg-[rgba(255,138,138,.12)] border border-transparent px-4">
            <Papicon name="trash" size={20} />
          </button>
          <button onClick={() => handleSave()} disabled={saving} className="btn btn-primary px-6 ">
            <Papicon name="check" size={20} />
            {saving ? 'Sauvegarde...' : 'Sauvegarder Brouillon'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Info */}
        <div className="space-y-6 lg:col-span-1">
          <div className="glass-card">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-4 flex items-center gap-2">
              <Papicon name="user" size={16} className="text-lv-accent" /> Informations
            </h3>

            {interview.profile && (
              <div className="flex items-center gap-4 mb-6 p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                {interview.profile.avatar_url ? (
                  <img src={interview.profile.avatar_url} alt="" className="w-12 h-12 rounded-full " />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[var(--lv-accent)] flex items-center justify-center text-xl font-bold ">
                    {interview.profile.username?.[0] || '?'}
                  </div>
                )}
                <div>
                  <div className="font-bold text-lv-text text-lg">{interview.profile.nickname_rp || interview.profile.username}</div>
                  <div className="text-sm text-lv-muted">@{interview.profile.username}</div>
                </div>
              </div>
            )}

            {/* Candidate Search */}
            <div className="mb-4 relative">
              <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Modifier le membre Discord ciblé</label>
              <div className="relative">
                <Papicon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-lv-muted" />
                <input 
                  type="text" 
                  value={searchQuery}
                  onChange={e => handleSearch(e.target.value)}
                  className="lv-input pl-10"
                  placeholder="Rechercher par nom Discord..."
                />
              </div>
              {searchResults.length > 0 && (
                <div className="absolute z-10 top-full left-0 right-0 mt-2 p-2 bg-[#1E1F22] rounded-xl border border-lv-line max-h-60 overflow-y-auto">
                  {searchResults.map((m: any) => (
                    <button
                      key={m.user.id}
                      onClick={() => selectCandidate(m)}
                      className="w-full text-left p-2 rounded-lg hover:bg-[var(--lv-active)] flex items-center gap-3 transition-colors"
                    >
                      {m.user.avatar ? (
                        <img src={`https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png`} alt="" className="w-8 h-8 rounded-full" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--lv-accent)] flex items-center justify-center text-xs font-bold">?</div>
                      )}
                      <div>
                        <div className="font-bold text-lv-text text-sm">{m.user.global_name || m.user.username}</div>
                        <div className="text-xs text-lv-muted">{m.user.username}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Prénom RP</label>
                <input 
                  type="text" 
                  value={interview.rp_firstname}
                  onChange={e => setInterview({...interview, rp_firstname: e.target.value})}
                  className="lv-input"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Nom RP</label>
                <input 
                  type="text" 
                  value={interview.rp_lastname}
                  onChange={e => setInterview({...interview, rp_lastname: e.target.value})}
                  className="lv-input"
                />
              </div>
            </div>

            <div className="mb-4">
              <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Poste Visé</label>
              <select 
                value={interview.target_role}
                onChange={e => {
                  const newRole = e.target.value
                  setInterview({...interview, target_role: newRole})
                  // Auto-save triggers regeneration of questions if role changed
                  handleSave({ target_role: newRole })
                }}
                className="lv-input appearance-none bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiM4RDkyOTkiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cG9seWxpbmUgcG9pbnRzPSI2IDkgMTIgMTUgMTggOSI+PC9wb2x5bGluZT48L3N2Zz4=')] bg-no-repeat bg-[position:calc(100%-1rem)_center]"
              >
                <option value="Professeur">Professeur</option>
                <option value="AED">AED (Surveillant)</option>
                <option value="Infirmier">Infirmier</option>
                <option value="Psy">Psychologue</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Date prévue (Optionnel)</label>
                <input 
                  type="datetime-local" 
                  value={interview.scheduled_at ? new Date(new Date(interview.scheduled_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                  onChange={e => setInterview({...interview, scheduled_at: e.target.value ? new Date(e.target.value).toISOString() : null})}
                  className="lv-input"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Salon Vocal (Convocation)</label>
                <select
                  value={interview.vocal_channel_name || ''}
                  onChange={e => setInterview({...interview, vocal_channel_name: e.target.value})}
                  className="lv-input appearance-none bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiM4RDkyOTkiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cG9seWxpbmUgcG9pbnRzPSI2IDkgMTIgMTggOSI+PC9wb2x5bGluZT48L3N2Zz4=')] bg-no-repeat bg-[position:calc(100%-1rem)_center]"
                >
                  <option value="">-- Sélectionner un salon vocal --</option>
                  {vocalChannels.map(ch => (
                    <option key={ch.id} value={ch.name}>{ch.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Content depending on Phase */}
        <div className="space-y-6 lg:col-span-2">
          
          {/* PHASE 1: Dossier (Toujours affiché comme archive si passé) */}
          <div className="glass-card mb-6">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-4">Analyse du Dossier (Phase 1)</h3>
            <div className="space-y-4">
              {interview.questions_data?.filter((q: any) => !q.isOral).map((q: any) => (
                <div key={q.id || Math.random()} className="p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line opacity-80">
                  <span className="text-[10px] font-bold uppercase tracking-[.06em] text-lv-accent">{q.category}</span>
                  <div className="font-bold text-lv-text mb-2">{q.question}</div>
                  <div className="text-lv-muted whitespace-pre-wrap text-sm bg-lv-bg/60 p-3 rounded-lg border border-lv-line">{q.response || 'Non fourni'}</div>
                </div>
              ))}
              {(!interview.questions_data || interview.questions_data.filter((q: any) => !q.isOral).length === 0) && (
                <div className="text-lv-muted text-center py-4">Aucune donnée de dossier.</div>
              )}
            </div>

            {['draft', 'pending'].includes(interview.status) && (
              <div className="mt-6 p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block mb-2">Note de Dossier (/20)</label>
                <input 
                  type="number"
                  min="0" max="20"
                  value={interview.dossier_note || ''}
                  onChange={e => {
                    const d = parseFloat(e.target.value) || 0
                    const o = parseFloat(interview.interview_note) || 0
                    const g = ((d + (o*2)) / 3).toFixed(2)
                    setInterview({...interview, dossier_note: e.target.value, global_note: g})
                  }}
                  className="lv-input text-lg font-bold py-2 max-w-[150px]"
                  placeholder="Ex: 14"
                />
              </div>
            )}
          </div>

          {['draft', 'pending'].includes(interview.status) && (
            <div className="flex gap-4 mb-6">
              <button 
                onClick={() => handleSave({ status: 'refused' })}
                className="flex-1 btn bg-[rgba(255,138,138,.12)] text-lv-negative hover:bg-[rgba(255,138,138,.12)] border border-transparent"
              >
                <Papicon name="cross" size={20} /> Refuser le dossier
              </button>
              <button 
                onClick={() => {
                  if (!interview.scheduled_at || !interview.vocal_channel_name) {
                    alert("Veuillez définir une Date et un Salon Vocal avant de planifier.");
                    return;
                  }
                  handleSave({ status: 'scheduled' })
                }}
                className="flex-1 btn bg-[var(--lv-active)] text-lv-accent hover:bg-[var(--lv-active)] border border-lv-line"
              >
                <Papicon name="clock" size={20} /> Planifier l'entretien (Passer à l'oral)
              </button>
            </div>
          )}

          {/* PHASE 2: Entretien Oral (Affiché si Planifié, Accepté ou Refusé) */}
          {!['draft', 'pending'].includes(interview.status) && (
            <>
              {roleHasQuestions && (
            <div className="glass-card">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] flex items-center gap-2">
                  <Papicon name="sparkles" size={16} className="text-lv-accent" /> Questions Aléatoires
                </h3>
                <div className="px-3 py-1 rounded-lg bg-[var(--lv-active)] text-lv-accent font-bold text-sm">
                  Total Oral : {interview.interview_note || 0} / 20
                </div>
              </div>

              {interview.questions_data && interview.questions_data.filter((q: any) => q.isOral).length > 0 ? (
                <div className="space-y-6">
                  {interview.questions_data.map((q: any, i: number) => q.isOral && (
                    <div key={q.id} className="p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                      <div className="flex flex-col sm:flex-row justify-between gap-4 mb-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-[.06em] text-lv-accent">{q.category}</span>
                          <p className="text-lv-text font-medium mt-1">{q.question}</p>
                        </div>
                        {q.isGraded && (
                          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center bg-lv-bg/60 p-1.5 rounded-lg border border-lv-line">
                            <input
                              type="number"
                              min="0"
                              max={q.maxPoints}
                              step="0.5"
                              value={q.note || ''}
                              onChange={e => handleQuestionChange(i, 'note', e.target.value)}
                              className="lv-input w-20 text-center font-bold text-lg py-1"
                              placeholder="-"
                            />
                            <span className="text-lv-muted font-bold text-sm whitespace-nowrap pr-2">/ {q.maxPoints}</span>
                          </div>
                        )}
                        {!q.isGraded && (
                          <div className="shrink-0 text-xs font-bold text-lv-muted px-2 py-1 bg-[var(--lv-active)] rounded-md">
                            Non Noté
                          </div>
                        )}
                      </div>
                      <textarea
                        placeholder="Notes sur la réponse du candidat (facultatif)..."
                        value={q.response || ''}
                        onChange={e => handleQuestionChange(i, 'response', e.target.value)}
                        className="lv-input text-sm py-2 min-h-[60px]"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center p-8 text-lv-muted">
                  Aucune question générée pour ce rôle. (Sauvegardez pour générer).
                </div>
              )}
            </div>
          )}

          {/* Bilan & Délibéré */}
          <div className="glass-card">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-6">Bilan et Délibéré Final</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <div className="p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line text-center opacity-70 cursor-not-allowed">
                <label className="text-[10px] font-bold text-lv-muted uppercase tracking-[.06em] block mb-2">Note Dossier (Coef 1)</label>
                <div className="text-2xl font-bold text-lv-text">{interview.dossier_note || 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line text-center">
                <label className="text-[10px] font-bold text-lv-muted uppercase tracking-[.06em] block mb-2">Note Oral (Coef 2)</label>
                <input 
                  type="number"
                  min="0" max="20" step="0.5"
                  value={interview.interview_note || ''}
                  onChange={e => {
                    const o = parseFloat(e.target.value) || 0
                    const d = parseFloat(interview.dossier_note) || 0
                    const g = ((d + (o*2)) / 3).toFixed(2)
                    setInterview({...interview, interview_note: e.target.value, global_note: g})
                  }}
                  className="lv-input text-center text-xl font-bold py-2 w-full max-w-[120px] mx-auto"
                />
              </div>
              <div className="p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line text-center">
                <label className="text-[10px] font-bold text-lv-accent uppercase tracking-[.06em] block mb-2">Moyenne Finale</label>
                <div className="text-3xl font-bold text-lv-accent">{interview.global_note || '—'}<span className="text-lg text-lv-accent/50">/20</span></div>
              </div>
            </div>

            <div className="mb-8">
              <label className="text-xs font-bold text-lv-muted uppercase mb-2 block">Observation Finale (Synthèse)</label>
              <textarea 
                value={interview.observation || ''}
                onChange={e => setInterview({...interview, observation: e.target.value})}
                className="lv-input min-h-[120px]"
                placeholder="Rédigez le bilan final de l'entretien..."
              />
            </div>

            {/* Actions pour Phase 2 */}
            {interview.status === 'scheduled' && (
              <div className="flex flex-col md:flex-row gap-4 mt-8">
                <button 
                  onClick={() => handleSave({ status: 'refused' })}
                  className="flex-1 btn bg-[rgba(255,138,138,.12)] text-lv-negative hover:bg-[rgba(255,138,138,.12)] border border-transparent"
                >
                  <Papicon name="cross" size={20} /> Refuser
                </button>
                <button 
                  onClick={() => handleSave({ status: 'accepted' })}
                  className="flex-1 btn bg-[rgba(126,224,168,.12)] text-lv-positive hover:bg-[rgba(126,224,168,.12)] border border-transparent"
                >
                  <Papicon name="check" size={20} /> Accepter
                </button>
              </div>
            )}
          </div>
          
          </>
          )}

          {/* DEMANDES DE REPORT & DISPONIBILITÉS DU CANDIDAT */}
          {(() => {
            const requests: any[] = Array.isArray(interview.reschedule_requests)
              ? interview.reschedule_requests
              : []
            const pendingCount = requests.filter(r => r.status === 'pending').length

            return (
              <div className="glass-card mt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                  <div>
                    <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] flex items-center gap-2">
                      <Papicon name="calendar" size={16} className="text-lv-accent" /> Demandes de Report d'Entretien ({requests.length})
                    </h3>
                    <p className="text-xs text-lv-muted mt-1">
                      Historique des demandes d'indisponibilité et propositions de dates formulées par le candidat.
                    </p>
                  </div>
                  {pendingCount > 0 && (
                    <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-[rgba(254,231,92,.1)] text-[#FEE75C] border border-transparent text-xs font-bold flex items-center gap-1.5 animate-pulse">
                      <Papicon name="clock" size={14} /> {pendingCount} en attente
                    </span>
                  )}
                </div>

                {requests.length === 0 ? (
                  <div className="p-8 text-center bg-white/[0.02] border border-lv-line rounded-[18px]">
                    <Papicon name="calendar" size={32} className="text-lv-text/10 mx-auto mb-2" />
                    <p className="text-sm font-bold text-lv-muted">Aucune demande de report enregistrée.</p>
                    <p className="text-xs text-lv-muted mt-1">Si le candidat indique une indisponibilité depuis l'ENT, sa demande apparaîtra ici.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {requests.slice().reverse().map((req: any, index: number) => {
                      const isPending = req.status === 'pending'
                      const isAccepted = req.status === 'accepted'
                      const isRefused = req.status === 'refused'
                      const isProcessing = processingRescheduleId === req.id

                      return (
                        <div 
                          key={req.id || index}
                          className={clsx(
 "p-5 rounded-[18px] border transition-all space-y-4",
 isPending ? "bg-[#FEE75C]/[0.07] border-transparent " :
 isAccepted ? "bg-[rgba(126,224,168,.16)]/[0.06] border-transparent" :
 isRefused ? "bg-[rgba(255,138,138,.16)]/[0.06] border-transparent" :
 "bg-white/[0.03] border-lv-line opacity-60"
 )}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-lv-line pb-3">
                            <div className="flex items-center gap-2">
                              <span className={clsx(
 "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider",
 isPending ? "bg-[rgba(254,231,92,.1)] text-[#FEE75C] border border-transparent" :
 isAccepted ? "bg-[rgba(126,224,168,.12)] text-lv-positive border border-transparent" :
 isRefused ? "bg-[rgba(255,138,138,.12)] text-lv-negative border border-transparent" :
 "bg-[var(--lv-active)] text-lv-muted"
 )}>
                                {isPending ? '⏳ En attente de réponse' :
                                 isAccepted ? '✅ Acceptée (Date appliquée)' :
                                 isRefused ? '❌ Refusée' : req.status}
                              </span>
                              <span className="text-xs text-lv-muted">
                                Demandé le {new Date(req.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                              </span>
                            </div>

                            {req.reviewed_at && (
                              <span className="text-[11px] text-lv-muted">
                                Traité le {new Date(req.reviewed_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="p-3.5 rounded-xl bg-lv-bg/60 border border-lv-line space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-[.06em] text-lv-muted">
                                Date initiale fixée par le staff
                              </span>
                              <div className="text-sm font-bold text-lv-text-2 line-through">
                                {req.original_date ? new Date(req.original_date).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' }) : 'Non définie'}
                              </div>
                            </div>

                            <div className="p-3.5 rounded-xl bg-[var(--lv-active)] border border-lv-line space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-[.06em] text-lv-accent flex items-center gap-1">
                                <Papicon name="calendar" size={14} /> Nouvelle date souhaitée par le candidat
                              </span>
                              <div className="text-sm font-bold text-lv-text">
                                {new Date(req.proposed_date).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-[.06em] text-lv-muted">
                              Motif d'indisponibilité du candidat :
                            </span>
                            <div className="p-3 rounded-xl bg-lv-bg/60 border border-lv-line text-sm text-lv-text-2 italic">
                              « {req.reason} »
                            </div>
                          </div>

                          {req.refusal_reason && (
                            <div className="p-3 rounded-xl bg-[rgba(255,138,138,.12)] border border-transparent text-xs text-lv-negative space-y-0.5">
                              <span className="font-bold">Motif du refus transmis au candidat :</span>
                              <p className="italic text-lv-text-2">{req.refusal_reason}</p>
                            </div>
                          )}

                          {/* Staff Decision Actions if Pending */}
                          {isPending && (
                            <div className="pt-2 border-t border-lv-line flex flex-col gap-3">
                              {refusalModalReqId === req.id ? (
                                <div className="p-4 rounded-xl bg-lv-bg/60 border border-transparent space-y-3 lv-rise">
                                  <label className="text-xs font-bold text-lv-negative block">
                                    Motif du refus (sera envoyé par MP Discord au candidat) :
                                  </label>
                                  <input 
                                    type="text"
                                    value={refusalReasonInput}
                                    onChange={e => setRefusalReasonInput(e.target.value)}
                                    placeholder="Ex: Créneau non disponible pour les jurys, merci de proposer un soir..."
                                    className="lv-input text-sm w-full py-2"
                                    autoFocus
                                  />
                                  <div className="flex justify-end gap-2">
                                    <button 
                                      onClick={() => { setRefusalModalReqId(null); setRefusalReasonInput(''); }}
                                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-lv-muted hover:text-lv-text"
                                    >
                                      Annuler
                                    </button>
                                    <button 
                                      onClick={() => handleRescheduleDecision(req.id, 'refuse', refusalReasonInput)}
                                      disabled={isProcessing}
                                      className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[rgba(255,138,138,.16)] hover:bg-[rgba(255,138,138,.12)] text-lv-text transition-colors flex items-center gap-1.5"
                                    >
                                      {isProcessing ? <Spinner /> : <Papicon name="cross" size={14} />}
                                      Confirmer le Refus
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-col sm:flex-row gap-3 justify-end">
                                  <button 
                                    onClick={() => { setRefusalModalReqId(req.id); setRefusalReasonInput(''); }}
                                    disabled={isProcessing}
                                    className="px-4 py-2 rounded-xl text-xs font-bold text-lv-negative bg-[rgba(255,138,138,.12)] hover:bg-[rgba(255,138,138,.12)] border border-transparent transition-all flex items-center justify-center gap-2"
                                  >
                                    <Papicon name="cross" size={16} /> Refuser cette date
                                  </button>
                                  <button 
                                    onClick={() => handleRescheduleDecision(req.id, 'accept')}
                                    disabled={isProcessing}
                                    className="px-5 py-2 rounded-xl text-xs font-bold text-lv-text bg-[rgba(126,224,168,.16)] hover:bg-[rgba(126,224,168,.12)] transition-all flex items-center justify-center gap-2 "
                                  >
                                    {isProcessing ? <Spinner /> : <Papicon name="check" size={16} />}
                                    Accepter ce créneau (Mettre à jour la convocation)
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      </div>
    </div>
  )
}
