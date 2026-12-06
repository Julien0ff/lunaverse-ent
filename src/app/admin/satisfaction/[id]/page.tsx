'use client'

import { useState, useEffect, useRef } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import clsx from 'clsx'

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

  if (loading) return <div className="p-20 text-center animate-pulse">Chargement...</div>
  if (!form) return <div className="p-20 text-center text-lv-negative">Questionnaire introuvable</div>

  return (
    <div className=" max-w-4xl mx-auto pb-32 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 lv-rise">
        <div className="flex items-center gap-4">
          <Link href="/admin/satisfaction" className="w-10 h-10 rounded-xl bg-[var(--lv-active)] flex items-center justify-center hover:bg-[var(--lv-active)] transition-colors">
            <Papicon name="chevron-left" size={20} className="text-lv-text" />
          </Link>
          <div>
            <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text flex items-center gap-3">
              Questionnaire de Satisfaction
              <span className={clsx("text-sm px-3 py-1 rounded-full border uppercase tracking-[.06em]", {
 'text-lv-positive border-transparent bg-[rgba(126,224,168,.12)]': form.status === 'completed',
 'text-lv-muted border-lv-line bg-[var(--lv-active)]': form.status === 'draft'
 })}>
                {form.status === 'completed' ? 'Clôturé' : 'Brouillon'}
              </span>
            </h1>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Infos */}
        <div className="space-y-6 lg:col-span-1">
          <div className="glass-card">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-4 flex items-center gap-2">
              <Papicon name="user" size={16} className="text-lv-accent" /> Utilisateur ciblé
            </h3>

            {form.profile && (
              <div className="flex items-center gap-4 mb-6 p-4 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                {form.profile.avatar_url ? (
                  <img src={form.profile.avatar_url} alt="" className="w-12 h-12 rounded-full " />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[var(--lv-accent)] flex items-center justify-center text-xl font-bold ">
                    {form.profile.username?.[0] || '?'}
                  </div>
                )}
                <div>
                  <div className="font-bold text-lv-text text-lg">{form.profile.nickname_rp || form.profile.username}</div>
                  <div className="text-sm text-lv-muted">@{form.profile.username}</div>
                </div>
              </div>
            )}
            
            {/* Candidate Search */}
            <div className="mb-4 relative">
              <label className="text-xs font-bold text-lv-muted uppercase mb-1 block">Rechercher un membre Discord</label>
              <div className="relative">
                <Papicon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-lv-muted" />
                <input 
                  type="text" 
                  value={searchQuery || (form.target_discord_id === 'pending_selection' ? '' : form.target_discord_id) || ''}
                  onChange={e => handleSearch(e.target.value)}
                  className="lv-input pl-10"
                  placeholder="Rechercher sur le Discord..."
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
          </div>
        </div>

        {/* Right Column: Questions */}
        <div className="space-y-6 lg:col-span-2">
          <div className="glass-card mb-6">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-6 border-b border-lv-line pb-4">1. Inscription & Arrivée</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-3 block">Simplicité de l'inscription (1 à 10)</label>
                <div className="flex flex-wrap gap-2">
                  {[1,2,3,4,5,6,7,8,9,10].map(n => (
                    <button key={n}
                      onClick={() => setForm({...form, q_reg_simplicity: n})}
                      className={clsx("w-10 h-10 rounded-lg font-bold transition-all",
 form.q_reg_simplicity === n ? "bg-[var(--lv-accent)] text-lv-text scale-110 " : "bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]"
 )}
                    >{n}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-3 block">Accueil sur le Serveur Discord (1 à 10)</label>
                <div className="flex flex-wrap gap-2">
                  {[1,2,3,4,5,6,7,8,9,10].map(n => (
                    <button key={n}
                      onClick={() => setForm({...form, q_reg_speed: n})}
                      className={clsx("w-10 h-10 rounded-lg font-bold transition-all",
 form.q_reg_speed === n ? "bg-[rgba(126,224,168,.16)] text-lv-text scale-110 " : "bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]"
 )}
                    >{n}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="glass-card mb-6">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-6 border-b border-lv-line pb-4">2. Expérience Pronote</h3>
            
            <div className="flex flex-col gap-8 mb-6">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-3 block">Appareil Principal</label>
                <div className="flex flex-col sm:flex-row gap-4">
                  <button 
                    onClick={() => setForm({...form, q_pronote_device: 'PC'})}
                    className={clsx("flex-1 p-4 rounded-xl border-2 flex items-center justify-center gap-3 font-bold transition-all", 
 form.q_pronote_device === 'PC' ? "border-lv-line bg-[var(--lv-active)] text-lv-text" : "border-transparent bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]"
 )}
                  >
                    <Papicon name="grid" size={20} /> Ordinateur
                  </button>
                  <button 
                    onClick={() => setForm({...form, q_pronote_device: 'Mobile'})}
                    className={clsx("flex-1 p-4 rounded-xl border-2 flex items-center justify-center gap-3 font-bold transition-all", 
 form.q_pronote_device === 'Mobile' ? "border-transparent bg-[rgba(254,231,92,.1)] text-lv-text" : "border-transparent bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]"
 )}
                  >
                    <Papicon name="phone" size={20} /> Téléphone
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-3 block">Connexion Réussie ?</label>
                <div className="flex flex-col sm:flex-row gap-4">
                  <button 
                    onClick={() => setForm({...form, q_pronote_worked: true})}
                    className={clsx("flex-1 p-4 rounded-xl border-2 flex items-center justify-center gap-3 font-bold transition-all", 
 form.q_pronote_worked === true ? "border-transparent bg-[rgba(126,224,168,.12)] text-lv-text" : "border-transparent bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]"
 )}
                  >
                    Oui, ça marche
                  </button>
                  <button 
                    onClick={() => setForm({...form, q_pronote_worked: false})}
                    className={clsx("flex-1 p-4 rounded-xl border-2 flex items-center justify-center gap-3 font-bold transition-all", 
 form.q_pronote_worked === false ? "border-transparent bg-[rgba(255,138,138,.12)] text-lv-text" : "border-transparent bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]"
 )}
                  >
                    Non, ça bloque
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-lv-muted uppercase mb-2 block">Bugs ou suggestions sur Pronote</label>
              <textarea 
                value={form.q_pronote_exp || ''}
                onChange={e => setForm({...form, q_pronote_exp: e.target.value})}
                className="lv-input min-h-[100px]"
                placeholder="Ressenti sur l'interface, problèmes rencontrés..."
              />
            </div>
          </div>

          <div className="glass-card mb-6">
            <h3 className="text-sm font-bold text-lv-muted uppercase tracking-[.06em] mb-6 border-b border-lv-line pb-4">3. L'ENT Global</h3>
            
            <div className="space-y-6">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-2 block">Ce qui vous plaît le plus</label>
                <textarea 
                  value={form.q_ent_likes || ''}
                  onChange={e => setForm({...form, q_ent_likes: e.target.value})}
                  className="lv-input min-h-[100px]"
                  placeholder="Quelles sont vos fonctionnalités préférées ?"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-lv-muted uppercase mb-2 block">Ce qui manque / Améliorations possibles</label>
                <textarea 
                  value={form.q_ent_improvements || ''}
                  onChange={e => setForm({...form, q_ent_improvements: e.target.value})}
                  className="lv-input min-h-[100px]"
                  placeholder="Qu'est-ce qu'on pourrait faire de mieux ? (Ressenti global libre...)"
                />
              </div>
            </div>
          </div>

          {/* Final Actions */}
          <div className="glass-card flex flex-col md:flex-row md:items-center justify-between gap-4">
            <p className="text-lv-muted text-sm">N'oubliez pas d'enregistrer vos modifications.</p>
            <button 
              onClick={() => handleSave({ status: 'completed' })}
              className="btn bg-[rgba(126,224,168,.12)] text-lv-positive border border-transparent hover:bg-[rgba(126,224,168,.12)] px-8 w-full md:w-auto"
            >
              <Papicon name="check" size={20} />
              Clôturer et Archiver
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
