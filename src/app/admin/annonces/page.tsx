'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import Link from 'next/link'
import clsx from 'clsx'

interface Announcement {
  id: string
  type: string
  target_class: string
  subject: string
  teacher_id: string
  replacement_teacher_id: string
  info_status: string
  info_text: string
  status: string
  created_at: string
  start_time?: string
  teacher?: { username: string, nickname_rp: string }
  replacement?: { username: string, nickname_rp: string }
}

interface User {
  id: string
  username: string
  nickname_rp: string
}

interface RpClass {
  name: string
  roleId: string
  channelId: string
}



export default function AdminAnnoncesPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [classes, setClasses] = useState<RpClass[]>([])
  const [subjects, setSubjects] = useState<string[]>([])
  const [salonDiscord, setSalonDiscord] = useState('')
  const [loading, setLoading] = useState(true)
  
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [processingId, setProcessingId] = useState<string | null>(null)

  const [formData, setFormData] = useState<Partial<Announcement>>({
    type: 'info',
    target_class: 'all',
    subject: 'MATHÉMATIQUES',
    info_status: 'information',
    teacher_id: '',
    replacement_teacher_id: '',
    info_text: ''
  })

  const [discordChannels, setDiscordChannels] = useState<{id: string, name: string}[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [annRes, usrRes, clsRes, chanRes] = await Promise.all([
        fetch('/api/admin/announcements'),
        fetch('/api/admin/users'),
        fetch('/api/admin/classes'),
        fetch('/api/discord/channels')
      ])
      
      if (annRes.ok) {
        const d = await annRes.json()
        setAnnouncements(d.items || [])
        setSalonDiscord(d.salon_annonces || '')
        setSubjects(d.matieres || [])
        if (d.matieres?.length > 0) {
          setFormData(prev => ({...prev, subject: d.matieres[0]}))
        }
      }
      if (usrRes.ok) {
        const u = await usrRes.json()
        setUsers(u.users || [])
      }
      if (clsRes.ok) {
        const c = await clsRes.json()
        setClasses(c.classes || [])
      }
      if (chanRes.ok) {
        const ch = await chanRes.json()
        setDiscordChannels(ch.channels || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (e?: React.FormEvent, publishImmediately: boolean = false) => {
    if (e) e.preventDefault()
    
    // Check if channelId is missing for specific class
    if (formData.target_class !== 'all') {
      const cls = classes.find(c => c.name.trim().toLowerCase() === formData.target_class?.trim().toLowerCase())
      if (!cls || !cls.channelId || !cls.channelId.trim()) {
        alert("⚠️ Cette classe n'a pas de salon Discord (Channel ID) configuré dans l'onglet Classes. Rendez-vous dans 'Classes' pour configurer son salon.")
        return
      }
    }

    setSaving(true)
    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, publish: publishImmediately })
      })
      if (res.ok) {
        setShowModal(false)
        fetchData()
      } else {
        const err = await res.json()
        alert(err.error || 'Erreur')
      }
    } catch (e) {
      alert('Erreur réseau')
    } finally {
      setSaving(false)
    }
  }

  const handleAction = async (id: string, action: 'publish' | 'unpublish' | 'delete') => {
    setProcessingId(id)
    try {
      if (action === 'delete') {
        if (!confirm('Voulez-vous supprimer cette annonce ?')) {
          setProcessingId(null)
          return
        }
        await fetch(`/api/admin/announcements?id=${id}`, { method: 'DELETE' })
      } else {
        await fetch('/api/admin/announcements', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, action })
        })
      }
      fetchData()
    } catch (e) {
      console.error(e)
    } finally {
      setProcessingId(null)
    }
  }

  const handleSaveSettings = async () => {
    try {
      await fetch('/api/admin/effectifs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salon_annonces: salonDiscord })
      })
      alert('✅ Salon sauvegardé')
    } catch (e) {
      alert('❌ Erreur de sauvegarde')
    }
  }

  return (
    <>
    <div className="space-y-8 lv-rise max-w-6xl">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Annonces Classes
          </h1>
          <p className="text-lv-muted mt-2">Gérez les annonces et perturbations de cours (Mise à jour automatique dans le salon de la classe concernée).</p>
        </div>
        <button 
          onClick={() => setShowModal(true)}
          className="btn btn-primary"
        >
          <Papicon name="plus" size={20} /> Créer une annonce
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-lv-accent" /></div>
      ) : (
        <div className="space-y-4">
          {announcements.length > 0 ? announcements.map(ann => (
            <div key={ann.id} className={clsx(
 "glass-card p-5 border-l-4 transition-colors",
 ann.status === 'sent' ? "border-transparent" : "border-lv-line"
 )}>
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={clsx(
 "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-[.06em] text-black",
 ann.status === 'sent' ? "bg-[rgba(126,224,168,.16)]" : "bg-gray-400"
 )}>
                      {ann.status === 'sent' ? 'Publiée' : 'Brouillon'}
                    </span>
                    <span className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">
                      {ann.info_status === 'annonce_cours' ? 'Nouveau cours' : 
                       ann.info_status === 'information' ? 'Information générale' : 
                       ann.info_status === 'supprime' ? 'Cours supprimé' : 
                       ann.info_status === 'remplace' ? 'Cours remplacé' : 
                       ann.info_status === 'retard' ? 'Prof. en retard' : 
                       ann.info_status === 'deplace' ? 'Cours déplacé' : 
                       ann.info_status}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-lv-text">{ann.subject} <span className="text-lv-muted text-base font-normal">({ann.target_class})</span></h3>
                  <p className="text-sm text-lv-text-2">
                    Professeur : <span className="font-bold text-lv-text">{ann.teacher?.nickname_rp || ann.teacher?.username || 'Aucun'}</span>
                    {ann.info_status === 'remplace' && (
                      <> ➔ Remplacé par : <span className="font-bold text-lv-text">{ann.replacement?.nickname_rp || ann.replacement?.username || 'Inconnu'}</span></>
                    )}
                    {ann.start_time && (
                      <> | Date prévue : <span className="font-bold text-lv-text">{new Date(ann.start_time).toLocaleDateString('fr-FR')} à {new Date(ann.start_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span></>
                    )}
                  </p>
                  {ann.info_text && (
                    <p className="text-sm text-lv-text-2 mt-2 border-l-2 border-lv-line pl-2">
                      {ann.info_status === 'annonce_cours' ? (
                        <span className="flex items-center gap-1">
                          Salle : <span className="bg-[#5865F2]/20 text-[#5865F2] px-1.5 py-0.5 rounded-md font-medium text-xs">
                            #{discordChannels.find(c => c.id === ann.info_text.replace(/[<#>]/g, ''))?.name || 'salon-inconnu'}
                          </span>
                        </span>
                      ) : (
                        <span className="italic">"{ann.info_text}"</span>
                      )}
                    </p>
                  )}
                </div>
                
                <div className="flex items-center gap-2">
                  {ann.status === 'pending' ? (
                    <button 
                      onClick={() => handleAction(ann.id, 'publish')} 
                      disabled={processingId === ann.id} 
                      className="px-4 py-2 bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text rounded-xl transition-all font-bold text-xs flex items-center gap-1.5 shadow-md shadow-discord-blurple/20"
                      title="Publier sur Discord"
                    >
                      {processingId === ann.id ? <Spinner /> : <Papicon name="arrow-right-up" size={14} />}
                      <span>Publier</span>
                    </button>
                  ) : (
                    <>
                      <button 
                        onClick={() => handleAction(ann.id, 'publish')} 
                        disabled={processingId === ann.id} 
                        className="px-3 py-2 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] text-lv-accent rounded-xl transition-colors font-bold text-xs flex items-center gap-1" 
                        title="Actualiser et synchroniser sur Discord"
                      >
                        {processingId === ann.id ? <Spinner /> : <Papicon name="arrow-right-up" size={14} />}
                        <span>Sync</span>
                      </button>
                      <button 
                        onClick={() => handleAction(ann.id, 'unpublish')} 
                        disabled={processingId === ann.id} 
                        className="p-2.5 bg-[rgba(254,231,92,.1)] hover:bg-[rgba(254,231,92,.1)] text-[#FEE75C] rounded-xl transition-colors" 
                        title="Retirer de l'affichage (Passer en brouillon)"
                      >
                        {processingId === ann.id ? <Spinner /> : <Papicon name="cross" size={16} />}
                      </button>
                    </>
                  )}
                  <button onClick={() => handleAction(ann.id, 'delete')} disabled={processingId === ann.id} className="p-2.5 bg-[rgba(255,138,138,.12)] hover:bg-[rgba(255,138,138,.12)] text-lv-negative rounded-xl transition-colors" title="Supprimer">
                    {processingId === ann.id ? <Spinner /> : <Papicon name="trash" size={16} />}
                  </button>
                </div>
              </div>
            </div>
          )) : (
            <div className="p-12 text-center glass-card">
              <p className="text-lv-muted font-medium">Aucune annonce trouvée.</p>
            </div>
          )}
        </div>
      )}
    </div>

      {/* Modal Creation */}
      {showModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md lv-rise">
          <div className="bg-lv-card border border-lv-line rounded-[18px] w-full max-w-xl overflow-hidden relative flex flex-col max-h-[90vh] lv-rise">
            
            {/* Header */}
            <div className="p-6 border-b border-lv-line flex items-center justify-between shrink-0 bg-[var(--lv-active)]">
              <div>
                <h3 className="text-xl font-bold text-lv-text">Créer une Annonce</h3>
                <p className="text-sm text-lv-muted mt-1">Diffusez une annonce ciblée par classe ou générale.</p>
              </div>
              <button onClick={() => setShowModal(false)} className="p-2 bg-lv-bg/60 hover:bg-lv-bg/60 rounded-xl text-lv-muted hover:text-lv-text transition-colors">
                <Papicon name="cross" size={20} />
              </button>
            </div>
            
            {/* Body */}
            <div className="p-6 overflow-y-auto custom-scrollbar bg-lv-bg/60">
              <form id="annonce-form" onSubmit={(e) => handleSave(e, false)} className="space-y-6">
                <div className="grid grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Classe ciblée</label>
                    <select value={formData.target_class} onChange={e => setFormData({...formData, target_class: e.target.value})} className="lv-input w-full bg-[var(--lv-active)] border-lv-line" required>
                      <option value="all">Toutes les classes (Général)</option>
                      {classes.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Type de perturbation</label>
                    <select value={formData.info_status} onChange={e => {
                      const newStatus = e.target.value
                      setFormData({...formData, info_status: newStatus, info_text: newStatus === 'annonce_cours' ? '' : formData.info_text})
                    }} className="lv-input w-full bg-[var(--lv-active)] border-lv-line" required>
                      <option value="information">Information générale</option>
                      <option value="annonce_cours">Nouveau cours</option>
                      <option value="supprime">Cours supprimé</option>
                      <option value="remplace">Cours remplacé</option>
                      <option value="retard">Professeur en retard</option>
                      <option value="deplace">Cours déplacé</option>
                    </select>
                  </div>
                </div>

                {/* Class Discord channel preview or warning */}
                {formData.target_class !== 'all' && (() => {
                  const targetCls = classes.find(c => c.name.trim().toLowerCase() === formData.target_class?.trim().toLowerCase())
                  if (!targetCls || !targetCls.channelId || !targetCls.channelId.trim()) {
                    return (
                      <div className="p-3 rounded-xl bg-[rgba(254,231,92,.1)] border border-transparent text-[#FEE75C] text-xs flex items-center gap-2">
                        <Papicon name="alert-circle" size={16} className="shrink-0" />
                        <span>⚠️ Cette classe n'a pas encore de salon Discord configuré. Rendez-vous dans <Link href="/admin/classes" className="underline font-bold">Gestion des Classes</Link> pour configurer son salon.</span>
                      </div>
                    )
                  }
                  const channelObj = discordChannels.find(ch => ch.id === targetCls.channelId.replace(/[<#>]/g, ''))
                  return (
                    <div className="p-2.5 rounded-xl bg-[var(--lv-active)] border border-lv-line text-lv-accent text-xs flex items-center gap-2">
                      <Papicon name="check" size={16} className="shrink-0" />
                      <span>Salon Discord cible : <strong>#{channelObj?.name || targetCls.channelId}</strong></span>
                    </div>
                  )
                })()}

                <div className="space-y-2">
                  <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Matière / Sujet</label>
                  <select value={formData.subject} onChange={e => setFormData({...formData, subject: e.target.value})} className="lv-input w-full bg-[var(--lv-active)] border-lv-line" required>
                    {subjects.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Professeur concerné</label>
                    <select value={formData.teacher_id} onChange={e => setFormData({...formData, teacher_id: e.target.value})} className="lv-input w-full bg-[var(--lv-active)] border-lv-line">
                      <option value="">-- Aucun --</option>
                      {users.map(u => <option key={u.id} value={u.id}>{u.nickname_rp || u.username}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Date et Heure</label>
                    <input 
                      type="datetime-local" 
                      value={formData.start_time ? new Date(new Date(formData.start_time).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                      onChange={e => setFormData({...formData, start_time: e.target.value ? new Date(e.target.value).toISOString() : undefined})}
                      className="lv-input w-full bg-[var(--lv-active)] border-lv-line"
                    />
                  </div>
                </div>

                {formData.info_status === 'remplace' && (
                  <div className="space-y-2 p-4 bg-[var(--lv-active)] border border-lv-line rounded-xl">
                    <label className="text-xs font-bold text-lv-accent uppercase tracking-[.06em] block">Professeur remplaçant</label>
                    <select value={formData.replacement_teacher_id} onChange={e => setFormData({...formData, replacement_teacher_id: e.target.value})} className="lv-input w-full bg-lv-bg/60 border-lv-line">
                      <option value="">-- Aucun --</option>
                      {users.map(u => <option key={u.id} value={u.id}>{u.nickname_rp || u.username}</option>)}
                    </select>
                  </div>
                )}

                {formData.info_status === 'annonce_cours' ? (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Salle de cours</label>
                    <select 
                      value={formData.info_text?.replace(/[<#>]/g, '') || ''} 
                      onChange={e => setFormData({...formData, info_text: `<#${e.target.value}>`})} 
                      className="lv-input w-full bg-[var(--lv-active)] border-lv-line" 
                      required
                    >
                      <option value="">-- Sélectionnez une salle --</option>
                      {discordChannels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Informations supplémentaires</label>
                    <textarea 
                      value={formData.info_text} 
                      onChange={e => setFormData({...formData, info_text: e.target.value})} 
                      className="lv-input w-full bg-[var(--lv-active)] border-lv-line resize-none h-24" 
                      placeholder="Précisez le motif, la salle, etc."
                    />
                  </div>
                )}
              </form>
            </div>
            
            {/* Footer */}
            <div className="p-6 border-t border-lv-line bg-[var(--lv-active)] shrink-0 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setShowModal(false)} className="px-5 py-2.5 rounded-xl font-bold text-lv-muted hover:text-lv-text hover:bg-[var(--lv-active)] transition-colors text-sm">
                Annuler
              </button>
              <button 
                type="button" 
                onClick={(e) => handleSave(e, false)} 
                disabled={saving} 
                className="px-5 py-2.5 rounded-xl font-bold bg-[var(--lv-active)] hover:bg-lv-card-hover text-lv-text transition-colors disabled:opacity-50 flex items-center gap-2 text-sm border border-lv-line"
              >
                {saving ? <Spinner /> : <><Papicon name="check" size={16} /> Enregistrer brouillon</>}
              </button>
              <button 
                type="button" 
                onClick={(e) => handleSave(e, true)} 
                disabled={saving} 
                className="px-5 py-2.5 rounded-xl font-bold bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text transition-colors disabled:opacity-50 flex items-center gap-2 text-sm"
              >
                {saving ? <Spinner /> : <><Papicon name="arrow-right-up" size={16} /> Publier sur Discord</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
