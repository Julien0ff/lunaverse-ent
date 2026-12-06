'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'

interface Inscription {
  id: string
  discord_id: string
  prenom: string
  nom: string
  dob: string
  options: string[]
  status: 'pending' | 'accepted' | 'refused' | 'completed'
  photo?: string
  created_at: string
}

export default function AdminInscriptionsPage() {
  const [inscriptions, setInscriptions] = useState<Inscription[]>([])
  const [classes, setClasses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [filter, setFilter] = useState<'pending' | 'accepted' | 'refused' | 'all'>('pending')
  
  const [salonAdmin, setSalonAdmin] = useState('')
  const [salonReponses, setSalonReponses] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [deploying, setDeploying] = useState(false)
  
  // Modal state
  const [acceptModalOpen, setAcceptModalOpen] = useState(false)
  const [selectedInscriptionId, setSelectedInscriptionId] = useState<string | null>(null)
  const [selectedClass, setSelectedClass] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [rIns, rClass, rSettings] = await Promise.all([
        fetch('/api/admin/inscriptions'),
        fetch('/api/admin/classes'),
        fetch('/api/admin/inscriptions/settings')
      ])
      if (rIns.ok) {
        const data = await rIns.json()
        setInscriptions(data.items || [])
      }
      if (rClass.ok) {
        const data = await rClass.json()
        setClasses(data.classes || [])
      }
      if (rSettings.ok) {
        const data = await rSettings.json()
        setSalonAdmin(data.salon_admin || '')
        setSalonReponses(data.salon_reponses || '')
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const showMsg = (type: 'success'|'error', text: string) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 3000)
  }

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id).then(() => showMsg('success', 'ID Discord copié !'))
  }

  const openPhoto = (url?: string) => {
    if (url) window.open(url, '_blank')
    else showMsg('error', 'Aucune photo disponible.')
  }

  const saveSettings = async () => {
    setSavingSettings(true)
    try {
      const res = await fetch('/api/admin/inscriptions/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salon_admin: salonAdmin, salon_reponses: salonReponses })
      })
      if (res.ok) {
        showMsg('success', 'Paramètres Discord sauvegardés.')
      } else {
        showMsg('error', 'Erreur lors de la sauvegarde des paramètres.')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setSavingSettings(false)
    }
  }

  const deployEmbed = async () => {
    setDeploying(true)
    try {
      const res = await fetch('/api/admin/inscriptions/deploy', { method: 'POST' })
      if (res.ok) {
        showMsg('success', 'Embed déployé sur Discord !')
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors du déploiement.')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setDeploying(false)
    }
  }

  const handleAction = async (id: string, status: 'accepted' | 'refused', classe?: string) => {
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/inscriptions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, classe })
      })
      if (res.ok) {
        showMsg('success', `Inscription ${status === 'accepted' ? 'acceptée' : 'refusée'} avec succès.`)
        loadData()
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors de l\'action')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion')
    } finally {
      setActionLoading(null)
      setAcceptModalOpen(false)
      setSelectedInscriptionId(null)
      setSelectedClass('')
    }
  }

  const openAcceptModal = (id: string) => {
    setSelectedInscriptionId(id)
    setAcceptModalOpen(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Voulez-vous vraiment supprimer cette inscription ?')) return
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/inscriptions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      if (res.ok) {
        showMsg('success', 'Inscription supprimée.')
        loadData()
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors de la suppression')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion')
    } finally {
      setActionLoading(null)
    }
  }

  const handleFait = async (id: string) => {
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/inscriptions/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      if (res.ok) {
        setInscriptions(inscriptions.map(inc => inc.id === id ? { ...inc, status: 'completed' } : inc))
        showMsg('success', 'Notification envoyée avec succès sur Discord !')
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors de l\'envoi')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion')
    } finally {
      setActionLoading(null)
    }
  }

  const filtered = filter === 'all' 
    ? inscriptions 
    : filter === 'accepted' 
      ? inscriptions.filter(i => i.status === 'accepted' || i.status === 'completed')
      : inscriptions.filter(i => i.status === filter)

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  return (
    <>
    <div className="space-y-6 lv-rise">
      <div>
        <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">Inscriptions RP</h1>
        <p className="text-lv-muted">Gérez les demandes d'inscription au serveur RP depuis Discord.</p>
      </div>

      {msg && (
        <div className={clsx("p-4 rounded-xl text-sm font-bold flex items-center gap-2", msg.type === 'success' ? "bg-[rgba(126,224,168,.12)] text-lv-positive" : "bg-[rgba(255,138,138,.12)] text-lv-negative")}>
          <Papicon name="alert-circle" size={20} /> {msg.text}
        </div>
      )}

      {/* Settings Section */}
      <div className="glass-card p-6 mb-6">
        <h3 className="text-lg font-bold text-lv-text mb-4">Paramètres Discord</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Salon Candidatures</label>
            <input
              type="text"
              value={salonAdmin}
              onChange={e => setSalonAdmin(e.target.value)}
              placeholder="ID du salon Discord"
              className="lv-input w-full bg-[var(--lv-active)] border-lv-line text-lv-text focus:border-lv-line"
            />
            <p className="text-[10px] text-lv-muted">Où s'envoie l'embed pour s'inscrire.</p>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Salon Réponses</label>
            <input
              type="text"
              value={salonReponses}
              onChange={e => setSalonReponses(e.target.value)}
              placeholder="ID du salon Discord"
              className="lv-input w-full bg-[var(--lv-active)] border-lv-line text-lv-text focus:border-lv-line"
            />
            <p className="text-[10px] text-lv-muted">Où arrivent les demandes remplies par les joueurs.</p>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-3">
          <button
            onClick={saveSettings}
            disabled={savingSettings}
            className="btn bg-[var(--lv-active)] hover:bg-lv-card-hover text-lv-text px-6 py-2 font-bold rounded-xl transition-all"
          >
            {savingSettings ? <Spinner className="mx-auto" /> : 'Sauvegarder les salons'}
          </button>
          <button
            onClick={deployEmbed}
            disabled={deploying}
            className="btn bg-[#5865F2] hover:bg-[#5865F2]/80 text-lv-text px-6 py-2 font-bold rounded-xl transition-all flex items-center gap-2 shadow-[0_0_15px_rgba(88,101,242,0.3)]"
          >
            {deploying ? <Spinner className="mx-auto" /> : 'Déployer sur Discord'}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {(['pending', 'accepted', 'refused', 'all'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={clsx(
 "px-4 py-2 rounded-xl text-sm font-bold transition-all border",
 filter === f 
 ? "bg-[var(--lv-active)] text-lv-text border-lv-line" 
 : "bg-transparent text-lv-muted border-transparent hover:bg-[var(--lv-active)] hover:text-lv-text"
 )}
          >
            {f === 'pending' && `En attente (${inscriptions.filter(i => i.status === 'pending').length})`}
            {f === 'accepted' && `Acceptées (${inscriptions.filter(i => i.status === 'accepted' || i.status === 'completed').length})`}
            {f === 'refused' && `Refusées (${inscriptions.filter(i => i.status === 'refused').length})`}
            {f === 'all' && 'Toutes'}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="glass-card text-center py-12 text-lv-muted">
            <Papicon name="alert-circle" size={48} className="mx-auto mb-4 opacity-50" />
            <p>Aucune inscription trouvée pour ce filtre.</p>
          </div>
        ) : (
          filtered.map(i => (
            <div key={i.id} className="glass-card flex flex-col md:flex-row justify-between gap-6 relative overflow-hidden group">
              {i.status === 'pending' && <div className="absolute top-0 left-0 w-1 h-full bg-[rgba(254,231,92,.14)]" />}
              {i.status === 'accepted' && <div className="absolute top-0 left-0 w-1 h-full bg-[rgba(126,224,168,.16)]" />}
              {i.status === 'refused' && <div className="absolute top-0 left-0 w-1 h-full bg-[rgba(255,138,138,.16)]" />}
              
              <div className="flex-1 space-y-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-bold text-lv-text">{i.prenom} {i.nom.toUpperCase()}</h3>
                  <span className="text-xs bg-[var(--lv-active)] text-lv-muted px-2 py-1 rounded-full font-mono">{i.discord_id}</span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-[var(--lv-active)] p-3 rounded-xl">
                    <p className="text-[10px] font-bold text-lv-muted uppercase tracking-[.06em] mb-1">Date Naissance</p>
                    <p className="text-sm text-lv-text font-medium">{i.dob}</p>
                  </div>
                  <div className="bg-[var(--lv-active)] p-3 rounded-xl">
                    <p className="text-[10px] font-bold text-lv-muted uppercase tracking-[.06em] mb-1">Spécialité</p>
                    <p className="text-sm text-lv-text font-medium">
                      {i.options?.length ? i.options.join(', ') : 'Aucune'}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 mt-2">
                  <button onClick={() => copyId(i.discord_id)} className="flex items-center gap-1 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] px-3 py-1.5 rounded-lg text-xs font-medium text-lv-text transition-colors">
                    <Papicon name="paper" size={12} className="text-lv-muted" /> Copier ID
                  </button>
                  {i.photo && (
                    <button onClick={() => openPhoto(i.photo)} className="flex items-center gap-1 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] px-3 py-1.5 rounded-lg text-xs font-medium text-lv-text transition-colors">
                      <Papicon name="gallery" size={12} className="text-lv-muted" /> Photo
                    </button>
                  )}
                </div>
                
                <p className="text-[10px] text-lv-muted flex items-center gap-1 font-mono">
                  <Papicon name="clock" size={12} /> Soumis le {new Date(i.created_at).toLocaleString('fr-FR')}
                </p>
              </div>

              {i.status === 'pending' && (
                <div className="flex md:flex-col gap-2 shrink-0 md:w-48">
                  <button 
                    onClick={() => openAcceptModal(i.id)}
                    disabled={actionLoading === i.id}
                    className="btn bg-[#57F287] hover:bg-[#57F287]/80 text-black flex-1 flex items-center justify-center gap-2 font-bold"
                  >
                    {actionLoading === i.id ? <Spinner /> : <Papicon name="check" size={16} />}
                    Accepter
                  </button>
                  <button 
                    onClick={() => handleAction(i.id, 'refused')}
                    disabled={actionLoading === i.id}
                    className="btn bg-[#ED4245] hover:bg-[#ED4245]/80 text-lv-text flex-1 flex items-center justify-center gap-2 font-bold"
                  >
                    {actionLoading === i.id ? <Spinner /> : <Papicon name="cross" size={16} />}
                    Refuser
                  </button>
                  <p className="text-[10px] text-lv-muted text-center mt-2 hidden md:block">
                    Le joueur recevra une notification automatique sur Discord.
                  </p>
                </div>
              )}
              
              {i.status !== 'pending' && (
                <div className="flex flex-col gap-2 shrink-0 md:w-48">
                   <div className="flex flex-col justify-center items-center bg-[var(--lv-active)] rounded-xl border border-lv-line p-3">
                     <p className={clsx(
 "text-sm font-bold uppercase tracking-[.06em] flex items-center gap-2",
 (i.status === 'accepted' || i.status === 'completed') ? "text-lv-positive" : "text-lv-negative"
 )}>
                       {(i.status === 'accepted' || i.status === 'completed') ? <><Papicon name="check" size={20} /> Acceptée</> : <><Papicon name="cross" size={20} /> Refusée</>}
                     </p>
                   </div>
                   {i.status === 'accepted' && (
                     <button
                       onClick={() => handleFait(i.id)}
                       disabled={actionLoading === i.id}
                       className="btn bg-[#5865F2] hover:bg-[#5865F2]/80 text-lv-text flex items-center justify-center gap-2 font-bold w-full"
                     >
                       {actionLoading === i.id ? <Spinner /> : <Papicon name="check" size={16} />}
                       Fait (Pronote)
                     </button>
                   )}
                   <button
                     onClick={() => handleDelete(i.id)}
                     disabled={actionLoading === i.id}
                     className="btn bg-transparent border border-transparent text-lv-negative hover:bg-[rgba(255,138,138,.12)] flex items-center justify-center gap-2 font-bold w-full"
                   >
                     {actionLoading === i.id ? <Spinner /> : <Papicon name="cross" size={16} />}
                     Supprimer
                   </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>

      {acceptModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-lv-bg/60 backdrop-blur-sm lv-rise">
          <div className="bg-lv-card border border-lv-line rounded-[18px] w-full max-w-md overflow-hidden ">
            <div className="p-6 border-b border-lv-line">
              <h3 className="text-xl font-bold text-lv-text">Validation de l'inscription</h3>
              <p className="text-sm text-lv-muted mt-1">Choisissez la classe dans laquelle ajouter l'élève.</p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] mb-2 block">Classe de l'élève</label>
                <select
                  value={selectedClass}
                  onChange={e => setSelectedClass(e.target.value)}
                  className="w-full bg-[var(--lv-active)] border border-lv-line rounded-xl px-4 py-3 text-lv-text outline-none focus:border-lv-line"
                >
                  <option value="" disabled>-- Sélectionner une classe --</option>
                  {classes.map((c: any) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="p-6 bg-lv-bg/60 flex justify-end gap-3">
              <button
                onClick={() => setAcceptModalOpen(false)}
                className="px-5 py-2.5 rounded-xl font-bold text-lv-muted hover:text-lv-text hover:bg-[var(--lv-active)] transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={() => selectedInscriptionId && handleAction(selectedInscriptionId, 'accepted', selectedClass)}
                disabled={!selectedClass}
                className="px-5 py-2.5 rounded-xl font-bold bg-[rgba(126,224,168,.16)] hover:bg-[rgba(126,224,168,.12)] text-lv-text transition-colors disabled:opacity-50"
              >
                Confirmer l'ajout
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  )
}
