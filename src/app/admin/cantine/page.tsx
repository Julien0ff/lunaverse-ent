'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'

export default function AdminCantinePage() {
  const [loading, setLoading] = useState(true)
  const [savingSettings, setSavingSettings] = useState(false)
  const [deploying, setDeploying] = useState(false)
  
  const [startTime, setStartTime] = useState('11:30')
  const [endTime, setEndTime] = useState('13:30')
  const [menuChannelId, setMenuChannelId] = useState('')
  const [rpChannelId, setRpChannelId] = useState('')
  const [feedback, setFeedback] = useState('')

  const [menus, setMenus] = useState<any[]>([])
  const [menuDate, setMenuDate] = useState('')
  const [starter, setStarter] = useState('')
  const [main, setMain] = useState('')
  const [side, setSide] = useState('')
  const [dessert, setDessert] = useState('')
  const [drink, setDrink] = useState('')
  const [addingMenu, setAddingMenu] = useState(false)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    loadSettings()
    loadMenus()
  }, [])

  const loadSettings = async () => {
    try {
      const res = await fetch('/api/admin/cantine')
      if (res.ok) {
        const data = await res.json()
        setStartTime(data.cantine_start_time || '11:30')
        setEndTime(data.cantine_end_time || '13:30')
        setMenuChannelId(data.discord_canteen_menu_channel_id || '')
        setRpChannelId(data.cantine_channel_id || '')
      }
    } catch (e) {
      console.error(e)
    }
  }

  const loadMenus = async () => {
    try {
      const res = await fetch('/api/cantine/menu')
      if (res.ok) {
        const data = await res.json()
        setMenus(data.menus || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const saveSettings = async () => {
    setSavingSettings(true)
    showFeedback('')
    try {
      const res = await fetch('/api/admin/cantine', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          cantine_start_time: startTime, 
          cantine_end_time: endTime, 
          discord_canteen_menu_channel_id: menuChannelId,
          cantine_channel_id: rpChannelId
        })
      })
      if (res.ok) {
        showFeedback('✅ Paramètres sauvegardés !')
      } else {
        showFeedback('❌ Erreur de sauvegarde.')
      }
    } catch (e) {
      showFeedback('❌ Erreur de connexion.')
    } finally {
      setSavingSettings(false)
    }
  }

  const addMenu = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!menuDate || !main) return
    setAddingMenu(true)
    try {
      const res = await fetch('/api/cantine/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          menu_date: menuDate,
          time_start: startTime,
          time_end: endTime,
          starter, main, side, dessert, drink
        })
      })
      if (res.ok) {
        showFeedback('✅ Menu ajouté !')
        setMenuDate('')
        setStarter('')
        setMain('')
        setSide('')
        setDessert('')
        setDrink('')
        loadMenus()
      } else {
        const err = await res.json()
        showFeedback(`❌ Erreur: ${err.error}`)
      }
    } catch (e) {
      showFeedback('❌ Erreur de connexion.')
    } finally {
      setAddingMenu(false)
    }
  }

  const generateAI = async () => {
    setGenerating(true)
    showFeedback('⏳ Génération en cours...')
    try {
      const res = await fetch('/api/admin/cantine/ai')
      if (res.ok) {
        const data = await res.json()
        setStarter(data.starter || '')
        setMain(data.main || '')
        setSide(data.side || '')
        setDessert(data.dessert || '')
        setDrink(data.drink || '')
        showFeedback('✨ Menu généré avec succès !')
      } else {
        const errData = await res.json().catch(() => ({}))
        showFeedback(`❌ Erreur : ${errData.error || 'lors de la génération.'}`)
      }
    } catch (e) {
      showFeedback('❌ Erreur de connexion au service IA.')
    } finally {
      setGenerating(false)
    }
  }

  const deleteMenu = async (id: string) => {
    try {
      const res = await fetch(`/api/cantine/menu?id=${id}`, { method: 'DELETE' })
      if (res.ok) {
        loadMenus()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const deployMenu = async () => {
    setDeploying(true)
    showFeedback('')
    try {
      const res = await fetch('/api/admin/cantine/deploy', { method: 'POST' })
      if (res.ok) {
        showFeedback('✅ Menus déployés sur Discord !')
      } else {
        const err = await res.json()
        showFeedback(`❌ Erreur: ${err.error || 'Impossible de déployer.'}`)
      }
    } catch (e) {
      showFeedback('❌ Erreur lors du déploiement.')
    } finally {
      setDeploying(false)
    }
  }

  const exportPronoteCSV = () => {
    if (menus.length === 0) {
      showFeedback('❌ Aucun menu à exporter.')
      return
    }

    // Format Pronote / Excel standard : séparateur point-virgule et encodage UTF-8 BOM
    const headers = ['Date', 'Repas', 'Entree', 'Plat', 'Accompagnement', 'Dessert', 'Boisson', 'Note']
    const rows = menus.map((m: any) => {
      const d = new Date(m.menu_date)
      const formattedDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
      return [
        formattedDate,
        'Déjeuner',
        `"${(m.starter || '').replace(/"/g, '""')}"`,
        `"${(m.main || '').replace(/"/g, '""')}"`,
        `"${(m.side || '').replace(/"/g, '""')}"`,
        `"${(m.dessert || '').replace(/"/g, '""')}"`,
        `"${(m.drink || '').replace(/"/g, '""')}"`,
        `"${(m.note || '').replace(/"/g, '""')}"`
      ].join(';')
    })

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `menus_cantine_pronote_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    showFeedback('📥 Fichier CSV Pronote téléchargé !')
  }

  const showFeedback = (msg: string) => {
    setFeedback(msg)
    setTimeout(() => setFeedback(''), 4000)
  }

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  return (
    <div className="space-y-6 lv-rise max-w-6xl">
      <div>
        <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Gestion de la Cantine
        </h1>
        <p className="text-lv-muted mt-2">Préparez les menus de la semaine et déployez-les sur Discord.</p>
      </div>

      {feedback && (
        <div className={clsx(
 "p-4 rounded-xl font-bold flex items-center gap-2",
 feedback.includes('✅') ? "bg-[rgba(126,224,168,.12)] text-lv-positive border border-transparent" : "bg-[rgba(255,138,138,.12)] text-lv-negative border border-transparent"
 )}>
          {feedback.includes('✅') ? <Papicon name="check" size={20} /> : <Papicon name="info" size={20} />}
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Colonne Paramètres & Ajout Menu */}
        <div className="lg:col-span-1 space-y-6">
          <div className="glass-card p-6 space-y-6">
            <h3 className="text-lg font-bold text-lv-text flex items-center gap-2">
              <Papicon name="clock" size={20} className="text-[#FEE75C]" /> Horaires & Discord
            </h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-wider">Ouverture</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={e => setStartTime(e.target.value)}
                  className="lv-input w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-wider">Fermeture</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={e => setEndTime(e.target.value)}
                  className="lv-input w-full"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Salon Cantine (RP)</label>
                <input
                  type="text"
                  value={rpChannelId}
                  onChange={e => setRpChannelId(e.target.value)}
                  placeholder="ID Discord"
                  className="lv-input w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] block">Salon Annonces Menus</label>
                <input
                  type="text"
                  value={menuChannelId}
                  onChange={e => setMenuChannelId(e.target.value)}
                  placeholder="ID Discord"
                  className="lv-input w-full"
                />
              </div>
            </div>

            <button
              onClick={saveSettings}
              disabled={savingSettings}
              className="btn bg-[var(--lv-active)] hover:bg-lv-card-hover text-lv-text w-full py-3 font-bold flex items-center justify-center gap-2"
            >
              {savingSettings ? <Spinner /> : <Papicon name="check" size={20} />}
              Sauvegarder
            </button>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-lv-text flex items-center gap-2">
                <Papicon name="calendar" size={20} className="text-lv-positive" /> Ajouter un menu
              </h3>
              <button
                type="button"
                onClick={generateAI}
                disabled={generating}
                className="btn bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text text-sm px-3 py-1.5 flex items-center gap-2 rounded-lg"
                title="Générer avec l'IA"
              >
                {generating ? <Spinner /> : <Papicon name="sparkles" size={16} />}
                IA
              </button>
            </div>
            <form onSubmit={addMenu} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Date</label>
                <input type="date" value={menuDate} onChange={e => setMenuDate(e.target.value)} className="lv-input w-full" required />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Entrée</label>
                <input type="text" value={starter} onChange={e => setStarter(e.target.value)} className="lv-input w-full" placeholder="Salade..." />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Plat Principal (Requis)</label>
                <input type="text" value={main} onChange={e => setMain(e.target.value)} className="lv-input w-full" placeholder="Poulet frites..." required />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Plat secondaire / Accompagnement</label>
                <input type="text" value={side} onChange={e => setSide(e.target.value)} className="lv-input w-full" placeholder="Riz, Pâtes, ou Camembert..." />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Dessert</label>
                <input type="text" value={dessert} onChange={e => setDessert(e.target.value)} className="lv-input w-full" placeholder="Tarte aux pommes..." />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Boisson</label>
                <input type="text" value={drink} onChange={e => setDrink(e.target.value)} className="lv-input w-full" placeholder="Eau de source, Jus d'orange..." />
              </div>
              <button type="submit" disabled={addingMenu} className="btn bg-[rgba(126,224,168,.16)] hover:bg-[rgba(126,224,168,.12)] text-black w-full py-3 font-bold flex justify-center mt-2">
                {addingMenu ? <Spinner /> : 'Ajouter au planning'}
              </button>
            </form>
          </div>
        </div>

        {/* Colonne Liste des menus */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6 min-h-[400px] flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-lv-text flex items-center gap-3">
                Menus Prévus
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    setDeploying(true)
                    showFeedback('')
                    try {
                      const res = await fetch('/api/admin/cantine/deploy-scanner', { method: 'POST' })
                      if (res.ok) {
                        showFeedback('✅ Scanner déployé sur Discord !')
                      } else {
                        const err = await res.json()
                        showFeedback(`❌ Erreur: ${err.error || 'Impossible de déployer.'}`)
                      }
                    } catch (e) {
                      showFeedback('❌ Erreur lors du déploiement.')
                    } finally {
                      setDeploying(false)
                    }
                  }}
                  disabled={deploying}
                  className="btn bg-gray-600 hover:bg-gray-500 text-lv-text px-4 py-2 font-bold flex items-center justify-center gap-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  Déployer Carte
                </button>
                <button
                  onClick={exportPronoteCSV}
                  disabled={menus.length === 0}
                  className="btn bg-[var(--lv-active)] hover:bg-lv-card-hover text-lv-text px-4 py-2 font-bold flex items-center justify-center gap-2 rounded-lg transition-colors border border-lv-line text-xs sm:text-sm disabled:opacity-50"
                  title="Exporter les menus au format CSV compatible avec l'importation Pronote"
                >
                  <Papicon name="arrow-left-down" size={16} className="text-lv-accent" />
                  Exporter CSV (Pronote)
                </button>
                <button
                  onClick={deployMenu}
                  disabled={deploying || menus.length === 0}
                  className="btn bg-[#5865F2] hover:bg-[#5865F2]/80 text-lv-text px-5 py-2 font-bold flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(88,101,242,0.3)] disabled:opacity-50 disabled:shadow-none text-xs sm:text-sm"
                >
                  {deploying ? <Spinner /> : <Papicon name="arrow-right-up" size={16} />}
                  Déployer Menu
                </button>
              </div>
            </div>

            {menus.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center opacity-50">
                <Papicon name="cutlery" size={48} className="mb-4" />
                <p>Aucun menu prévu pour le moment.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {menus.map((m: any) => {
                  const date = new Date(m.menu_date)
                  const dayName = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(date)
                  return (
                    <div key={m.id} className="p-4 bg-[var(--lv-active)] border border-lv-line rounded-xl flex items-start justify-between group hover:border-lv-line transition-colors">
                      <div>
                        <h4 className="font-bold text-[#FEE75C] capitalize text-lg mb-2">
                          {dayName} {date.toLocaleDateString('fr-FR')}
                        </h4>
                        <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm text-lv-text-2">
                          {m.starter && <div><span className="text-lv-muted uppercase text-[10px] tracking-[.06em] block">Entrée</span>{m.starter}</div>}
                          {m.main && <div><span className="text-lv-muted uppercase text-[10px] tracking-[.06em] block">Plat</span>{m.main}</div>}
                          {m.side && <div><span className="text-lv-muted uppercase text-[10px] tracking-[.06em] block">Fromage</span>{m.side}</div>}
                          {m.dessert && <div><span className="text-lv-muted uppercase text-[10px] tracking-[.06em] block">Dessert</span>{m.dessert}</div>}
                        </div>
                      </div>
                      <button onClick={() => deleteMenu(m.id)} className="p-2 text-lv-negative/50 hover:text-lv-negative hover:bg-[rgba(255,138,138,.12)] rounded-lg transition-colors">
                        <Papicon name="trash" size={20} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}
