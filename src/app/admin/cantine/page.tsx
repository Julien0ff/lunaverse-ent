'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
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

  const deployScanner = async () => {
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
  }

  const tone = /^(✅|✨|📥)/.test(feedback) ? 'positive' : feedback.startsWith('❌') ? 'negative' : 'info'
  const feedbackText = feedback.replace(/^(✅|✨|❌|⏳|📥)\s*/, '')
  const COURSES: [string, string, (v: string) => void, string, boolean?][] = [
    ['Entrée', starter, setStarter, 'ex. salade de saison'],
    ['Plat principal', main, setMain, 'ex. poulet rôti', true],
    ['Accompagnement', side, setSide, 'ex. riz, pâtes, fromage'],
    ['Dessert', dessert, setDessert, 'ex. tarte aux pommes'],
    ['Boisson', drink, setDrink, 'ex. jus d’orange'],
  ]

  if (loading) return (
    <div>
      <Skeleton className="mb-6 h-10 w-64 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]"><Skeleton className="h-[520px] rounded-[var(--lv-r-card)]" /><Skeleton className="h-[520px] rounded-[var(--lv-r-card)]" /></div>
    </div>
  )

  return (
    <div>
      <PageHeader title="Cantine" subtitle="Préparer les menus et les publier sur Discord." />
      {feedback && <Notice tone={tone} className="mb-4">{feedbackText}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <Card index={0}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold text-lv-text">Nouveau menu</h2>
              <button type="button" onClick={generateAI} disabled={generating} className="lv-chip disabled:opacity-50">
                {generating ? <Spinner /> : <Papicon name="sparkles" size={16} className="text-lv-accent" />} Proposer avec l’IA
              </button>
            </div>
            <form onSubmit={addMenu} className="space-y-3">
              <Field id="menu-date" label="Date">
                <input id="menu-date" type="date" value={menuDate} onChange={e => setMenuDate(e.target.value)} required className="lv-input" />
              </Field>
              {COURSES.map(([label, value, set, ph, req]) => (
                <Field key={label} id={`menu-${label}`} label={req ? `${label} (obligatoire)` : label}>
                  <input id={`menu-${label}`} type="text" value={value} onChange={e => set(e.target.value)} placeholder={ph} required={req} className="lv-input" />
                </Field>
              ))}
              <button type="submit" disabled={addingMenu} className="btn btn-primary w-full disabled:opacity-50">{addingMenu ? <Spinner /> : 'Ajouter au planning'}</button>
            </form>
          </Card>

          <Card index={1}>
            <h2 className="mb-4 text-[16px] font-bold text-lv-text">Horaires et salons</h2>
            <div className="grid grid-cols-2 gap-3">
              <Field id="ct-start" label="Ouverture"><input id="ct-start" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="lv-input tabular-nums" /></Field>
              <Field id="ct-end" label="Fermeture"><input id="ct-end" type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="lv-input tabular-nums" /></Field>
            </div>
            <div className="mt-3 space-y-3">
              <Field id="ct-rp" label="Salon cantine (RP)"><input id="ct-rp" type="text" inputMode="numeric" value={rpChannelId} onChange={e => setRpChannelId(e.target.value)} placeholder="ID du salon" className="lv-input font-mono" /></Field>
              <Field id="ct-menu" label="Salon des menus"><input id="ct-menu" type="text" inputMode="numeric" value={menuChannelId} onChange={e => setMenuChannelId(e.target.value)} placeholder="ID du salon" className="lv-input font-mono" /></Field>
            </div>
            <button onClick={saveSettings} disabled={savingSettings} className="btn btn-ghost mt-4 w-full disabled:opacity-50">{savingSettings ? <Spinner /> : 'Enregistrer'}</button>
          </Card>
        </div>

        <Card index={2}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-[16px] font-bold text-lv-text">Menus prévus · {menus.length}</h2>
            <button onClick={exportPronoteCSV} disabled={menus.length === 0} className="lv-chip disabled:opacity-50" title="Fichier CSV à importer dans Pronote">
              <Papicon name="arrow-left-down" size={16} /> CSV Pronote
            </button>
            <button onClick={deployScanner} disabled={deploying} className="lv-chip disabled:opacity-50" title="Publie la carte de cantine à scanner sur Discord">Publier la carte</button>
            <button onClick={deployMenu} disabled={deploying || menus.length === 0} className="btn btn-primary disabled:opacity-50">
              {deploying ? <Spinner /> : <Papicon name="arrow-right-up" size={18} />} Publier les menus
            </button>
          </div>
          {menus.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-lv-muted">
              <Papicon name="cutlery" size={32} />
              <p className="text-[14px]">Aucun menu prévu pour le moment.</p>
            </div>
          ) : (
            <ul className="grid gap-2 xl:grid-cols-2">
              {menus.map((m: any) => {
                const date = new Date(m.menu_date)
                const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
                const rows = [['Entrée', m.starter], ['Plat', m.main], ['Accomp.', m.side], ['Dessert', m.dessert], ['Boisson', m.drink]].filter(([, v]) => v)
                return (
                  <li key={m.id} className="rounded-[16px] bg-[var(--lv-active)] p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-bold capitalize text-lv-text">{day}</h3>
                      <button onClick={() => deleteMenu(m.id)} aria-label={`Supprimer le menu du ${day}`} className="-mr-2 -mt-1 flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
                        <Papicon name="trash" size={16} />
                      </button>
                    </div>
                    <dl className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-[13px]">
                      {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-lv-muted">{k}</dt><dd className="text-lv-text">{v}</dd></div>)}
                    </dl>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
