'use client'

import { useState, useEffect, useMemo } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import Link from 'next/link'
import clsx from 'clsx'

export default function SatisfactionListPage() {
  const { t } = useLanguage()
  const [forms, setForms] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'drafts' | 'completed' | 'stats'>('drafts')

  const [showDiscordModal, setShowDiscordModal] = useState(false)
  const [discordChannelId, setDiscordChannelId] = useState('')
  const [discordMessage, setDiscordMessage] = useState('')
  const [publishing, setPublishing] = useState(false)

  const handlePublishDiscord = async () => {
    if (!discordChannelId) return alert('Veuillez entrer un ID de salon Discord.')
    setPublishing(true)
    try {
      const res = await fetch('/api/admin/satisfaction/discord', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId: discordChannelId, customMessage: discordMessage })
      })
      if (res.ok) {
        alert('✅ Annonce publiée avec succès sur Discord !')
        setShowDiscordModal(false)
        setDiscordMessage('')
        setDiscordChannelId('')
      } else {
        const err = await res.json()
        alert(`❌ Erreur: ${err.error}`)
      }
    } catch (e) {
      alert('Erreur réseau.')
    } finally {
      setPublishing(false)
    }
  }

  const fetchForms = async () => {
    try {
      const res = await fetch('/api/admin/satisfaction')
      if (res.ok) {
        const data = await res.json()
        setForms(data.forms || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchForms()
  }, [])

  const handleCreate = async () => {
    try {
      const res = await fetch('/api/admin/satisfaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_discord_id: 'pending_selection'
        })
      })
      if (res.ok) {
        const data = await res.json()
        window.location.href = `/admin/satisfaction/${data.form.id}`
      } else {
        const errText = await res.text()
        console.error('[Satisfaction POST 500 Error]', errText)
        alert('Erreur: ' + errText)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const drafts = forms.filter(f => f.status === 'draft')
  const completed = forms.filter(f => f.status === 'completed')

  // Calculate simple stats
  const stats = useMemo(() => {
    if (completed.length === 0) return null
    const total = completed.length
    const avgRegSimp = completed.reduce((acc, f) => acc + (f.q_reg_simplicity || 0), 0) / total
    const avgRegSpeed = completed.reduce((acc, f) => acc + (f.q_reg_speed || 0), 0) / total
    const pcCount = completed.filter(f => f.q_pronote_device === 'PC').length
    const mobileCount = completed.filter(f => f.q_pronote_device === 'Mobile').length
    const pronoteWorked = completed.filter(f => f.q_pronote_worked === true).length
    
    return {
      total,
      avgRegSimp: avgRegSimp.toFixed(1),
      avgRegSpeed: avgRegSpeed.toFixed(1),
      pcPercent: Math.round((pcCount / total) * 100),
      mobilePercent: Math.round((mobileCount / total) * 100),
      pronoteWorkedPercent: Math.round((pronoteWorked / total) * 100)
    }
  }, [completed])

  const renderList = (list: any[]) => {
    if (loading) return <div className="p-8 text-center text-lv-muted animate-pulse font-bold">Chargement...</div>
    if (list.length === 0) {
      return (
        <div className="p-16 text-center">
          <Papicon name="paper" size={64} className="text-lv-text/10 mx-auto mb-4" />
          <p className="text-lv-text font-bold text-lg">Aucun questionnaire</p>
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-2">
        {list.map(f => (
          <Link 
            key={f.id} 
            href={`/admin/satisfaction/${f.id}`}
            className="flex items-center justify-between p-4 rounded-xl bg-[var(--lv-active)] hover:bg-[var(--lv-active)] border border-transparent hover:border-lv-line transition-all group"
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                {f.profile?.avatar_url ? (
                  <img src={f.profile.avatar_url} alt="" className="w-8 h-8 rounded-full" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[var(--lv-accent)] flex items-center justify-center text-xs font-bold text-lv-text">
                    {f.target_username?.[0] || f.profile?.username?.[0] || '?'}
                  </div>
                )}
                <span className="text-lg font-bold text-lv-text">{f.profile?.nickname_rp || f.profile?.username || f.target_username || (f.target_discord_id === 'pending_selection' ? 'Cible à définir' : f.target_discord_id) || 'Nouveau Questionnaire'}</span>
              </div>
              <div className="text-xs text-lv-muted flex items-center gap-2">
                <span>Créé le {new Date(f.created_at).toLocaleDateString()}</span>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[var(--lv-active)] flex items-center justify-center group-hover:bg-[var(--lv-accent)] group-hover:text-lv-text transition-colors">
              <Papicon name="chevron-right" size={16} />
            </div>
          </Link>
        ))}
      </div>
    )
  }

  return (
    <div className=" max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 lv-rise">
        <div>
          <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Questionnaires de Satisfaction
          </h1>
          <p className="text-lv-muted mt-2 font-medium">Recueillez et analysez les retours des utilisateurs.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowDiscordModal(true)} className="btn bg-[var(--lv-active)] text-lv-accent hover:bg-[var(--lv-accent)] hover:text-lv-text px-4 transition-colors">
            <Papicon name="newspaper" size={20} />
            Publier sur Discord
          </button>
          <button onClick={handleCreate} className="btn btn-primary px-6 hover:-translate-y-1">
            <Papicon name="plus" size={20} />
            Nouveau Questionnaire
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 md:gap-4 mb-6">
        <button 
          onClick={() => setActiveTab('drafts')}
          className={clsx("px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2", 
 activeTab === 'drafts' ? "bg-[var(--lv-accent)] text-lv-text" : "bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]")}
        >
          <Papicon name="paper" size={16} /> Brouillons ({drafts.length})
        </button>
        <button 
          onClick={() => setActiveTab('completed')}
          className={clsx("px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2", 
 activeTab === 'completed' ? "bg-[rgba(126,224,168,.16)] text-lv-text" : "bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]")}
        >
          <Papicon name="check" size={16} /> Terminés ({completed.length})
        </button>
        <button 
          onClick={() => setActiveTab('stats')}
          className={clsx("px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2", 
 activeTab === 'stats' ? "bg-[rgba(254,231,92,.14)] text-lv-text" : "bg-[var(--lv-active)] text-lv-muted hover:bg-[var(--lv-active)]")}
        >
          <Papicon name="pie" size={16} /> Statistiques
        </button>
      </div>

      <div className="glass-card p-2 lv-rise border border-lv-line min-h-[400px]">
        {activeTab === 'drafts' && renderList(drafts)}
        {activeTab === 'completed' && renderList(completed)}
        
        {activeTab === 'stats' && (
          <div className="p-6">
            {!stats ? (
              <div className="text-center text-lv-muted">Pas assez de données pour les statistiques.</div>
            ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                  <h3 className="text-lg font-bold text-lv-text mb-4">L'Inscription</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs font-bold text-lv-muted mb-1 uppercase tracking-[.06em]">
                        <span>Simplicité</span>
                        <span>{stats.avgRegSimp}/10</span>
                      </div>
                      <div className="h-2 rounded-full bg-lv-bg/60 overflow-hidden"><div className="h-full bg-[var(--lv-accent)]" style={{ width: `${(parseFloat(stats.avgRegSimp)/10)*100}%`}}></div></div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-bold text-lv-muted mb-1 uppercase tracking-[.06em]">
                        <span>Rapidité</span>
                        <span>{stats.avgRegSpeed}/10</span>
                      </div>
                      <div className="h-2 rounded-full bg-lv-bg/60 overflow-hidden"><div className="h-full bg-[rgba(126,224,168,.16)]" style={{ width: `${(parseFloat(stats.avgRegSpeed)/10)*100}%`}}></div></div>
                    </div>
                  </div>
                </div>

                <div className="p-6 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                  <h3 className="text-lg font-bold text-lv-text mb-4">Pronote & Support</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-bold text-lv-muted mb-2 uppercase tracking-[.06em]">Appareil utilisé</div>
                      <div className="flex h-6 rounded-md overflow-hidden bg-lv-bg/60">
                        {stats.pcPercent > 0 && <div className="bg-[var(--lv-accent)] flex items-center justify-center text-[10px] font-bold text-lv-text" style={{ width: `${stats.pcPercent}%`}}>PC {stats.pcPercent}%</div>}
                        {stats.mobilePercent > 0 && <div className="bg-[rgba(254,231,92,.14)] flex items-center justify-center text-[10px] font-bold text-black" style={{ width: `${stats.mobilePercent}%`}}>Mobile {stats.mobilePercent}%</div>}
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-bold text-lv-muted mb-1 uppercase tracking-[.06em]">
                        <span>Taux de Réussite Pronote</span>
                        <span className="text-lv-positive">{stats.pronoteWorkedPercent}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-lv-bg/60 overflow-hidden"><div className="h-full bg-[rgba(126,224,168,.16)]" style={{ width: `${stats.pronoteWorkedPercent}%`}}></div></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Derniers Retours Écrits */}
              <div className="mt-6 p-6 rounded-xl bg-[var(--lv-active)] border border-lv-line">
                <h3 className="text-lg font-bold text-lv-text mb-4">Derniers retours écrits</h3>
                <div className="space-y-6">
                  {completed.filter(f => f.q_ent_likes || f.q_ent_improvements || f.q_pronote_exp).slice(0, 5).map(f => (
                    <div key={f.id} className="p-4 bg-lv-bg/60 rounded-lg border border-lv-line space-y-3">
                      <div className="flex items-center gap-2 mb-2">
                        {f.profile?.avatar_url ? (
                          <img src={f.profile.avatar_url} alt="" className="w-6 h-6 rounded-full" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-[var(--lv-accent)] flex items-center justify-center text-[10px] font-bold text-lv-text">
                            {f.profile?.username?.[0] || f.target_username?.[0] || '?'}
                          </div>
                        )}
                        <span className="text-sm font-bold text-lv-text">{f.profile?.nickname_rp || f.profile?.username || f.target_username || 'Anonyme'}</span>
                        <span className="text-xs text-lv-muted ml-auto">{new Date(f.created_at).toLocaleDateString()}</span>
                      </div>
                      
                      {f.q_ent_likes && (
                        <div>
                          <div className="text-[10px] font-bold text-lv-positive uppercase tracking-[.06em] mb-1">Ce qui plaît</div>
                          <div className="text-sm text-lv-text-2 italic">"{f.q_ent_likes}"</div>
                        </div>
                      )}
                      {f.q_ent_improvements && (
                        <div>
                          <div className="text-[10px] font-bold text-[#FEE75C] uppercase tracking-[.06em] mb-1">Améliorations</div>
                          <div className="text-sm text-lv-text-2 italic">"{f.q_ent_improvements}"</div>
                        </div>
                      )}
                      {f.q_pronote_exp && (
                        <div>
                          <div className="text-[10px] font-bold text-lv-accent uppercase tracking-[.06em] mb-1">Expérience Pronote</div>
                          <div className="text-sm text-lv-text-2 italic">"{f.q_pronote_exp}"</div>
                        </div>
                      )}
                    </div>
                  ))}
                  {completed.filter(f => f.q_ent_likes || f.q_ent_improvements || f.q_pronote_exp).length === 0 && (
                    <div className="text-center text-lv-muted text-sm">Aucun retour écrit pour le moment.</div>
                  )}
                </div>
              </div>
            </>
            )}
          </div>
        )}
      </div>

      {showDiscordModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm lv-rise">
          <div className="bg-lv-card border border-lv-line rounded-[18px] w-full max-w-md overflow-hidden lv-rise">
            <div className="p-5 border-b border-lv-line flex items-center justify-between bg-[var(--lv-active)]">
              <h3 className="font-bold text-lv-text flex items-center gap-2">
                <Papicon name="newspaper" size={20} className="text-lv-accent" />
                Publier sur Discord
              </h3>
              <button onClick={() => setShowDiscordModal(false)} className="text-lv-muted hover:text-lv-text">
                <Papicon name="cross" size={20} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block mb-2">ID du Salon Discord</label>
                <input 
                  type="text" 
                  value={discordChannelId} 
                  onChange={e => setDiscordChannelId(e.target.value)} 
                  placeholder="Ex: 123456789012345678"
                  className="lv-input w-full"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block mb-2">Message personnalisé (Optionnel)</label>
                <textarea 
                  value={discordMessage} 
                  onChange={e => setDiscordMessage(e.target.value)} 
                  placeholder="Texte au dessus de l'embed..."
                  className="lv-input w-full h-20 resize-none"
                />
              </div>
              <button 
                onClick={handlePublishDiscord} 
                disabled={publishing}
                className="btn bg-[var(--lv-accent)] text-lv-text w-full font-bold "
              >
                {publishing ? <Spinner /> : <><Papicon name="arrow-right-up" size={20} /> Envoyer l'Annonce</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
